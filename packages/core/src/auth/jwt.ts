/**
 * JWT issuance and verification.
 *
 * Two independent token types are used:
 *
 * - **User access tokens** are signed with an Ed25519 (EdDSA) private key that
 *   only the members service holds. Every subgraph verifies them with the
 *   public key, so compromising a subgraph cannot mint an ADMIN token.
 * - **Service tokens** authenticate trusted service-to-service GraphQL calls.
 *   They use a separate HMAC secret and audience, and can only carry the
 *   `SERVICE` role, so a leaked service secret cannot escalate to a user role.
 *
 * Access tokens are short-lived and carry only identity and role claims. They
 * are verified independently by every subgraph, which keeps request
 * authorisation local and stateless. Refresh tokens are opaque and managed by
 * the members service in Redis.
 */
import {
  decodeProtectedHeader,
  importPKCS8,
  importSPKI,
  jwtVerify,
  SignJWT,
  type JWTPayload,
  type KeyLike,
} from 'jose';
import { AppError, ErrorCodes } from '../errors.js';

export const ROLES = ['MEMBER', 'LIBRARIAN', 'ADMIN', 'SERVICE'] as const;
export type Role = (typeof ROLES)[number];

export interface AuthUser {
  /** Account id (for members this equals the member id). */
  accountId: string;
  email: string;
  role: Role;
  /**
   * False until the address has been verified. Staff and service identities are
   * always verified; member actions that create obligations (loans, holds,
   * uploads) require a verified address.
   */
  emailVerified: boolean;
}

export interface TokenConfig {
  issuer: string;
  /** Audience for user access tokens. */
  audience: string;
  /** Ed25519 public key (base64-encoded SPKI PEM) used to verify user tokens. */
  publicKey: string;
  /** Ed25519 private key (base64-encoded PKCS8 PEM); only the issuer needs it. */
  privateKey?: string | undefined;
  /**
   * Additional verification keys keyed by JWT `kid`, used during key rotation.
   * The current key must be part of this map when it is set.
   */
  publicKeys?: Readonly<Record<string, string>> | undefined;
  /**
   * Signing keys keyed by `kid`. The members service signs with
   * `signingKid`; other services never hold private keys.
   */
  privateKeys?: Readonly<Record<string, string>> | undefined;
  /** `kid` advertised in newly issued user tokens. */
  signingKid?: string | undefined;
  /** Shared secret used to sign and verify internal service tokens. */
  serviceSecret: string;
  /**
   * Previously issued service secrets still accepted during rotation. The
   * first entry of `serviceSecrets` is the active signing secret.
   */
  serviceSecrets?: readonly string[] | undefined;
  /** Audience for internal service tokens. */
  serviceAudience: string;
}

/** The environment subset required to build a {@link TokenConfig}. */
export interface TokenEnv {
  JWT_ISSUER: string;
  JWT_AUDIENCE: string;
  JWT_PUBLIC_KEY: string;
  JWT_PRIVATE_KEY?: string | undefined;
  SERVICE_JWT_SECRET: string;
  SERVICE_JWT_AUDIENCE: string;
  /** Optional JSON object of `kid -> base64 PEM` used during rotation. */
  JWT_PUBLIC_KEYS?: string | undefined;
  /** Optional JSON object of `kid -> base64 PEM`; members only. */
  JWT_PRIVATE_KEYS?: string | undefined;
  /** Which `kid` signs new tokens. Defaults to the first configured key. */
  JWT_SIGNING_KID?: string | undefined;
  /** Optional comma-separated service secrets, newest first. */
  SERVICE_JWT_SECRETS?: string | undefined;
}

const encoder = new TextEncoder();

/** Accepts either a raw PEM string or a base64-encoded PEM string. */
export function decodePem(value: string): string {
  if (value.includes('-----BEGIN')) return value;
  const decoded = Buffer.from(value, 'base64').toString('utf8');
  if (!decoded.includes('-----BEGIN')) {
    throw new Error('Invalid key: expected a PEM string or a base64-encoded PEM string');
  }
  return decoded;
}

/** Parses a JSON `kid -> key` map; throws on malformed configuration. */
export function parseKeyMap(
  value: string | undefined,
  label: string,
): Record<string, string> | undefined {
  if (!value?.trim()) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error(`${label} must be a JSON object mapping key ids to PEM values`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON object mapping key ids to PEM values`);
  }
  const entries = Object.entries(parsed as Record<string, unknown>);
  if (entries.length === 0) throw new Error(`${label} must contain at least one key`);
  for (const [kid, key] of entries) {
    if (!kid.trim() || typeof key !== 'string' || key.length === 0) {
      throw new Error(`${label} contains an invalid key entry`);
    }
  }
  return parsed as Record<string, string>;
}

export function tokenConfigFromEnv(source: TokenEnv): TokenConfig {
  const publicKeys = parseKeyMap(source.JWT_PUBLIC_KEYS, 'JWT_PUBLIC_KEYS');
  const privateKeys = parseKeyMap(source.JWT_PRIVATE_KEYS, 'JWT_PRIVATE_KEYS');
  const serviceSecrets = source.SERVICE_JWT_SECRETS?.split(',')
    .map((secret) => secret.trim())
    .filter((secret) => secret.length > 0);

  return {
    issuer: source.JWT_ISSUER,
    audience: source.JWT_AUDIENCE,
    publicKey: source.JWT_PUBLIC_KEY,
    privateKey: source.JWT_PRIVATE_KEY,
    publicKeys,
    privateKeys,
    signingKid: source.JWT_SIGNING_KID ?? (publicKeys ? Object.keys(publicKeys)[0] : undefined),
    serviceSecret: serviceSecrets?.[0] ?? source.SERVICE_JWT_SECRET,
    serviceSecrets,
    serviceAudience: source.SERVICE_JWT_AUDIENCE,
  };
}

const keyCache = new Map<string, Promise<KeyLike>>();

function cachedKey(pem: string, importer: (pem: string) => Promise<KeyLike>): Promise<KeyLike> {
  let key = keyCache.get(pem);
  if (!key) {
    key = importer(decodePem(pem));
    keyCache.set(pem, key);
  }
  return key;
}

function publicKey(config: TokenConfig, kid?: string): Promise<KeyLike> {
  if (kid && config.publicKeys && !config.publicKeys[kid]) {
    throw new Error(`Unknown signing key: ${kid}`);
  }
  const material = kid && config.publicKeys ? config.publicKeys[kid] : undefined;
  return cachedKey(material ?? config.publicKey, (pem) => importSPKI(pem, 'EdDSA'));
}

function privateKey(config: TokenConfig): Promise<KeyLike> {
  const material =
    config.privateKeys && config.signingKid
      ? config.privateKeys[config.signingKid]
      : config.privateKey;
  if (!material) {
    throw new AppError(ErrorCodes.INTERNAL_SERVER_ERROR, 'Access token signing key is missing', {
      expose: false,
    });
  }
  return cachedKey(material, (pem) => importPKCS8(pem, 'EdDSA'));
}

function serviceKeys(config: TokenConfig): Uint8Array[] {
  const secrets = config.serviceSecrets?.length ? config.serviceSecrets : [config.serviceSecret];
  return secrets.map((secret) => encoder.encode(secret));
}

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Signs a short-lived access token for an authenticated account. */
export async function signAccessToken(
  user: AuthUser,
  config: TokenConfig,
  ttl: string | number = '15m',
): Promise<string> {
  if (user.role === 'SERVICE') {
    throw new AppError(
      ErrorCodes.INTERNAL_SERVER_ERROR,
      'Service identities cannot sign user tokens',
      {
        expose: false,
      },
    );
  }

  const expiresAt = typeof ttl === 'number' ? Math.floor(Date.now() / 1000) + ttl : ttl;
  return new SignJWT({
    email: user.email,
    role: user.role,
    ev: user.emailVerified,
    typ: 'access',
  })
    .setProtectedHeader({
      alg: 'EdDSA',
      typ: 'JWT',
      ...(config.signingKid ? { kid: config.signingKid } : {}),
    })
    .setSubject(user.accountId)
    .setIssuer(config.issuer)
    .setAudience(config.audience)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(await privateKey(config));
}

/**
 * Signs a service token used for trusted service-to-service GraphQL calls.
 * Service tokens are intentionally short-lived and carry no user identity.
 */
export async function signServiceToken(
  serviceName: string,
  config: TokenConfig,
  ttl: string = '60s',
): Promise<string> {
  return new SignJWT({
    email: `${serviceName}@internal`,
    role: 'SERVICE',
    ev: true,
    typ: 'access',
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(`service:${serviceName}`)
    .setIssuer(config.issuer)
    .setAudience(config.serviceAudience)
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(serviceKeys(config)[0]!);
}

/** Verifies an access token and returns its identity claims. */
export async function verifyAccessToken(token: string, config: TokenConfig): Promise<AuthUser> {
  try {
    const header = decodeProtectedHeader(token);

    if (header.alg === 'HS256') {
      // Accept previous secrets during a rotation window; only the newest one
      // signs. Every candidate is tried to avoid a hard cutover.
      let payload: JWTPayload | undefined;
      let lastError: unknown;
      for (const key of serviceKeys(config)) {
        try {
          const result = await jwtVerify(token, key, {
            issuer: config.issuer,
            audience: config.serviceAudience,
            algorithms: ['HS256'],
            requiredClaims: ['sub', 'email', 'role'],
          });
          payload = result.payload;
          break;
        } catch (error) {
          lastError = error;
        }
      }
      if (!payload) throw lastError ?? new Error('Invalid service token');

      if (
        payload.role !== 'SERVICE' ||
        payload.typ !== 'access' ||
        typeof payload.sub !== 'string' ||
        !payload.sub.startsWith('service:') ||
        typeof payload.email !== 'string'
      ) {
        throw new Error('Malformed service token');
      }

      return { accountId: payload.sub, email: payload.email, role: 'SERVICE', emailVerified: true };
    }

    if (header.alg === 'EdDSA') {
      const { payload } = await jwtVerify(
        token,
        await publicKey(config, typeof header.kid === 'string' ? header.kid : undefined),
        {
          issuer: config.issuer,
          audience: config.audience,
          algorithms: ['EdDSA'],
          requiredClaims: ['sub', 'email', 'role'],
        },
      );

      if (!payload.sub || typeof payload.email !== 'string' || !isRole(payload.role)) {
        throw new Error('Token is missing required claims');
      }
      // Service identities must never be mintable with the user signing key.
      if (payload.role === 'SERVICE' || payload.typ !== 'access') {
        throw new Error('Unexpected token type');
      }

      if (typeof payload.ev !== 'boolean') {
        throw new Error('Token is missing the email verification claim');
      }

      return {
        accountId: payload.sub,
        email: payload.email,
        role: payload.role,
        emailVerified: payload.ev,
      };
    }

    throw new Error('Unsupported token algorithm');
  } catch (error) {
    // Do not leak the underlying reason (expired vs. bad signature) to clients.
    throw new AppError(ErrorCodes.UNAUTHENTICATED, 'Invalid or expired access token', {
      cause: error,
    });
  }
}

/** Extracts a bearer token from an HTTP Authorization header. */
export function readBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token || rest.length > 0) return null;
  return token;
}

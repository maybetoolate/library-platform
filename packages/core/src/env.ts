/**
 * Environment loading and validation.
 *
 * Every service validates its configuration with Zod at boot so that a missing
 * or malformed variable fails fast instead of surfacing as a confusing runtime
 * error later.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { config as loadDotenvFile } from 'dotenv';
import { z } from 'zod';

/** Walks up from `start` until a file with `fileName` is found. */
function findUp(fileName: string, start: string = process.cwd()): string | undefined {
  let dir = start;
  for (;;) {
    const candidate = join(dir, fileName);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

/**
 * Loads the closest `.env` file. Services live two levels below the repository
 * root, so walking upwards makes `pnpm --filter ... dev` pick up the root env.
 */
export function loadDotenv(): void {
  const path = findUp('.env');
  if (path) loadDotenvFile({ path });
}

/**
 * Development-only key material shipped in `.env.example`.
 *
 * It exists so a fresh checkout boots without ceremony, but `loadEnv` refuses
 * to start with these values when `NODE_ENV=production`.
 */
export const DEV_PLACEHOLDERS = {
  JWT_PRIVATE_KEY:
    'LS0tLS1CRUdJTiBQUklWQVRFIEtFWS0tLS0tCk1DNENBUUF3QlFZREsyVndCQ0lFSUlUU2crT0liU0F2Q044U09xOTdCb0pnWnduek1iS0hZZHlCREZVTXpXWkIKLS0tLS1FTkQgUFJJVkFURSBLRVktLS0tLQo=',
  JWT_PUBLIC_KEY:
    'LS0tLS1CRUdJTiBQVUJMSUMgS0VZLS0tLS0KTUNvd0JRWURLMlZ3QXlFQWpOdXptV3AyV2dWMUNxNFlaZVI3RGFMWWFpNmUzbUYrVXZ2SDNMQlY1dnc9Ci0tLS0tRU5EIFBVQkxJQyBLRVktLS0tLQo=',
  SERVICE_JWT_SECRET: '18c5423e5ca4a3169f2571ecdf58341c1c6339ed32ce60c32326be91fe220a12',
} as const;

/** Variables shared by every subgraph and the federation edge. */
export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  JWT_ISSUER: z.string().default('library-platform'),
  /** Audience for end-user access tokens. */
  JWT_AUDIENCE: z.string().default('library-api'),
  /** Ed25519 public key (base64-encoded SPKI PEM) used to verify user tokens. */
  JWT_PUBLIC_KEY: z.string().min(1, 'JWT_PUBLIC_KEY is required'),
  /** Ed25519 private key (base64-encoded PKCS8 PEM); only the issuer needs it. */
  JWT_PRIVATE_KEY: z.string().min(1).optional(),
  /** Optional JSON map of `kid -> base64 PEM` for zero-downtime key rotation. */
  JWT_PUBLIC_KEYS: z.string().optional(),
  JWT_PRIVATE_KEYS: z.string().optional(),
  JWT_SIGNING_KID: z.string().optional(),
  /** Shared HMAC secret for internal service tokens (distinct from user keys). */
  SERVICE_JWT_SECRET: z.string().min(32, 'SERVICE_JWT_SECRET must be at least 32 characters long'),
  SERVICE_JWT_AUDIENCE: z.string().default('library-internal'),
  /** Optional comma-separated service secrets, newest first, for rotation. */
  SERVICE_JWT_SECRETS: z.string().optional(),

  /** Per-subgraph GraphQL operation shape limits (DoS protection). */
  GRAPHQL_MAX_DEPTH: z.coerce.number().int().min(1).max(100).default(15),
  GRAPHQL_MAX_ALIASES: z.coerce.number().int().min(1).max(10_000).default(100),
  GRAPHQL_MAX_ROOT_FIELDS: z.coerce.number().int().min(1).max(1_000).default(20),
});

/** `"true"`/`"false"` -> boolean, with an explicit error for anything else. */
export const booleanEnv = z.enum(['true', 'false']).transform((value) => value === 'true');

/**
 * Treats blank environment values as unset before validation.
 *
 * `.env` files express optional settings as `KEY=`, which should behave like
 * omitting the variable rather than failing string validation.
 */
export function optionalEnv<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema,
  );
}

/**
 * Configuration every database-backed service shares.
 *
 * The database URL itself is service-specific (`CATALOG_DATABASE_URL`, ...),
 * but Redis and boot-time migrations are universal.
 */
export const serviceEnvSchema = z.object({
  /** Redis backs caches, throttles, token stores and BullMQ. */
  REDIS_URL: z.string().min(1),
  /** Apply pending migrations before serving traffic. */
  RUN_MIGRATIONS: booleanEnv.default(true),
});

/** Services that publish or consume RabbitMQ domain events. */
export const eventBusEnvSchema = z.object({
  RABBITMQ_URL: z.string().min(1),
});

/** Services that run BullMQ background workers in-process. */
export const workerEnvSchema = z.object({
  RUN_WORKERS: booleanEnv.default(true),
});

/**
 * Parses and validates an environment object.
 *
 * Validation failures print every offending variable and terminate the process,
 * because a service with an invalid configuration must never start serving.
 */
export function loadEnv<T extends z.ZodTypeAny>(
  schema: T,
  source: NodeJS.ProcessEnv = process.env,
): z.infer<T> {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    console.error(`Invalid environment configuration:\n${details}\n`);

    // Configuration helpers are called at module load; exiting here is the
    // safest behaviour for a process that cannot function without the values.
    process.exit(1);
  }

  // Never run production with the development key material from .env.example.
  const values = parsed.data as Record<string, unknown>;
  if (values.NODE_ENV === 'production') {
    const offenders = Object.entries(DEV_PLACEHOLDERS)
      .filter(([key, placeholder]) => values[key] === placeholder)
      .map(([key]) => key);
    if (offenders.length > 0) {
      console.error(
        `Refusing to start: production uses development credentials for ${offenders.join(', ')}.\n` +
          'Generate fresh key material (see README "Configuration") before deploying.\n',
      );
      process.exit(1);
    }
  }

  return parsed.data;
}

/** Normalises user supplied emails for storage and comparisons. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Projects validated configuration onto the `env` shape every service exposes.
 *
 * Variables stay prefixed per service (`CATALOG_PORT`, ...) so one `.env` can
 * describe the whole stack, while application code reads the same unprefixed
 * `port`/`databaseUrl` pair everywhere.
 */
export function serviceEnv<
  TParsed extends object,
  TPortKey extends keyof TParsed & string,
  TDatabaseUrlKey extends keyof TParsed & string,
>(
  parsed: TParsed,
  portKey: TPortKey,
  databaseUrlKey: TDatabaseUrlKey,
): TParsed & { port: TParsed[TPortKey]; databaseUrl: TParsed[TDatabaseUrlKey] } {
  return { ...parsed, port: parsed[portKey], databaseUrl: parsed[databaseUrlKey] };
}

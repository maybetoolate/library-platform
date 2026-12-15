/**
 * Password hashing using Node's built-in scrypt.
 *
 * scrypt is deliberately memory-hard and available without native
 * dependencies, which keeps container builds simple. Hashes are self-describing
 * (`scrypt$N$r$p$salt$hash`) so parameters can be raised without breaking
 * existing credentials.
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { Errors } from '../errors.js';

/**
 * Cost parameters for new hashes.
 *
 * `N = 2^16` with `r = 8` costs ~64 MiB per hash, which is above OWASP's
 * minimum recommendation and still cheap enough for a login endpoint. Existing
 * hashes keep the parameters encoded in the record, so raising this value
 * never invalidates stored credentials; `needsRehash` drives an upgrade on the
 * next successful login.
 */
const PARAMS = {
  N: 65_536,
  r: 8,
  p: 1,
  keyLength: 64,
  saltBytes: 16,
} as const;

/** Upper bound for scrypt memory; protects verification from hostile hashes. */
const MAX_MEMORY_BYTES = 128 * 1024 * 1024;

interface ParsedHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
}

/**
 * Parses the self-describing hash format used by both verification and rehash
 * checks, so the two callers cannot disagree about what a valid record is.
 * Empty salt/hash buffers are returned as-is; verification rejects them.
 */
function parseHash(stored: string): ParsedHash | null {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return null;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return null;

  return {
    N,
    r,
    p,
    salt: Buffer.from(parts[4] ?? '', 'base64url'),
    hash: Buffer.from(parts[5] ?? '', 'base64url'),
  };
}

function scrypt(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: { N: number; r: number; p: number; maxmem: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derived) => {
      if (error) reject(error);
      else resolve(derived);
    });
  });
}

/** Hashes a plaintext password into a self-describing string. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(PARAMS.saltBytes);
  const derived = await scrypt(password, salt, PARAMS.keyLength, {
    N: PARAMS.N,
    r: PARAMS.r,
    p: PARAMS.p,
    maxmem: MAX_MEMORY_BYTES,
  });

  return [
    'scrypt',
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString('base64url'),
    derived.toString('base64url'),
  ].join('$');
}

/**
 * Verifies a password against a stored hash.
 * Returns `false` for malformed hashes instead of throwing so that corrupted
 * records cannot be used to probe timing behaviour.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parseHash(stored);
  if (!parsed) return false;

  const { N, r, p, salt, hash } = parsed;
  if (salt.length === 0 || hash.length === 0) return false;

  try {
    const actual = await scrypt(password, salt, hash.length, {
      N,
      r,
      p,
      maxmem: MAX_MEMORY_BYTES,
    });
    return actual.length === hash.length && timingSafeEqual(actual, hash);
  } catch {
    return false;
  }
}

/**
 * Returns true when a stored hash was produced with weaker parameters than the
 * current policy, so the caller can transparently upgrade it after a successful
 * login.
 */
export function needsRehash(stored: string): boolean {
  const parsed = parseHash(stored);
  if (!parsed) return true;

  return parsed.N < PARAMS.N || parsed.r < PARAMS.r || parsed.p < PARAMS.p;
}

/**
 * Enforces the platform password policy.
 * Throws a `BAD_USER_INPUT` AppError, which is safe to expose to clients.
 */
export function assertStrongPassword(password: string): void {
  if (password.length < 10) {
    throw Errors.badInput('Password must be at least 10 characters long');
  }
  if (password.length > 200) {
    throw Errors.badInput('Password must be at most 200 characters long');
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw Errors.badInput('Password must contain at least one letter and one number');
  }
}

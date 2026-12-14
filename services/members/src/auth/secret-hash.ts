/**
 * Secret generation and hashing for opaque credentials.
 *
 * Refresh tokens, verification tokens and throttled login emails are all
 * secrets or PII that must not be stored verbatim. Generation and hashing live
 * in one place so every store uses the same entropy and encoding.
 */
import { createHash, randomBytes } from 'node:crypto';

/** Generates a URL-safe token with `byteLength` bytes of entropy. */
export function generateToken(byteLength: number): string {
  return randomBytes(byteLength).toString('base64url');
}

export function hashSecret(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

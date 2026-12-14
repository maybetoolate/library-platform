/**
 * SHA-256 hashing for secrets used as Redis keys.
 *
 * Refresh tokens, verification tokens and throttled login emails are all
 * secrets or PII that must not be stored verbatim. Hashing lives in one place
 * so every store uses the same algorithm and encoding.
 */
import { createHash } from 'node:crypto';

export function hashSecret(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

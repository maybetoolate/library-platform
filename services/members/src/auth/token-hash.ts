/**
 * Opaque bearer-token hashing.
 *
 * Refresh tokens and email-verification tokens are secrets that travel through
 * browsers and inboxes. Only their SHA-256 digest is stored, so a Redis dump
 * cannot be replayed. Hashing lives in one place so both stores use the same
 * algorithm and encoding.
 */
import { createHash } from 'node:crypto';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

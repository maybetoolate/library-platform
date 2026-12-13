/**
 * Human-readable, non-sequential membership numbers.
 *
 * Format: `LIB-<year>-XXXXXX` using an unambiguous alphabet (no 0/O/1/I).
 * Random suffixes avoid leaking member counts and make enumeration impractical.
 */
import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateMembershipNumber(now: Date = new Date()): string {
  let suffix = '';
  for (let index = 0; index < 6; index += 1) {
    suffix += ALPHABET[randomInt(ALPHABET.length)];
  }
  return `LIB-${now.getUTCFullYear()}-${suffix}`;
}

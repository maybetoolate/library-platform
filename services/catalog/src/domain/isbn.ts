/**
 * ISBN-13 normalisation and checksum validation.
 *
 * Storing ISBNs without separators keeps lookups and uniqueness constraints
 * meaningful; validating the check digit catches the vast majority of typos.
 */
import { Errors } from '@lib/core';

/** Removes spaces and dashes from a user supplied ISBN. */
export function normalizeIsbn(value: string): string {
  return value.replace(/[\s-]/g, '');
}

/** Validates the ISBN-13 check digit (mod 10, alternating 1/3 weights). */
export function isValidIsbn13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;

  let sum = 0;
  for (let index = 0; index < 12; index += 1) {
    const digit = Number(value[index]);
    sum += index % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(value[12]);
}

/** Normalises and validates an ISBN-13, throwing a client-safe error. */
export function parseIsbn13(value: string): string {
  const normalized = normalizeIsbn(value);
  if (!isValidIsbn13(normalized)) {
    throw Errors.badInput('ISBN-13 is invalid (expected 13 digits with a valid check digit)');
  }
  return normalized;
}

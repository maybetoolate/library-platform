/**
 * URL-safe slug generation.
 */
import { Errors } from '@lib/core';

/** Lowercases, strips accents/punctuation and collapses whitespace to dashes. */
export function slugify(value: string): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  if (!slug) throw Errors.badInput('Value cannot be converted into a slug');
  return slug;
}

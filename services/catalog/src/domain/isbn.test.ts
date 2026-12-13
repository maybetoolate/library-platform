import { describe, expect, it } from 'vitest';
import { isValidIsbn13, normalizeIsbn, parseIsbn13 } from './isbn.js';

describe('ISBN-13 helpers', () => {
  it('accepts a valid ISBN-13', () => {
    expect(isValidIsbn13('9780306406157')).toBe(true);
  });

  it('rejects a bad check digit', () => {
    expect(isValidIsbn13('9780306406158')).toBe(false);
  });

  it('rejects non-numeric values', () => {
    expect(isValidIsbn13('978030640615X')).toBe(false);
  });

  it('normalises separators', () => {
    expect(normalizeIsbn('978-0-306-40615-7')).toBe('9780306406157');
  });

  it('throws a client-safe error for invalid input', () => {
    expect(() => parseIsbn13('123')).toThrowError(/ISBN-13 is invalid/);
  });
});

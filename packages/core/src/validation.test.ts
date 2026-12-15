import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { countryCode, enumKeys, invertEnum, parseInput } from './validation.js';

describe('parseInput', () => {
  it('returns the parsed value', () => {
    const parsed = parseInput(z.object({ name: z.string().trim() }), { name: ' Ada ' });

    expect(parsed).toEqual({ name: 'Ada' });
  });

  it('reports field paths for invalid input', () => {
    let error: unknown;
    try {
      parseInput(z.object({ name: z.string().min(2) }), { name: '' });
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toMatchObject({
      code: 'BAD_USER_INPUT',
      details: { issues: [{ path: 'name', message: expect.any(String) }] },
    });
  });
});

describe('enumKeys', () => {
  it('returns map keys in declaration order', () => {
    expect(enumKeys({ ACTIVE: 'active', CLOSED: 'closed' })).toEqual(['ACTIVE', 'CLOSED']);
  });
});

describe('invertEnum', () => {
  it('swaps domain and GraphQL names', () => {
    const forward = { active: 'ACTIVE', closed: 'CLOSED' } as const;
    const inverse = invertEnum(forward);

    expect(inverse).toEqual({ ACTIVE: 'active', CLOSED: 'closed' });
  });
});

describe('countryCode', () => {
  it('normalises an alpha-2 country code', () => {
    expect(parseInput(z.object({ country: countryCode }), { country: ' us ' })).toEqual({
      country: 'US',
    });
  });
});

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { enumKeys, parseInput } from './validation.js';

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

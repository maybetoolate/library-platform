import { describe, expect, it } from 'vitest';
import { CLIENT_SAFE_ERROR_CODES, Errors, requireFound, withMappedErrors } from './errors.js';

describe('CLIENT_SAFE_ERROR_CODES', () => {
  it('lists the caller-facing domain codes', () => {
    expect(CLIENT_SAFE_ERROR_CODES).toEqual([
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'BAD_USER_INPUT',
      'NOT_FOUND',
      'CONFLICT',
      'RATE_LIMITED',
    ]);
  });

  it('does not expose dependency failures', () => {
    expect(CLIENT_SAFE_ERROR_CODES).not.toContain('DEPENDENCY_UNAVAILABLE');
  });
});

describe('Errors.rateLimited', () => {
  it('uses the rate-limited status and client-safe details', () => {
    const error = Errors.rateLimited('Slow down', { retryAfterSeconds: 30 });

    expect(error).toMatchObject({
      code: 'RATE_LIMITED',
      httpStatus: 429,
      message: 'Slow down',
      details: { retryAfterSeconds: 30 },
    });
  });
});

describe('requireFound', () => {
  it('returns the loaded value', () => {
    expect(requireFound({ id: 'b1' }, 'Book', 'b1')).toEqual({ id: 'b1' });
  });

  it('throws a not-found error when the value is missing', () => {
    expect(() => requireFound(null, 'Book', 'missing')).toThrowError(
      "Book 'missing' was not found",
    );
    expect(() => requireFound(undefined, 'Book')).toThrowError('Book was not found');
  });
});

describe('withMappedErrors', () => {
  it('returns the operation result', async () => {
    await expect(
      withMappedErrors(
        async () => 42,
        () => Errors.internal('unused'),
      ),
    ).resolves.toBe(42);
  });

  it('translates a thrown failure', async () => {
    const translated = Errors.conflict('mapped');

    await expect(
      withMappedErrors(
        async () => {
          throw new Error('database failure');
        },
        () => translated,
      ),
    ).rejects.toBe(translated);
  });

  it('allows the mapper to keep the original error', async () => {
    const original = new Error('database failure');

    await expect(
      withMappedErrors(
        async () => {
          throw original;
        },
        (error) => error,
      ),
    ).rejects.toBe(original);
  });
});

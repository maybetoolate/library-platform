import { describe, expect, it } from 'vitest';
import { Errors, requireFound, withMappedErrors } from './errors.js';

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

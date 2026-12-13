import { describe, expect, it } from 'vitest';
import { Errors, withMappedErrors } from './errors.js';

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

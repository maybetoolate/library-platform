import { AppError } from '@lib/core';
import { describe, expect, it } from 'vitest';
import { mapDatabaseError, withDatabaseErrors } from './db-errors.js';

function postgresError(code: string, constraint?: string): Error {
  return Object.assign(new Error('database failure'), { code, constraint });
}

describe('mapDatabaseError', () => {
  it('maps a duplicate ISBN to a conflict', () => {
    const error = mapDatabaseError(postgresError('23505', 'books_isbn13_unique'));

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('CONFLICT');
    expect(error.message).toMatch(/ISBN/);
  });

  it('maps a duplicate slug to a conflict', () => {
    const error = mapDatabaseError(postgresError('23505', 'genres_slug_unique'));

    expect((error as AppError).code).toBe('CONFLICT');
    expect(error.message).toMatch(/slug/);
  });

  it('falls back to a generic conflict for other unique violations', () => {
    const error = mapDatabaseError(postgresError('23505', 'publishers_name_unique'));

    expect((error as AppError).code).toBe('CONFLICT');
    expect(error.message).toMatch(/already exists/);
  });

  it('maps foreign key and check violations to bad input', () => {
    expect((mapDatabaseError(postgresError('23503')) as AppError).code).toBe('BAD_USER_INPUT');
    expect((mapDatabaseError(postgresError('23514')) as AppError).code).toBe('BAD_USER_INPUT');
  });

  it('passes unexpected errors through unchanged', () => {
    const original = new Error('connection reset');

    expect(mapDatabaseError(original)).toBe(original);
  });

  it('wraps non-error values', () => {
    const error = mapDatabaseError('boom');

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('INTERNAL_SERVER_ERROR');
  });
});

describe('withDatabaseErrors', () => {
  it('returns the operation result', async () => {
    await expect(withDatabaseErrors(async () => 42)).resolves.toBe(42);
  });

  it('translates database failures', async () => {
    await expect(
      withDatabaseErrors(async () => {
        throw postgresError('23503');
      }),
    ).rejects.toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

import { AppError, Errors } from '@lib/core';
import { describe, expect, it } from 'vitest';
import {
  asPostgresError,
  createDatabaseErrorMapper,
  isForeignKeyViolation,
  isUniqueViolation,
  mapDatabaseError,
  uniqueViolationHandler,
  withDatabaseErrors,
} from './errors.js';

function postgresError(code: string, constraint?: string): Error {
  return Object.assign(new Error('database failure'), { code, constraint });
}

describe('postgres error helpers', () => {
  it('reads SQLSTATE fields from thrown values', () => {
    const error = postgresError('23505', 'widgets_code_unique');

    expect(asPostgresError(error)).toMatchObject({
      code: '23505',
      constraint: 'widgets_code_unique',
    });
    expect(asPostgresError('boom')).toEqual({});
  });

  it('detects unique violations with and without a constraint', () => {
    const error = postgresError('23505', 'widgets_code_unique');

    expect(isUniqueViolation(error)).toBe(true);
    expect(isUniqueViolation(error, 'widgets_code_unique')).toBe(true);
    expect(isUniqueViolation(error, 'widgets_name_unique')).toBe(false);
    expect(isUniqueViolation(postgresError('23503'))).toBe(false);
  });

  it('detects foreign-key violations with and without a constraint', () => {
    const error = postgresError('23503', 'loans_copy_id_copies_id_fk');

    expect(isForeignKeyViolation(error)).toBe(true);
    expect(isForeignKeyViolation(error, 'loans_copy_id_copies_id_fk')).toBe(true);
    expect(isForeignKeyViolation(error, 'other_fk')).toBe(false);
    expect(isForeignKeyViolation(postgresError('23505'))).toBe(false);
  });
});

describe('mapDatabaseError', () => {
  it('uses the generic conflict when no handler claims the unique violation', () => {
    const error = mapDatabaseError(postgresError('23505', 'widgets_name_unique'));

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('CONFLICT');
    expect(error.message).toMatch(/already exists/);
  });

  it('lets the service name its own unique constraint', () => {
    const error = mapDatabaseError(postgresError('23505', 'widgets_code_unique'), () =>
      Errors.conflict('This widget code is taken'),
    );

    expect(error.message).toBe('This widget code is taken');
  });

  it('maps constraint names through a message table', () => {
    const handler = uniqueViolationHandler({
      widgets_code_unique: 'This widget code is taken',
    });

    expect(handler(asPostgresError(postgresError('23505', 'widgets_code_unique')))).toMatchObject({
      code: 'CONFLICT',
      message: 'This widget code is taken',
    });
    expect(handler(asPostgresError(postgresError('23505', 'widgets_name_unique')))).toBeUndefined();
  });

  it('uses a fallback message for unlisted constraints when one is given', () => {
    const handler = uniqueViolationHandler({}, 'This widget already exists');

    expect(handler(asPostgresError(postgresError('23505', 'widgets_name_unique')))).toMatchObject({
      code: 'CONFLICT',
      message: 'This widget already exists',
    });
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

describe('createDatabaseErrorMapper', () => {
  it('applies the same constraint handler to both entry points', async () => {
    const mapper = createDatabaseErrorMapper(() => Errors.conflict('Widget code is taken'));
    const error = postgresError('23505', 'widgets_code_unique');

    expect(mapper.mapDatabaseError(error).message).toBe('Widget code is taken');
    await expect(
      mapper.withDatabaseErrors(async () => {
        throw error;
      }),
    ).rejects.toMatchObject({ message: 'Widget code is taken' });
  });
});

/**
 * Database error translation for files.
 */
import { Errors, withMappedErrors } from '@lib/core';

interface PostgresError {
  code?: string;
  constraint?: string;
}

export function mapDatabaseError(error: unknown): Error {
  const pgError = error as PostgresError;

  switch (pgError.code) {
    case '23505':
      return Errors.conflict('A file with this object key already exists');
    case '23503':
      return Errors.badInput('Referenced record does not exist');
    default:
      return error instanceof Error ? error : Errors.internal('Database operation failed', error);
  }
}

/** Runs a database operation and translates PostgreSQL failures. */
export async function withDatabaseErrors<T>(operation: () => Promise<T>): Promise<T> {
  return withMappedErrors(operation, mapDatabaseError);
}

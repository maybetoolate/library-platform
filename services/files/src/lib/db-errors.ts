/**
 * Database error translation for files.
 */
import { Errors } from '@lib/core';
import {
  mapDatabaseError as mapPostgresError,
  withDatabaseErrors as runWithDatabaseErrors,
  type PostgresError,
} from '@lib/db';

function uniqueViolation(_error: PostgresError): Error {
  return Errors.conflict('A file with this object key already exists');
}

export function mapDatabaseError(error: unknown): Error {
  return mapPostgresError(error, uniqueViolation);
}

/** Runs a database operation and translates PostgreSQL failures. */
export async function withDatabaseErrors<T>(operation: () => Promise<T>): Promise<T> {
  return runWithDatabaseErrors(operation, uniqueViolation);
}

/**
 * Database error translation for files.
 */
import { Errors } from '@lib/core';
import { createDatabaseErrorMapper, type PostgresError } from '@lib/db';

function uniqueViolation(_error: PostgresError): Error {
  return Errors.conflict('A file with this object key already exists');
}

/** Runs a database operation and translates PostgreSQL failures. */
export const { mapDatabaseError, withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

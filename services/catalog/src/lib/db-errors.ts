/**
 * Database error translation.
 *
 * PostgreSQL error codes are mapped to domain-level GraphQL errors so clients
 * get actionable messages instead of `duplicate key value violates ...`.
 */
import { Errors } from '@lib/core';
import { createDatabaseErrorMapper, type PostgresError } from '@lib/db';

function uniqueViolation(error: PostgresError): Error | undefined {
  if (error.constraint?.includes('isbn')) {
    return Errors.conflict('A book with this ISBN already exists');
  }
  if (error.constraint?.includes('slug')) {
    return Errors.conflict('A record with this slug already exists');
  }
  if (error.constraint?.includes('email')) {
    return Errors.conflict('An account with this email already exists');
  }
  return undefined;
}

/**
 * Runs a database operation and translates PostgreSQL failures.
 *
 * Use-cases describe the query; the error mapping and `try`/`catch` stay here.
 */
export const { mapDatabaseError, withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

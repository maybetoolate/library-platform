/**
 * Database error translation for members.
 */
import { Errors } from '@lib/core';
import { createDatabaseErrorMapper, type PostgresError } from '@lib/db';

function uniqueViolation(error: PostgresError): Error | undefined {
  if (error.constraint === 'accounts_email_unique') {
    return Errors.conflict('An account with this email already exists');
  }
  return undefined;
}

/** Runs a database operation and translates PostgreSQL failures. */
export const { mapDatabaseError, withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

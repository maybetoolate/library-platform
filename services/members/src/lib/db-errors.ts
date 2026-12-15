/**
 * Database error translation for members.
 */
import { createDatabaseErrorMapper, uniqueViolationHandler } from '@lib/db';

const uniqueViolation = uniqueViolationHandler({
  accounts_email_unique: 'An account with this email already exists',
});

/** Runs a database operation and translates PostgreSQL failures. */
export const { withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

/**
 * Database error translation.
 *
 * PostgreSQL error codes are mapped to domain-level GraphQL errors so clients
 * get actionable messages instead of `duplicate key value violates ...`.
 */
import { createDatabaseErrorMapper, uniqueViolationHandler } from '@lib/db';

const uniqueViolation = uniqueViolationHandler({
  books_isbn13_unique: 'A book with this ISBN already exists',
  genres_slug_unique: 'A record with this slug already exists',
});

/**
 * Runs a database operation and translates PostgreSQL failures.
 *
 * Use-cases describe the query; the error mapping and `try`/`catch` stay here.
 */
export const { mapDatabaseError, withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

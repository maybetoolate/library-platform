/**
 * Database error translation.
 *
 * PostgreSQL error codes are mapped to domain-level GraphQL errors so clients
 * get actionable messages instead of `duplicate key value violates ...`.
 */
import { Errors } from '@lib/core';

interface PostgresError {
  code?: string;
  constraint?: string;
  detail?: string;
}

export function mapDatabaseError(error: unknown): Error {
  const pgError = error as PostgresError;

  switch (pgError.code) {
    case '23505': // unique_violation
      if (pgError.constraint?.includes('isbn')) {
        return Errors.conflict('A book with this ISBN already exists');
      }
      if (pgError.constraint?.includes('slug')) {
        return Errors.conflict('A record with this slug already exists');
      }
      if (pgError.constraint?.includes('email')) {
        return Errors.conflict('An account with this email already exists');
      }
      return Errors.conflict('A record with these values already exists');
    case '23503': // foreign_key_violation
      return Errors.badInput('Referenced record does not exist');
    case '23514': // check_violation
      return Errors.badInput('A database constraint was violated');
    default:
      return error instanceof Error ? error : Errors.internal('Database operation failed', error);
  }
}

/**
 * Runs a database operation and translates PostgreSQL failures.
 *
 * Use-cases describe the query; the error mapping and `try`/`catch` stay here.
 */
export async function withDatabaseErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw mapDatabaseError(error);
  }
}

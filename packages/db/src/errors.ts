/**
 * PostgreSQL error translation.
 *
 * The SQLSTATE skeleton is the same in every service: unique, foreign-key and
 * check violations become GraphQL errors, anything else passes through. Services
 * only supply messages for the constraints they own.
 */
import { Errors, withMappedErrors } from '@lib/core';

export interface PostgresError {
  code?: string;
  constraint?: string;
  detail?: string;
}

/**
 * Maps a unique violation to a service-specific conflict. Returning `undefined`
 * falls back to a generic "already exists" message.
 */
export type UniqueViolationHandler = (error: PostgresError) => Error | undefined;

export function mapDatabaseError(error: unknown, onUnique?: UniqueViolationHandler): Error {
  const pgError = error as PostgresError;

  switch (pgError.code) {
    case '23505': // unique_violation
      return onUnique?.(pgError) ?? Errors.conflict('A record with these values already exists');
    case '23503': // foreign_key_violation
      return Errors.badInput('Referenced record does not exist');
    case '23514': // check_violation
      return Errors.badInput('A database constraint was violated');
    default:
      return error instanceof Error ? error : Errors.internal('Database operation failed', error);
  }
}

/** Runs a database operation and translates PostgreSQL failures. */
export function withDatabaseErrors<T>(
  operation: () => Promise<T>,
  onUnique?: UniqueViolationHandler,
): Promise<T> {
  return withMappedErrors(operation, (error) => mapDatabaseError(error, onUnique));
}

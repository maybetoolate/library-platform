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

/** Reads the SQLSTATE fields off an unknown thrown value. */
export function asPostgresError(error: unknown): PostgresError {
  return (typeof error === 'object' && error !== null ? error : {}) as PostgresError;
}

/** True for a unique violation, optionally narrowed to one constraint. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const pgError = asPostgresError(error);
  return (
    pgError.code === '23505' && (constraint === undefined || pgError.constraint === constraint)
  );
}

/** True for a foreign-key violation, optionally narrowed to one constraint. */
export function isForeignKeyViolation(error: unknown, constraint?: string): boolean {
  const pgError = asPostgresError(error);
  return (
    pgError.code === '23503' && (constraint === undefined || pgError.constraint === constraint)
  );
}

/**
 * Maps a unique violation to a service-specific conflict. Returning `undefined`
 * falls back to a generic "already exists" message.
 */
export type UniqueViolationHandler = (error: PostgresError) => Error | undefined;

/**
 * Builds a handler from constraint names and their user-facing messages.
 *
 * Services own the wording; the lookup, the optional fallback and the
 * `CONFLICT` construction stay here. An unlisted constraint returns
 * `undefined`, so `mapDatabaseError` applies its generic message.
 */
export function uniqueViolationHandler(
  messages: Readonly<Record<string, string>>,
  fallbackMessage?: string,
): UniqueViolationHandler {
  return (error) => {
    const message = error.constraint ? messages[error.constraint] : undefined;
    if (message) return Errors.conflict(message);
    return fallbackMessage ? Errors.conflict(fallbackMessage) : undefined;
  };
}

export function mapDatabaseError(error: unknown, onUnique?: UniqueViolationHandler): Error {
  const pgError = asPostgresError(error);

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

export interface DatabaseErrorMapper {
  mapDatabaseError: (error: unknown) => Error;
  withDatabaseErrors: <T>(operation: () => Promise<T>) => Promise<T>;
}

/**
 * Binds the shared PostgreSQL mapping to a service's constraint handler.
 *
 * Services export the two functions from one call so the mapper and the wrapper
 * can never disagree about which violations they claim.
 */
export function createDatabaseErrorMapper(onUnique?: UniqueViolationHandler): DatabaseErrorMapper {
  return {
    mapDatabaseError: (error) => mapDatabaseError(error, onUnique),
    withDatabaseErrors: (operation) => withDatabaseErrors(operation, onUnique),
  };
}

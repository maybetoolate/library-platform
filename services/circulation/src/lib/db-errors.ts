/**
 * Database error translation for circulation.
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
      if (pgError.constraint === 'loans_open_member_book_unique') {
        return Errors.conflict('This member already has an open loan for this book');
      }
      if (pgError.constraint === 'loans_open_copy_unique') {
        return Errors.conflict('This copy is already on loan');
      }
      if (pgError.constraint === 'holds_open_member_book_unique') {
        return Errors.conflict('This member already has an active hold for this book');
      }
      if (pgError.constraint === 'copies_barcode_unique') {
        return Errors.conflict('A copy with this barcode already exists');
      }
      return Errors.conflict('A record with these values already exists');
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

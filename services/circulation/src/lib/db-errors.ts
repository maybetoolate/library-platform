/**
 * Database error translation for circulation.
 */
import { Errors } from '@lib/core';
import { createDatabaseErrorMapper, type PostgresError } from '@lib/db';

function uniqueViolation(error: PostgresError): Error | undefined {
  switch (error.constraint) {
    case 'loans_open_member_book_unique':
      return Errors.conflict('This member already has an open loan for this book');
    case 'loans_open_copy_unique':
      return Errors.conflict('This copy is already on loan');
    case 'holds_open_member_book_unique':
      return Errors.conflict('This member already has an active hold for this book');
    case 'copies_barcode_unique':
      return Errors.conflict('A copy with this barcode already exists');
    default:
      return undefined;
  }
}

/** Runs a database operation and translates PostgreSQL failures. */
export const { mapDatabaseError, withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

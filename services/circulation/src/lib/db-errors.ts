/**
 * Database error translation for circulation.
 */
import { createDatabaseErrorMapper, uniqueViolationHandler } from '@lib/db';

const uniqueViolation = uniqueViolationHandler({
  loans_open_member_book_unique: 'This member already has an open loan for this book',
  loans_open_copy_unique: 'This copy is already on loan',
  holds_open_member_book_unique: 'This member already has an active hold for this book',
  copies_barcode_unique: 'A copy with this barcode already exists',
});

/** Runs a database operation and translates PostgreSQL failures. */
export const { mapDatabaseError, withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

/**
 * Database error translation for files.
 */
import { createDatabaseErrorMapper, uniqueViolationHandler } from '@lib/db';

const uniqueViolation = uniqueViolationHandler({
  file_assets_object_key_unique: 'A file with this object key already exists',
});

/** Runs a database operation and translates PostgreSQL failures. */
export const { withDatabaseErrors } = createDatabaseErrorMapper(uniqueViolation);

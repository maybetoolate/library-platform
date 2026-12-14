/**
 * Helpers for write statements that must affect a row.
 *
 * Drizzle's `.returning()` yields an array because a statement can touch many
 * rows. For inserts, updates and upserts keyed by id, an empty result means the
 * database contract was violated, not that the record is missing.
 */

/** Returns the first row, or throws when the write produced none. */
export function requireRow<T>(row: T | null | undefined, operation: string): T {
  if (row == null) throw new Error(`${operation} returned no row`);
  return row;
}

/**
 * Strips absent fields from an update patch.
 *
 * Zod's `.partial()` distinguishes "field omitted" (`undefined`) from "field
 * explicitly cleared" (`null`). Database updates must preserve that distinction,
 * so only `undefined` entries are removed before the patch reaches Drizzle.
 */
export function defined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

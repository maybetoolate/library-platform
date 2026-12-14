/**
 * Helpers for Drizzle aggregate results.
 *
 * PostgreSQL returns `count()` and `sum()` as strings, and an aggregate over an
 * empty set yields a null value. Repositories need the same null-safe numeric
 * conversion every time they read one of those columns.
 */
import { count, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

/** Reads a single numeric aggregate value (count, sum), defaulting to zero. */
export function numericValue(row: { value: string | number | null } | undefined): number {
  return Number(row?.value ?? 0);
}

/**
 * Counts the rows in `table` matching `where`, or every row when `where` is
 * absent.
 *
 * `count()` needs its own projection and result unwrapping on every caller;
 * this helper keeps those details here so repositories state only the filter.
 */
export async function countRows<TSchema extends Record<string, unknown>>(
  db: Pick<PostgresJsDatabase<TSchema>, 'select'>,
  table: PgTable,
  where?: SQL,
): Promise<number> {
  const rows = await db.select({ value: count() }).from(table).where(where);
  return numericValue(rows[0]);
}

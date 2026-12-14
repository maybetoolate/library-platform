/**
 * Helpers for Drizzle aggregate results.
 *
 * PostgreSQL returns `count()` and `sum()` as strings, and an aggregate over an
 * empty set yields a null value. Repositories need the same null-safe numeric
 * conversion every time they read one of those columns.
 */

/** Reads a single numeric aggregate value (count, sum), defaulting to zero. */
export function numericValue(row: { value: string | number | null } | undefined): number {
  return Number(row?.value ?? 0);
}

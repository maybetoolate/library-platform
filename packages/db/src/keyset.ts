/**
 * Keyset pagination helpers for Drizzle queries.
 *
 * Rows are ordered by `(created_at DESC, id DESC)` and the next page is fetched
 * with a lexicographic "strictly older than the cursor" predicate. This avoids
 * offset drift and keeps index usage predictable on large tables.
 */
import { and, desc, eq, lt, or, type AnyColumn, type SQL } from 'drizzle-orm';

export interface KeysetBoundary {
  createdAt: Date;
  id: string;
}

/** Returns `undefined` when there is no cursor (first page). */
export function keysetPredicate(
  createdAt: AnyColumn,
  id: AnyColumn,
  boundary: KeysetBoundary | null,
): SQL | undefined {
  if (!boundary) return undefined;
  return or(
    lt(createdAt, boundary.createdAt),
    and(eq(createdAt, boundary.createdAt), lt(id, boundary.id)),
  );
}

/** Standard newest-first ordering matching `keysetPredicate`. */
export function keysetOrder(createdAt: AnyColumn, id: AnyColumn): SQL[] {
  return [desc(createdAt), desc(id)];
}

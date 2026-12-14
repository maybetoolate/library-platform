/**
 * Keyset pagination helpers for Drizzle queries.
 *
 * Rows are ordered by `(created_at DESC, id DESC)` and the next page is fetched
 * with a lexicographic "strictly older than the cursor" predicate. This avoids
 * offset drift and keeps index usage predictable on large tables.
 */
import {
  and,
  count,
  desc,
  eq,
  lt,
  or,
  type AnyColumn,
  type InferSelectModel,
  type SQL,
} from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { numericValue } from './aggregates.js';

export interface KeysetBoundary {
  createdAt: Date;
  id: string;
}

/** The normalized page window a repository receives. */
export interface KeysetListQuery {
  first: number;
  boundary: KeysetBoundary | null;
}

/** Rows fetched for one page, plus the unpaginated total. */
export interface KeysetListResult<TRow> {
  rows: TRow[];
  totalCount: number;
}

/** Columns needed to order rows and seek past a cursor. */
interface KeysetTable {
  createdAt: AnyColumn;
  id: AnyColumn;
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

/**
 * Fetches one keyset page (plus the unpaginated total) from a table.
 *
 * `where` carries any domain filter; ordering and the cursor predicate are
 * applied here so every repository pages consistently.
 */
export async function listKeysetPage<
  TTable extends PgTable & KeysetTable,
  TSchema extends Record<string, unknown>,
>(
  db: PostgresJsDatabase<TSchema>,
  table: TTable,
  page: KeysetListQuery,
  where?: SQL,
): Promise<KeysetListResult<InferSelectModel<TTable>>> {
  const totalRow = await db
    .select({ value: count() })
    .from(table as PgTable)
    .where(where);
  const keyset = keysetPredicate(table.createdAt, table.id, page.boundary);

  const rows = await db
    .select()
    .from(table as PgTable)
    .where(and(where, keyset))
    .orderBy(...keysetOrder(table.createdAt, table.id))
    .limit(page.first + 1);

  return {
    rows: rows as InferSelectModel<TTable>[],
    totalCount: numericValue(totalRow[0]),
  };
}

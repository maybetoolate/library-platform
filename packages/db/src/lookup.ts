/**
 * Batch lookup helpers for Drizzle queries.
 *
 * DataLoader factories need a "fetch these ids" query. Returning early for an
 * empty batch avoids emitting `WHERE id IN ()`, which is invalid SQL.
 */
import { inArray, type AnyColumn, type InferSelectModel } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

/** Fetches every row whose `idColumn` is in `ids`, preserving no order. */
export async function listByIds<
  TTable extends PgTable,
  TColumn extends AnyColumn,
  TSchema extends Record<string, unknown>,
>(
  db: PostgresJsDatabase<TSchema>,
  table: TTable,
  idColumn: TColumn,
  ids: string[],
): Promise<InferSelectModel<TTable>[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(table as PgTable)
    .where(inArray(idColumn, ids));
  return rows as InferSelectModel<TTable>[];
}

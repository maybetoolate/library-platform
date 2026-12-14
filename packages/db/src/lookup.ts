/**
 * Batch lookup helpers for Drizzle queries.
 *
 * DataLoader factories need a "fetch these ids" query. Returning early for an
 * empty batch avoids emitting `WHERE id IN ()`, which is invalid SQL.
 */
import { eq, inArray, type AnyColumn, type InferSelectModel, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

/**
 * Fetches the first row matching `where`, or `null`.
 *
 * Use this for lookups defined by several columns; the single-column shorthand
 * lives in `findFirstBy`.
 */
export async function findFirstWhere<
  TTable extends PgTable,
  TSchema extends Record<string, unknown>,
>(
  db: Pick<PostgresJsDatabase<TSchema>, 'select'>,
  table: TTable,
  where: SQL | undefined,
): Promise<InferSelectModel<TTable> | null> {
  const rows = await db
    .select()
    .from(table as PgTable)
    .where(where)
    .limit(1);
  const [row] = rows as InferSelectModel<TTable>[];
  return row ?? null;
}

/**
 * Fetches the first row whose `column` equals `value`, or `null`.
 *
 * Uniqueness is enforced by the schema (primary key, unique index), so this is
 * the single-row lookup behind every `findById`-style repository method.
 */
export async function findFirstBy<
  TTable extends PgTable,
  TColumn extends AnyColumn,
  TSchema extends Record<string, unknown>,
>(
  db: PostgresJsDatabase<TSchema>,
  table: TTable,
  column: TColumn,
  value: string,
): Promise<InferSelectModel<TTable> | null> {
  return findFirstWhere(db, table, eq(column, value));
}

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

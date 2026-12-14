/**
 * Helpers for write statements that must affect a row.
 *
 * Drizzle's `.returning()` yields an array because a statement can touch many
 * rows. For inserts, updates and upserts keyed by id, an empty result means the
 * database contract was violated, not that the record is missing.
 */
import {
  eq,
  type AnyColumn,
  type InferInsertModel,
  type InferSelectModel,
  type SQL,
} from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

/** Returns the first row, or throws when the write produced none. */
export function requireRow<T>(row: T | null | undefined, operation: string): T {
  if (row == null) throw new Error(`${operation} returned no row`);
  return row;
}

/**
 * Updates every row matching `where` and returns the first updated row.
 *
 * Callers pass a predicate that identifies a single row — usually a primary
 * key or a conditional state transition. The `returning` unwrap lives here so
 * repository methods keep only the predicate and the column patch.
 */
export async function updateFirstWhere<
  TTable extends PgTable,
  TSchema extends Record<string, unknown>,
>(
  db: Pick<PostgresJsDatabase<TSchema>, 'update'>,
  table: TTable,
  where: SQL | undefined,
  values: Partial<InferInsertModel<TTable>>,
): Promise<InferSelectModel<TTable> | null> {
  const rows = await db
    .update(table as PgTable)
    .set(values as never)
    .where(where)
    .returning();
  const [row] = rows as InferSelectModel<TTable>[];
  return row ?? null;
}

/**
 * Updates one row by primary key and returns it, or `null` when the id does
 * not exist.
 *
 * Repositories keep the column patch; the `where`/`returning` plumbing and the
 * single-row unwrap live here.
 */
export async function updateById<
  TTable extends PgTable & { id: AnyColumn },
  TSchema extends Record<string, unknown>,
>(
  db: Pick<PostgresJsDatabase<TSchema>, 'update'>,
  table: TTable,
  id: string,
  values: Partial<InferInsertModel<TTable>>,
): Promise<InferSelectModel<TTable> | null> {
  return updateFirstWhere(db, table, eq(table.id, id), values);
}

/**
 * Deletes one row by primary key.
 *
 * Returns `false` when the id did not exist. The `returning()` projection
 * checks the rows actually removed, so callers can report a missing resource
 * without a separate existence query.
 */
export async function deleteById<
  TTable extends PgTable & { id: AnyColumn },
  TSchema extends Record<string, unknown>,
>(db: Pick<PostgresJsDatabase<TSchema>, 'delete'>, table: TTable, id: string): Promise<boolean> {
  const rows = await db
    .delete(table as PgTable)
    .where(eq(table.id, id))
    .returning();
  return rows.length > 0;
}

/**
 * Inserts one row and returns it.
 *
 * An empty `returning()` here is a broken database contract, so the shared
 * `requireRow()` guard applies instead of returning null.
 */
export async function insertReturning<
  TTable extends PgTable,
  TSchema extends Record<string, unknown>,
>(
  db: Pick<PostgresJsDatabase<TSchema>, 'insert'>,
  table: TTable,
  values: InferInsertModel<TTable>,
  operation: string,
): Promise<InferSelectModel<TTable>> {
  const rows = await db
    .insert(table)
    .values(values as never)
    .returning();
  return requireRow((rows as InferSelectModel<TTable>[])[0], operation);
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

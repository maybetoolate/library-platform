/**
 * Keyset page helpers for catalog repositories.
 *
 * Repositories describe the table and filter; counting, cursor predicates,
 * ordering and the `limit + 1` window live here.
 */
import { and, count, ilike, type InferSelectModel, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { PageQuery, PageResult } from '@lib/core';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../db/client.js';

/** Columns needed to order rows and seek past a cursor. */
interface KeysetTable {
  createdAt: AnyPgColumn;
  id: AnyPgColumn;
}

/** A table whose `name` column supports a simple case-insensitive search. */
interface SearchableTable extends KeysetTable {
  name: AnyPgColumn;
}

/** Fetches one keyset page with an optional filter. */
export async function listPage<TTable extends PgTable & KeysetTable>(
  db: Db,
  table: TTable,
  page: PageQuery,
  where: SQL | undefined,
): Promise<PageResult<InferSelectModel<TTable>>> {
  const totalRow = await db
    .select({ value: count() })
    .from(table as PgTable)
    .where(where);
  const keyset = keysetPredicate(table.createdAt, table.id, page.boundary);

  const rows = await db
    .select()
    .from(table as PgTable)
    .where(keyset ? and(where, keyset) : where)
    .orderBy(...keysetOrder(table.createdAt, table.id))
    .limit(page.first + 1);

  return {
    rows: rows as InferSelectModel<TTable>[],
    totalCount: Number(totalRow[0]?.value ?? 0),
  };
}

/** Fetches one keyset page filtered by a case-insensitive name search. */
export function listByName<TTable extends PgTable & SearchableTable>(
  db: Db,
  table: TTable,
  page: PageQuery & { search?: string | null },
): Promise<PageResult<InferSelectModel<TTable>>> {
  const search = page.search?.trim();
  const where = search ? ilike(table.name, `%${search}%`) : undefined;
  return listPage(db, table, page, where);
}

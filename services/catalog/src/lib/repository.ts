/**
 * Repository helpers for the catalog.
 *
 * Repositories describe the table and filter; keyset pagination is provided by
 * `@lib/db`.
 */
import { ilike, type InferSelectModel } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { PageQuery, PageResult } from '@lib/core';
import { listKeysetPage } from '@lib/db';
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

/** Fetches one keyset page filtered by a case-insensitive name search. */
export function listByName<TTable extends PgTable & SearchableTable>(
  db: Db,
  table: TTable,
  page: PageQuery & { search?: string | null },
): Promise<PageResult<InferSelectModel<TTable>>> {
  const search = page.search?.trim();
  const where = search ? ilike(table.name, `%${search}%`) : undefined;
  return listKeysetPage(db, table, page, where);
}

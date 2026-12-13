/**
 * Author persistence.
 */
import { and, count, eq, ilike, inArray, type SQL } from 'drizzle-orm';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../../db/client.js';
import { authors, type AuthorRow, type NewAuthorRow } from '../../db/schema.js';

export interface ListAuthorsParams {
  first: number;
  boundary: { createdAt: Date; id: string } | null;
  search?: string | null;
}

export class AuthorRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<AuthorRow | null> {
    const [row] = await this.db.select().from(authors).where(eq(authors.id, id)).limit(1);
    return row ?? null;
  }

  async findByIds(ids: string[]): Promise<AuthorRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(authors).where(inArray(authors.id, ids));
  }

  async list(params: ListAuthorsParams): Promise<{ rows: AuthorRow[]; totalCount: number }> {
    const filters: SQL[] = [];
    if (params.search?.trim()) {
      filters.push(ilike(authors.name, `%${params.search.trim()}%`));
    }
    const where = filters.length > 0 ? and(...filters) : undefined;

    const totalRow = await this.db.select({ value: count() }).from(authors).where(where);
    const keyset = keysetPredicate(authors.createdAt, authors.id, params.boundary);
    const rows = await this.db
      .select()
      .from(authors)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(authors.createdAt, authors.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalRow[0]?.value ?? 0) };
  }

  async create(values: Partial<NewAuthorRow> & { name: string }): Promise<AuthorRow> {
    const [row] = await this.db.insert(authors).values(values).returning();
    if (!row) throw new Error('Author insert returned no row');
    return row;
  }

  async update(id: string, values: Partial<NewAuthorRow>): Promise<AuthorRow | null> {
    const [row] = await this.db.update(authors).set(values).where(eq(authors.id, id)).returning();
    return row ?? null;
  }
}

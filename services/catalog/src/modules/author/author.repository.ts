/**
 * Author persistence.
 */
import { eq } from 'drizzle-orm';
import type { PageQuery, PageResult } from '@lib/core';
import type { Db } from '../../db/client.js';
import { listByName } from '../../lib/list-page.js';
import { authors, type AuthorRow, type NewAuthorRow } from '../../db/schema.js';

export class AuthorRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<AuthorRow | null> {
    const [row] = await this.db.select().from(authors).where(eq(authors.id, id)).limit(1);
    return row ?? null;
  }

  async list(params: PageQuery & { search?: string | null }): Promise<PageResult<AuthorRow>> {
    return listByName(this.db, authors, params);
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

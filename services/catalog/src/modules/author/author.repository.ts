/**
 * Author persistence.
 */
import type { PageQuery, PageResult } from '@lib/core';
import { findFirstBy, requireRow, updateById } from '@lib/db';
import type { Db } from '../../db/client.js';
import { listByName } from '../../lib/repository.js';
import { authors, type AuthorRow, type NewAuthorRow } from '../../db/schema.js';

export class AuthorRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<AuthorRow | null> {
    return findFirstBy(this.db, authors, authors.id, id);
  }

  async list(params: PageQuery & { search?: string | null }): Promise<PageResult<AuthorRow>> {
    return listByName(this.db, authors, params);
  }

  async create(values: NewAuthorRow): Promise<AuthorRow> {
    const [row] = await this.db.insert(authors).values(values).returning();
    return requireRow(row, 'Author insert');
  }

  async update(id: string, values: Partial<NewAuthorRow>): Promise<AuthorRow | null> {
    return updateById(this.db, authors, id, values);
  }
}

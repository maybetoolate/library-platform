/**
 * Publisher persistence.
 */
import { eq, inArray } from 'drizzle-orm';
import { firstOrNull, type PageQuery, type PageResult } from '@lib/core';
import type { Db } from '../../db/client.js';
import { listByName } from '../../lib/repository.js';
import { publishers, type NewPublisherRow, type PublisherRow } from '../../db/schema.js';

export class PublisherRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<PublisherRow | null> {
    return firstOrNull(this.db.select().from(publishers).where(eq(publishers.id, id)).limit(1));
  }

  async findByIds(ids: string[]): Promise<PublisherRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(publishers).where(inArray(publishers.id, ids));
  }

  async list(params: PageQuery & { search?: string | null }): Promise<PageResult<PublisherRow>> {
    return listByName(this.db, publishers, params);
  }

  async create(values: NewPublisherRow): Promise<PublisherRow> {
    const [row] = await this.db.insert(publishers).values(values).returning();
    if (!row) throw new Error('Publisher insert returned no row');
    return row;
  }

  async update(id: string, values: Partial<NewPublisherRow>): Promise<PublisherRow | null> {
    return firstOrNull(
      this.db.update(publishers).set(values).where(eq(publishers.id, id)).returning(),
    );
  }
}

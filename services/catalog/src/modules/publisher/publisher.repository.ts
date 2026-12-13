/**
 * Publisher persistence.
 */
import { eq } from 'drizzle-orm';
import type { PageQuery, PageResult } from '@lib/core';
import type { Db } from '../../db/client.js';
import { listByName } from '../../lib/list-page.js';
import { publishers, type NewPublisherRow, type PublisherRow } from '../../db/schema.js';

export class PublisherRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<PublisherRow | null> {
    const [row] = await this.db.select().from(publishers).where(eq(publishers.id, id)).limit(1);
    return row ?? null;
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
    const [row] = await this.db
      .update(publishers)
      .set(values)
      .where(eq(publishers.id, id))
      .returning();
    return row ?? null;
  }
}

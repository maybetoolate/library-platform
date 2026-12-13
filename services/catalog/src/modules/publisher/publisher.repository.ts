/**
 * Publisher persistence.
 */
import { and, count, eq, ilike, type SQL } from 'drizzle-orm';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../../db/client.js';
import { publishers, type NewPublisherRow, type PublisherRow } from '../../db/schema.js';

export class PublisherRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<PublisherRow | null> {
    const [row] = await this.db.select().from(publishers).where(eq(publishers.id, id)).limit(1);
    return row ?? null;
  }

  async list(params: {
    first: number;
    boundary: { createdAt: Date; id: string } | null;
    search?: string | null;
  }): Promise<{ rows: PublisherRow[]; totalCount: number }> {
    const filters: SQL[] = [];
    if (params.search?.trim()) {
      filters.push(ilike(publishers.name, `%${params.search.trim()}%`));
    }
    const where = filters.length > 0 ? and(...filters) : undefined;

    const totalRow = await this.db.select({ value: count() }).from(publishers).where(where);
    const keyset = keysetPredicate(publishers.createdAt, publishers.id, params.boundary);
    const rows = await this.db
      .select()
      .from(publishers)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(publishers.createdAt, publishers.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalRow[0]?.value ?? 0) };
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

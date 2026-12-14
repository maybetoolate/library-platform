/**
 * Publisher persistence.
 */
import type { PageQuery, PageResult } from '@lib/core';
import { findFirstBy, insertReturning, listByIds, updateById } from '@lib/db';
import type { Db } from '../../db/client.js';
import { listByName } from '../../lib/repository.js';
import { publishers, type NewPublisherRow, type PublisherRow } from '../../db/schema.js';

export class PublisherRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<PublisherRow | null> {
    return findFirstBy(this.db, publishers, publishers.id, id);
  }

  async findByIds(ids: string[]): Promise<PublisherRow[]> {
    return listByIds(this.db, publishers, publishers.id, ids);
  }

  async list(params: PageQuery & { search?: string | null }): Promise<PageResult<PublisherRow>> {
    return listByName(this.db, publishers, params);
  }

  async create(values: NewPublisherRow): Promise<PublisherRow> {
    return insertReturning(this.db, publishers, values, 'Publisher insert');
  }

  async update(id: string, values: Partial<NewPublisherRow>): Promise<PublisherRow | null> {
    return updateById(this.db, publishers, id, values);
  }
}

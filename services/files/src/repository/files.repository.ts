/**
 * File metadata persistence.
 */
import { and, count, eq, inArray, lt, sql, type SQL } from 'drizzle-orm';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../db/client.js';
import {
  fileAssets,
  type FileAssetRow,
  type FilePurpose,
  type FileStatus,
  type NewFileAssetRow,
} from '../db/schema.js';

export interface ListFilesFilter {
  ownerAccountId?: string | null;
  purpose?: FilePurpose | null;
  status?: FileStatus | null;
}

export interface ListFilesParams {
  first: number;
  boundary: { createdAt: Date; id: string } | null;
  filter: ListFilesFilter;
}

export class FilesRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<FileAssetRow | null> {
    const [row] = await this.db.select().from(fileAssets).where(eq(fileAssets.id, id)).limit(1);
    return row ?? null;
  }

  async findByIds(ids: string[]): Promise<FileAssetRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(fileAssets).where(inArray(fileAssets.id, ids));
  }

  async list(params: ListFilesParams): Promise<{ rows: FileAssetRow[]; totalCount: number }> {
    const filters: SQL[] = [];

    if (params.filter.ownerAccountId) {
      filters.push(eq(fileAssets.ownerAccountId, params.filter.ownerAccountId));
    }
    if (params.filter.purpose) filters.push(eq(fileAssets.purpose, params.filter.purpose));
    if (params.filter.status) filters.push(eq(fileAssets.status, params.filter.status));

    const where = filters.length > 0 ? and(...filters) : undefined;
    const totalResult = await this.db.select({ value: count() }).from(fileAssets).where(where);
    const keyset = keysetPredicate(fileAssets.createdAt, fileAssets.id, params.boundary);

    const rows = await this.db
      .select()
      .from(fileAssets)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(fileAssets.createdAt, fileAssets.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalResult[0]?.value ?? 0) };
  }

  async create(values: NewFileAssetRow): Promise<FileAssetRow> {
    const [row] = await this.db.insert(fileAssets).values(values).returning();
    if (!row) throw new Error('File insert returned no row');
    return row;
  }

  async update(id: string, values: Partial<NewFileAssetRow>): Promise<FileAssetRow | null> {
    const [row] = await this.db
      .update(fileAssets)
      .set(values)
      .where(eq(fileAssets.id, id))
      .returning();
    return row ?? null;
  }

  /** Pending tickets whose upload window elapsed; used by the GC worker. */
  async findExpiredPending(now: Date, limit: number): Promise<FileAssetRow[]> {
    return this.db
      .select()
      .from(fileAssets)
      .where(and(eq(fileAssets.status, 'pending'), lt(fileAssets.expiresAt, now)))
      .limit(limit);
  }

  async ping(): Promise<void> {
    await this.db.execute(sql`select 1`);
  }
}

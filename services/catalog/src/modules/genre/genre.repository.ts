/**
 * Genre persistence.
 */
import { eq } from 'drizzle-orm';
import { firstOrNull } from '@lib/core';
import { findFirstBy, requireRow } from '@lib/db';
import type { Db } from '../../db/client.js';
import { genres, type GenreRow, type NewGenreRow } from '../../db/schema.js';

export class GenreRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<GenreRow | null> {
    return findFirstBy(this.db, genres, genres.id, id);
  }

  async findBySlug(slug: string): Promise<GenreRow | null> {
    return findFirstBy(this.db, genres, genres.slug, slug);
  }

  async listAll(): Promise<GenreRow[]> {
    return this.db.select().from(genres).orderBy(genres.name);
  }

  async create(values: NewGenreRow): Promise<GenreRow> {
    const [row] = await this.db.insert(genres).values(values).returning();
    return requireRow(row, 'Genre insert');
  }

  async update(id: string, values: Partial<NewGenreRow>): Promise<GenreRow | null> {
    return firstOrNull(this.db.update(genres).set(values).where(eq(genres.id, id)).returning());
  }
}

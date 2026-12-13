/**
 * Genre persistence.
 */
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { genres, type GenreRow, type NewGenreRow } from '../../db/schema.js';

export class GenreRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<GenreRow | null> {
    const [row] = await this.db.select().from(genres).where(eq(genres.id, id)).limit(1);
    return row ?? null;
  }

  async findBySlug(slug: string): Promise<GenreRow | null> {
    const [row] = await this.db.select().from(genres).where(eq(genres.slug, slug)).limit(1);
    return row ?? null;
  }

  async listAll(): Promise<GenreRow[]> {
    return this.db.select().from(genres).orderBy(genres.name);
  }

  async create(values: NewGenreRow): Promise<GenreRow> {
    const [row] = await this.db.insert(genres).values(values).returning();
    if (!row) throw new Error('Genre insert returned no row');
    return row;
  }

  async update(id: string, values: Partial<NewGenreRow>): Promise<GenreRow | null> {
    const [row] = await this.db.update(genres).set(values).where(eq(genres.id, id)).returning();
    return row ?? null;
  }
}

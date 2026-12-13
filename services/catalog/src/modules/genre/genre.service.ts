/**
 * Genre use-cases.
 */
import { Errors, parseInput } from '@lib/core';
import { z } from 'zod';
import { mapDatabaseError } from '../../lib/db-errors.js';
import { slugify } from '../../lib/slug.js';
import type { GenreRow, NewGenreRow } from '../../db/schema.js';
import type { GenreRepository } from './genre.repository.js';

const createGenreSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(80).optional(),
  description: z.string().max(5_000).nullish(),
});

const updateGenreSchema = createGenreSchema.partial();

export type CreateGenreInput = z.infer<typeof createGenreSchema>;
export type UpdateGenreInput = z.infer<typeof updateGenreSchema>;

export class GenreService {
  constructor(private readonly repository: GenreRepository) {}

  async findById(id: string): Promise<GenreRow | null> {
    return this.repository.findById(id);
  }

  async findBySlug(slug: string): Promise<GenreRow | null> {
    return this.repository.findBySlug(slugify(slug));
  }

  async list(): Promise<GenreRow[]> {
    return this.repository.listAll();
  }

  async create(input: CreateGenreInput): Promise<GenreRow> {
    const data = parseInput(createGenreSchema, input);
    try {
      return await this.repository.create({
        name: data.name,
        slug: data.slug ? slugify(data.slug) : slugify(data.name),
        description: data.description ?? null,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async update(id: string, input: UpdateGenreInput): Promise<GenreRow> {
    const data = parseInput(updateGenreSchema, input);
    const values: Partial<NewGenreRow> = {};

    if (data.name !== undefined) values.name = data.name;
    if (data.slug !== undefined && data.slug !== null) values.slug = slugify(data.slug);
    if (data.description !== undefined) values.description = data.description ?? null;

    try {
      const genre = await this.repository.update(id, values);
      if (!genre) throw Errors.notFound('Genre', id);
      return genre;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}

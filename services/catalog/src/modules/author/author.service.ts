/**
 * Author use-cases.
 */
import { buildConnection, Errors, keysetBoundary, normalizeFirst, parseInput } from '@lib/core';
import { z } from 'zod';
import { mapDatabaseError } from '../../lib/db-errors.js';
import type { AuthorRow, NewAuthorRow } from '../../db/schema.js';
import type { AuthorRepository } from './author.repository.js';

const MAX_YEAR = new Date().getFullYear() + 1;

const createAuthorSchema = z.object({
  name: z.string().trim().min(1).max(300),
  bio: z.string().max(20_000).nullish(),
  birthYear: z.number().int().min(0).max(MAX_YEAR).nullish(),
  nationality: z.string().trim().length(2).toUpperCase().nullish(),
});

const updateAuthorSchema = createAuthorSchema.partial();

export type CreateAuthorInput = z.infer<typeof createAuthorSchema>;
export type UpdateAuthorInput = z.infer<typeof updateAuthorSchema>;

export class AuthorService {
  constructor(private readonly repository: AuthorRepository) {}

  async findById(id: string): Promise<AuthorRow | null> {
    return this.repository.findById(id);
  }

  async list(args: { first?: number | null; after?: string | null; search?: string | null }) {
    const first = normalizeFirst(args.first);
    const { rows, totalCount } = await this.repository.list({
      first,
      boundary: keysetBoundary(args.after),
      search: args.search,
    });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async create(input: CreateAuthorInput): Promise<AuthorRow> {
    const data = parseInput(createAuthorSchema, input);
    try {
      return await this.repository.create({
        name: data.name,
        bio: data.bio ?? null,
        birthYear: data.birthYear ?? null,
        nationality: data.nationality ?? null,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async update(id: string, input: UpdateAuthorInput): Promise<AuthorRow> {
    const data = parseInput(updateAuthorSchema, input);
    const values: Partial<NewAuthorRow> = {};

    if (data.name !== undefined) values.name = data.name;
    if (data.bio !== undefined) values.bio = data.bio ?? null;
    if (data.birthYear !== undefined) values.birthYear = data.birthYear ?? null;
    if (data.nationality !== undefined) values.nationality = data.nationality ?? null;

    const author = await this.repository.update(id, values);
    if (!author) throw Errors.notFound('Author', id);
    return author;
  }
}

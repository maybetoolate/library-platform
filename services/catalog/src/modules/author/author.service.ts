/**
 * Author use-cases.
 */
import { Errors, paginate, parseInput, type PageArgs } from '@lib/core';
import { z } from 'zod';
import { withDatabaseErrors } from '../../lib/db-errors.js';
import { MAX_YEAR, countryCode } from '../../lib/schemas.js';
import type { AuthorRow, NewAuthorRow } from '../../db/schema.js';
import type { AuthorRepository } from './author.repository.js';

const createAuthorSchema = z.object({
  name: z.string().trim().min(1).max(300),
  bio: z.string().max(20_000).nullish(),
  birthYear: z.number().int().min(0).max(MAX_YEAR).nullish(),
  nationality: countryCode.nullish(),
});

const updateAuthorSchema = createAuthorSchema.partial();

export type CreateAuthorInput = z.input<typeof createAuthorSchema>;
export type UpdateAuthorInput = z.input<typeof updateAuthorSchema>;
export type ListAuthorsArgs = PageArgs & { search?: string | null };

export class AuthorService {
  constructor(private readonly repository: AuthorRepository) {}

  async findById(id: string): Promise<AuthorRow | null> {
    return this.repository.findById(id);
  }

  async list(args: ListAuthorsArgs) {
    return paginate(args, (page) => this.repository.list({ ...page, search: args.search }));
  }

  async create(input: CreateAuthorInput): Promise<AuthorRow> {
    const data = parseInput(createAuthorSchema, input);
    return withDatabaseErrors(() =>
      this.repository.create({
        name: data.name,
        bio: data.bio ?? null,
        birthYear: data.birthYear ?? null,
        nationality: data.nationality ?? null,
      }),
    );
  }

  async update(id: string, input: UpdateAuthorInput): Promise<AuthorRow> {
    const data = parseInput(updateAuthorSchema, input);
    const values: Partial<NewAuthorRow> = {};

    if (data.name !== undefined) values.name = data.name;
    if (data.bio !== undefined) values.bio = data.bio ?? null;
    if (data.birthYear !== undefined) values.birthYear = data.birthYear ?? null;
    if (data.nationality !== undefined) values.nationality = data.nationality ?? null;

    const author = await withDatabaseErrors(() => this.repository.update(id, values));
    if (!author) throw Errors.notFound('Author', id);
    return author;
  }
}

/**
 * Publisher use-cases.
 */
import { buildConnection, Errors, keysetBoundary, normalizeFirst, parseInput } from '@lib/core';
import { z } from 'zod';
import { mapDatabaseError } from '../../lib/db-errors.js';
import type { NewPublisherRow, PublisherRow } from '../../db/schema.js';
import type { PublisherRepository } from './publisher.repository.js';

const createPublisherSchema = z.object({
  name: z.string().trim().min(1).max(300),
  website: z.string().trim().url().max(2_000).nullish(),
  country: z.string().trim().length(2).toUpperCase().nullish(),
});

const updatePublisherSchema = createPublisherSchema.partial();

export type CreatePublisherInput = z.infer<typeof createPublisherSchema>;
export type UpdatePublisherInput = z.infer<typeof updatePublisherSchema>;

export class PublisherService {
  constructor(private readonly repository: PublisherRepository) {}

  async findById(id: string): Promise<PublisherRow | null> {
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

  async create(input: CreatePublisherInput): Promise<PublisherRow> {
    const data = parseInput(createPublisherSchema, input);
    try {
      return await this.repository.create({
        name: data.name,
        website: data.website ?? null,
        country: data.country ?? null,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async update(id: string, input: UpdatePublisherInput): Promise<PublisherRow> {
    const data = parseInput(updatePublisherSchema, input);
    const values: Partial<NewPublisherRow> = {};

    if (data.name !== undefined) values.name = data.name;
    if (data.website !== undefined) values.website = data.website ?? null;
    if (data.country !== undefined) values.country = data.country ?? null;

    try {
      const publisher = await this.repository.update(id, values);
      if (!publisher) throw Errors.notFound('Publisher', id);
      return publisher;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}

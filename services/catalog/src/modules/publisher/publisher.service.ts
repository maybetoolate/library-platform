/**
 * Publisher use-cases.
 */
import { Errors, paginate, parseInput, type PageArgs } from '@lib/core';
import { z } from 'zod';
import { withDatabaseErrors } from '../../lib/db-errors.js';
import { countryCode } from '../../lib/schemas.js';
import type { NewPublisherRow, PublisherRow } from '../../db/schema.js';
import type { PublisherRepository } from './publisher.repository.js';

const createPublisherSchema = z.object({
  name: z.string().trim().min(1).max(300),
  website: z.string().trim().url().max(2_000).nullish(),
  country: countryCode.nullish(),
});

const updatePublisherSchema = createPublisherSchema.partial();

export type CreatePublisherInput = z.input<typeof createPublisherSchema>;
export type UpdatePublisherInput = z.input<typeof updatePublisherSchema>;
export type ListPublishersArgs = PageArgs & { search?: string | null };

export class PublisherService {
  constructor(private readonly repository: PublisherRepository) {}

  async findById(id: string): Promise<PublisherRow | null> {
    return this.repository.findById(id);
  }

  async list(args: ListPublishersArgs) {
    return paginate(args, (page) => this.repository.list({ ...page, search: args.search }));
  }

  async create(input: CreatePublisherInput): Promise<PublisherRow> {
    const data = parseInput(createPublisherSchema, input);
    return withDatabaseErrors(() =>
      this.repository.create({
        name: data.name,
        website: data.website ?? null,
        country: data.country ?? null,
      }),
    );
  }

  async update(id: string, input: UpdatePublisherInput): Promise<PublisherRow> {
    const data = parseInput(updatePublisherSchema, input);
    const values: Partial<NewPublisherRow> = {};

    if (data.name !== undefined) values.name = data.name;
    if (data.website !== undefined) values.website = data.website ?? null;
    if (data.country !== undefined) values.country = data.country ?? null;

    const publisher = await withDatabaseErrors(() => this.repository.update(id, values));
    if (!publisher) throw Errors.notFound('Publisher', id);
    return publisher;
  }
}

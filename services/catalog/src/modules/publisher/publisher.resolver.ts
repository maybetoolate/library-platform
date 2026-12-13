/**
 * Publisher resolvers.
 */
import { requireRole } from '@lib/core';
import type { CatalogContext } from '../../context.js';
import type { PublisherRow } from '../../db/schema.js';
import type { CreatePublisherInput, UpdatePublisherInput } from './publisher.service.js';

export const publisherResolvers = {
  Query: {
    publisher: (_parent: unknown, args: { id: string }, context: CatalogContext) =>
      context.services.publisher.findById(args.id),

    publishers: (
      _parent: unknown,
      args: { first?: number | null; after?: string | null; search?: string | null },
      context: CatalogContext,
    ) => context.services.publisher.list(args),
  },

  Mutation: {
    createPublisher: (
      _parent: unknown,
      args: { input: CreatePublisherInput },
      context: CatalogContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.publisher.create(args.input);
    },

    updatePublisher: (
      _parent: unknown,
      args: { id: string; input: UpdatePublisherInput },
      context: CatalogContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.publisher.update(args.id, args.input);
    },
  },

  Publisher: {
    books: (publisher: PublisherRow, args: { first?: number }, context: CatalogContext) =>
      context.services.book.listByPublisher(publisher.id, args.first),

    __resolveReference: (reference: { id: string }, context: CatalogContext) =>
      context.services.publisher.findById(reference.id),
  },
};

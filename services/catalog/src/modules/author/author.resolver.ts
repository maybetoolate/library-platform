/**
 * Author resolvers.
 */
import { requireRole } from '@lib/core';
import type { CatalogContext } from '../../context.js';
import type { AuthorRow } from '../../db/schema.js';
import type { CreateAuthorInput, UpdateAuthorInput } from './author.service.js';

export const authorResolvers = {
  Query: {
    author: (_parent: unknown, args: { id: string }, context: CatalogContext) =>
      context.services.author.findById(args.id),

    authors: (
      _parent: unknown,
      args: { first?: number | null; after?: string | null; search?: string | null },
      context: CatalogContext,
    ) => context.services.author.list(args),
  },

  Mutation: {
    createAuthor: (
      _parent: unknown,
      args: { input: CreateAuthorInput },
      context: CatalogContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.author.create(args.input);
    },

    updateAuthor: (
      _parent: unknown,
      args: { id: string; input: UpdateAuthorInput },
      context: CatalogContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.author.update(args.id, args.input);
    },
  },

  Author: {
    books: (author: AuthorRow, args: { first?: number }, context: CatalogContext) =>
      context.services.book.listByAuthor(author.id, args.first),

    __resolveReference: (reference: { id: string }, context: CatalogContext) =>
      context.services.author.findById(reference.id),
  },
};

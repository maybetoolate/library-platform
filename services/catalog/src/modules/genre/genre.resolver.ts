/**
 * Genre resolvers.
 */
import { requireRole } from '@lib/core';
import type { CatalogContext } from '../../context.js';
import type { GenreRow } from '../../db/schema.js';
import type { CreateGenreInput, UpdateGenreInput } from './genre.service.js';

export const genreResolvers = {
  Query: {
    genre: (_parent: unknown, args: { id: string }, context: CatalogContext) =>
      context.services.genre.findById(args.id),

    genreBySlug: (_parent: unknown, args: { slug: string }, context: CatalogContext) =>
      context.services.genre.findBySlug(args.slug),

    genres: (_parent: unknown, _args: unknown, context: CatalogContext) =>
      context.services.genre.list(),
  },

  Mutation: {
    createGenre: (_parent: unknown, args: { input: CreateGenreInput }, context: CatalogContext) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.genre.create(args.input);
    },

    updateGenre: (
      _parent: unknown,
      args: { id: string; input: UpdateGenreInput },
      context: CatalogContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.genre.update(args.id, args.input);
    },
  },

  Genre: {
    books: (genre: GenreRow, args: { first?: number }, context: CatalogContext) =>
      context.services.book.listByGenre(genre.id, args.first),

    __resolveReference: (reference: { id: string }, context: CatalogContext) =>
      context.services.genre.findById(reference.id),
  },
};

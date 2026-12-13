/**
 * Genre resolvers.
 */
import { requireRole } from '@lib/core';
import type { GqlResolvers } from '../../generated/graphql.js';

export const genreResolvers = {
  Query: {
    genre: (_parent, args, context) => context.services.genre.findById(args.id),

    genreBySlug: (_parent, args, context) => context.services.genre.findBySlug(args.slug),

    genres: (_parent, _args, context) => context.services.genre.list(),
  },

  Mutation: {
    createGenre: (_parent, args, context) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.genre.create(args.input);
    },

    updateGenre: (_parent, args, context) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.genre.update(args.id, args.input);
    },
  },

  Genre: {
    books: (genre, args, context) => context.services.book.listByGenre(genre.id, args.first),

    __resolveReference: (reference, context) => context.services.genre.findById(reference.id),
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Genre'>;

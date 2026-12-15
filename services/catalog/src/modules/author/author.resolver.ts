/**
 * Author resolvers.
 */
import { pageArgs, requireStaff } from '@lib/core';
import type { GqlResolvers } from '../../generated/graphql.js';

export const authorResolvers = {
  Query: {
    author: (_parent, args, context) => context.services.author.findById(args.id),

    authors: (_parent, args, context) =>
      context.services.author.list({ ...pageArgs(args), search: args.search }),
  },

  Mutation: {
    createAuthor: (_parent, args, context) => {
      requireStaff(context);
      return context.services.author.create(args.input);
    },

    updateAuthor: (_parent, args, context) => {
      requireStaff(context);
      return context.services.author.update(args.id, args.input);
    },
  },

  Author: {
    books: (author, args, context) => context.services.book.listByAuthor(author.id, args.first),

    __resolveReference: (reference, context) => context.services.author.findById(reference.id),
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Author'>;

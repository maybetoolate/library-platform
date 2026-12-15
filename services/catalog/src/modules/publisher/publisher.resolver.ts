/**
 * Publisher resolvers.
 */
import { pageArgs, requireStaff } from '@lib/core';
import type { GqlResolvers } from '../../generated/graphql.js';

export const publisherResolvers = {
  Query: {
    publisher: (_parent, args, context) => context.services.publisher.findById(args.id),

    publishers: (_parent, args, context) =>
      context.services.publisher.list({ ...pageArgs(args), search: args.search }),
  },

  Mutation: {
    createPublisher: (_parent, args, context) => {
      requireStaff(context);
      return context.services.publisher.create(args.input);
    },

    updatePublisher: (_parent, args, context) => {
      requireStaff(context);
      return context.services.publisher.update(args.id, args.input);
    },
  },

  Publisher: {
    books: (publisher, args, context) =>
      context.services.book.listByPublisher(publisher.id, args.first),

    __resolveReference: (reference, context) => context.services.publisher.findById(reference.id),
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Publisher'>;

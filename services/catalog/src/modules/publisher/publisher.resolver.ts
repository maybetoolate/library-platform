/**
 * Publisher resolvers.
 */
import { requireRole } from '@lib/core';
import type { GqlResolvers } from '../../generated/graphql.js';

export const publisherResolvers = {
  Query: {
    publisher: (_parent, args, context) => context.services.publisher.findById(args.id),

    publishers: (_parent, args, context) => context.services.publisher.list(args),
  },

  Mutation: {
    createPublisher: (_parent, args, context) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.publisher.create(args.input);
    },

    updatePublisher: (_parent, args, context) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.publisher.update(args.id, args.input);
    },
  },

  Publisher: {
    books: (publisher, args, context) =>
      context.services.book.listByPublisher(publisher.id, args.first),

    __resolveReference: (reference, context) => context.services.publisher.findById(reference.id),
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Publisher'>;

/**
 * Book resolvers.
 */
import { pageArgs, requireStaff } from '@lib/core';
import type { GqlBookAuthorInput, GqlResolvers } from '../../generated/graphql.js';
import type { BookAuthorLink } from './book.repository.js';
import { fromGraphqlRole, toGraphqlRole } from './book.roles.js';
import type { CreateBookInput } from './book.service.js';
import type { FileAssetReference } from './book.types.js';

function toAuthorInputs(authors: GqlBookAuthorInput[] | undefined): CreateBookInput['authors'] {
  return authors == null
    ? authors
    : authors.map(({ authorId, role }) => ({
        authorId,
        role: role == null ? role : fromGraphqlRole(role),
      }));
}

export const bookResolvers = {
  Query: {
    book: (_parent, args, context) => context.loaders.bookById.load(args.id),

    bookByIsbn: (_parent, args, context) => context.services.book.findByIsbn(args.isbn13),

    books: (_parent, args, context) =>
      context.services.book.list({ ...pageArgs(args), filter: args.filter }),
  },

  Mutation: {
    createBook: (_parent, args, context) => {
      requireStaff(context);
      return context.services.book.create({
        ...args.input,
        authors: toAuthorInputs(args.input.authors),
      });
    },

    updateBook: (_parent, args, context) => {
      requireStaff(context);
      return context.services.book.update(args.id, {
        ...args.input,
        authors: toAuthorInputs(args.input.authors),
      });
    },

    deleteBook: (_parent, args, context) => {
      requireStaff(context);
      return context.services.book.delete(args.id);
    },

    setBookCover: (_parent, args, context) => {
      requireStaff(context);
      return context.services.book.setCover(args.bookId, args.fileId ?? null);
    },
  },

  Book: {
    authors: (book, _args, context) => context.loaders.bookAuthors.load(book.id),

    genres: (book, _args, context) => context.loaders.bookGenres.load(book.id),

    publisher: (book, _args, context) =>
      book.publisherId ? context.loaders.publisherById.load(book.publisherId) : null,

    /**
     * Returns an entity stub: the files subgraph resolves `FileAsset` fields
     * from the id. No synchronous call to the files service is needed.
     */
    cover: (book): FileAssetReference | null =>
      book.coverFileId ? { __typename: 'FileAsset', id: book.coverFileId } : null,

    __resolveReference: (reference, context) => context.loaders.bookById.load(reference.id),
  },

  BookAuthor: {
    role: (link: BookAuthorLink) => toGraphqlRole(link.role),
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Book' | 'BookAuthor'>;

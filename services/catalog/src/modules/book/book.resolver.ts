/**
 * Book resolvers.
 */
import { requireRole } from '@lib/core';
import type { CatalogContext } from '../../context.js';
import type { BookRow } from '../../db/schema.js';
import type { BookAuthorLink } from './book.repository.js';
import type { CreateBookInput, ListBooksArgs, UpdateBookInput } from './book.service.js';

interface IdArgs {
  id: string;
}

export const bookResolvers = {
  Query: {
    book: (_parent: unknown, args: IdArgs, context: CatalogContext) =>
      context.loaders.bookById.load(args.id),

    bookByIsbn: (_parent: unknown, args: { isbn13: string }, context: CatalogContext) =>
      context.services.book.findByIsbn(args.isbn13),

    books: (_parent: unknown, args: ListBooksArgs, context: CatalogContext) =>
      context.services.book.list(args),
  },

  Mutation: {
    createBook: (_parent: unknown, args: { input: CreateBookInput }, context: CatalogContext) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.book.create(args.input);
    },

    updateBook: (
      _parent: unknown,
      args: { id: string; input: UpdateBookInput },
      context: CatalogContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.book.update(args.id, args.input);
    },

    deleteBook: (_parent: unknown, args: IdArgs, context: CatalogContext) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.book.delete(args.id);
    },

    setBookCover: (
      _parent: unknown,
      args: { bookId: string; fileId?: string | null },
      context: CatalogContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.book.setCover(args.bookId, args.fileId ?? null);
    },
  },

  Book: {
    authors: (book: BookRow, _args: unknown, context: CatalogContext) =>
      context.loaders.bookAuthors.load(book.id),

    genres: (book: BookRow, _args: unknown, context: CatalogContext) =>
      context.loaders.bookGenres.load(book.id),

    publisher: (book: BookRow, _args: unknown, context: CatalogContext) =>
      book.publisherId ? context.loaders.publisherById.load(book.publisherId) : null,

    /**
     * Returns an entity stub: the files subgraph resolves `FileAsset` fields
     * from the id. No synchronous call to the files service is needed.
     */
    cover: (book: BookRow) =>
      book.coverFileId ? { __typename: 'FileAsset', id: book.coverFileId } : null,

    __resolveReference: (reference: { id: string }, context: CatalogContext) =>
      context.loaders.bookById.load(reference.id),
  },

  BookAuthor: {
    role: (link: BookAuthorLink) => link.role.toUpperCase(),
  },
};

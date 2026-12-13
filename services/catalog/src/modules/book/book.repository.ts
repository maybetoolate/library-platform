/**
 * Book persistence.
 *
 * All SQL for the book aggregate lives here. Resolvers never build queries;
 * they go through the service/repository pair, which keeps N+1 patterns,
 * pagination and transactions in one place.
 */
import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { keysetOrder } from '@lib/db';
import { groupBy, type PageQuery, type PageResult } from '@lib/core';
import type { Db } from '../../db/client.js';
import { firstOrNull, listPage } from '../../lib/repository.js';
import {
  authors,
  bookAuthors,
  bookGenres,
  books,
  genres,
  type AuthorRole,
  type BookRow,
  type AuthorRow,
  type GenreRow,
  type NewBookRow,
} from '../../db/schema.js';

export interface BookAuthorLink {
  author: AuthorRow;
  role: AuthorRole;
}

export interface BookFilter {
  search?: string | null;
  authorId?: string | null;
  genreId?: string | null;
  publisherId?: string | null;
  language?: string | null;
  publishedFrom?: number | null;
  publishedTo?: number | null;
}

export type ListBooksParams = PageQuery & { filter: BookFilter };

export interface AuthorLinkInput {
  authorId: string;
  role: AuthorRole;
}

function authorLinkRows(bookId: string, links: AuthorLinkInput[]) {
  return links.map((link, index) => ({
    bookId,
    authorId: link.authorId,
    role: link.role,
    position: index,
  }));
}

function genreLinkRows(bookId: string, genreIds: string[]) {
  return genreIds.map((genreId) => ({ bookId, genreId }));
}

export class BookRepository {
  constructor(private readonly db: Db) {}

  async findByIds(ids: string[]): Promise<BookRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(books).where(inArray(books.id, ids));
  }

  async findByIsbn(isbn13: string): Promise<BookRow | null> {
    return firstOrNull(this.db.select().from(books).where(eq(books.isbn13, isbn13)).limit(1));
  }

  async list(params: ListBooksParams): Promise<PageResult<BookRow>> {
    const filters = this.buildFilters(params.filter);
    const where = filters.length > 0 ? and(...filters) : undefined;
    return listPage(this.db, books, params, where);
  }

  private buildFilters(filter: BookFilter): SQL[] {
    const conditions: SQL[] = [];
    const search = filter.search?.trim();

    if (search) {
      conditions.push(sql`${books.searchVector} @@ websearch_to_tsquery('english', ${search})`);
    }
    if (filter.language) {
      conditions.push(eq(books.language, filter.language));
    }
    if (filter.publisherId) {
      conditions.push(eq(books.publisherId, filter.publisherId));
    }
    if (filter.publishedFrom !== null && filter.publishedFrom !== undefined) {
      conditions.push(sql`${books.publishedYear} >= ${filter.publishedFrom}`);
    }
    if (filter.publishedTo !== null && filter.publishedTo !== undefined) {
      conditions.push(sql`${books.publishedYear} <= ${filter.publishedTo}`);
    }
    if (filter.authorId) {
      conditions.push(
        inArray(
          books.id,
          this.db
            .select({ id: bookAuthors.bookId })
            .from(bookAuthors)
            .where(eq(bookAuthors.authorId, filter.authorId)),
        ),
      );
    }
    if (filter.genreId) {
      conditions.push(
        inArray(
          books.id,
          this.db
            .select({ id: bookGenres.bookId })
            .from(bookGenres)
            .where(eq(bookGenres.genreId, filter.genreId)),
        ),
      );
    }

    return conditions;
  }

  async create(
    values: NewBookRow,
    authorLinks: AuthorLinkInput[],
    genreIds: string[],
  ): Promise<BookRow> {
    return this.db.transaction(async (tx) => {
      const [book] = await tx.insert(books).values(values).returning();
      if (!book) throw new Error('Book insert returned no row');

      if (authorLinks.length > 0) {
        await tx.insert(bookAuthors).values(authorLinkRows(book.id, authorLinks));
      }
      if (genreIds.length > 0) {
        await tx.insert(bookGenres).values(genreLinkRows(book.id, genreIds));
      }
      return book;
    });
  }

  async update(
    id: string,
    values: Partial<NewBookRow>,
    authorLinks?: AuthorLinkInput[],
    genreIds?: string[],
  ): Promise<BookRow | null> {
    return this.db.transaction(async (tx) => {
      const [book] = await tx.update(books).set(values).where(eq(books.id, id)).returning();
      if (!book) return null;

      if (authorLinks !== undefined) {
        await tx.delete(bookAuthors).where(eq(bookAuthors.bookId, id));
        if (authorLinks.length > 0) {
          await tx.insert(bookAuthors).values(authorLinkRows(id, authorLinks));
        }
      }

      if (genreIds !== undefined) {
        await tx.delete(bookGenres).where(eq(bookGenres.bookId, id));
        if (genreIds.length > 0) {
          await tx.insert(bookGenres).values(genreLinkRows(id, genreIds));
        }
      }

      return book;
    });
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.db.delete(books).where(eq(books.id, id)).returning({ id: books.id });
    return deleted.length > 0;
  }

  async setCover(bookId: string, coverFileId: string | null): Promise<BookRow | null> {
    return firstOrNull(
      this.db.update(books).set({ coverFileId }).where(eq(books.id, bookId)).returning(),
    );
  }

  /** Batch loads author links for federation and nested field resolution. */
  async authorsByBookIds(bookIds: string[]): Promise<Map<string, BookAuthorLink[]>> {
    if (bookIds.length === 0) return new Map();

    const rows = await this.db
      .select({ bookId: bookAuthors.bookId, role: bookAuthors.role, author: authors })
      .from(bookAuthors)
      .innerJoin(authors, eq(authors.id, bookAuthors.authorId))
      .where(inArray(bookAuthors.bookId, bookIds))
      .orderBy(bookAuthors.position, authors.name);

    return groupBy(
      rows,
      (row) => row.bookId,
      (row) => ({ author: row.author, role: row.role }),
    );
  }

  async genresByBookIds(bookIds: string[]): Promise<Map<string, GenreRow[]>> {
    if (bookIds.length === 0) return new Map();

    const rows = await this.db
      .select({ bookId: bookGenres.bookId, genre: genres })
      .from(bookGenres)
      .innerJoin(genres, eq(genres.id, bookGenres.genreId))
      .where(inArray(bookGenres.bookId, bookIds))
      .orderBy(genres.name);

    return groupBy(
      rows,
      (row) => row.bookId,
      (row) => row.genre,
    );
  }

  async listByAuthor(authorId: string, limit: number): Promise<BookRow[]> {
    return this.db
      .select({ book: books })
      .from(bookAuthors)
      .innerJoin(books, eq(books.id, bookAuthors.bookId))
      .where(eq(bookAuthors.authorId, authorId))
      .orderBy(...keysetOrder(books.createdAt, books.id))
      .limit(limit)
      .then((rows) => rows.map((row) => row.book));
  }

  async listByPublisher(publisherId: string, limit: number): Promise<BookRow[]> {
    return this.db
      .select()
      .from(books)
      .where(eq(books.publisherId, publisherId))
      .orderBy(...keysetOrder(books.createdAt, books.id))
      .limit(limit);
  }

  async listByGenre(genreId: string, limit: number): Promise<BookRow[]> {
    return this.db
      .select({ book: books })
      .from(bookGenres)
      .innerJoin(books, eq(books.id, bookGenres.bookId))
      .where(eq(bookGenres.genreId, genreId))
      .orderBy(...keysetOrder(books.createdAt, books.id))
      .limit(limit)
      .then((rows) => rows.map((row) => row.book));
  }
}

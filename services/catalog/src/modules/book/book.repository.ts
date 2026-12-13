/**
 * Book persistence.
 *
 * All SQL for the book aggregate lives here. Resolvers never build queries;
 * they go through the service/repository pair, which keeps N+1 patterns,
 * pagination and transactions in one place.
 */
import { and, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../../db/client.js';
import {
  authors,
  bookAuthors,
  bookGenres,
  books,
  genres,
  publishers,
  type AuthorRole,
  type BookRow,
  type AuthorRow,
  type GenreRow,
  type NewBookRow,
  type PublisherRow,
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

export interface ListBooksParams {
  first: number;
  boundary: { createdAt: Date; id: string } | null;
  filter: BookFilter;
}

export interface AuthorLinkInput {
  authorId: string;
  role: AuthorRole;
}

export class BookRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<BookRow | null> {
    const [row] = await this.db.select().from(books).where(eq(books.id, id)).limit(1);
    return row ?? null;
  }

  async findByIds(ids: string[]): Promise<BookRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(books).where(inArray(books.id, ids));
  }

  async findByIsbn(isbn13: string): Promise<BookRow | null> {
    const [row] = await this.db.select().from(books).where(eq(books.isbn13, isbn13)).limit(1);
    return row ?? null;
  }

  async list(params: ListBooksParams): Promise<{ rows: BookRow[]; totalCount: number }> {
    const filters = this.buildFilters(params.filter);
    const filterWhere = filters.length > 0 ? and(...filters) : undefined;

    const totalRow = await this.db.select({ value: count() }).from(books).where(filterWhere);
    const totalCount = Number(totalRow[0]?.value ?? 0);

    const keyset = keysetPredicate(books.createdAt, books.id, params.boundary);
    const rows = await this.db
      .select()
      .from(books)
      .where(keyset ? and(filterWhere, keyset) : filterWhere)
      .orderBy(...keysetOrder(books.createdAt, books.id))
      .limit(params.first + 1);

    return { rows, totalCount };
  }

  private buildFilters(filter: BookFilter): SQL[] {
    const conditions: SQL[] = [];

    if (filter.search?.trim()) {
      conditions.push(
        sql`${books.searchVector} @@ websearch_to_tsquery('english', ${filter.search.trim()})`,
      );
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
        await tx.insert(bookAuthors).values(
          authorLinks.map((link, index) => ({
            bookId: book.id,
            authorId: link.authorId,
            role: link.role,
            position: index,
          })),
        );
      }
      if (genreIds.length > 0) {
        await tx
          .insert(bookGenres)
          .values(genreIds.map((genreId) => ({ bookId: book.id, genreId })));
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
          await tx.insert(bookAuthors).values(
            authorLinks.map((link, index) => ({
              bookId: id,
              authorId: link.authorId,
              role: link.role,
              position: index,
            })),
          );
        }
      }

      if (genreIds !== undefined) {
        await tx.delete(bookGenres).where(eq(bookGenres.bookId, id));
        if (genreIds.length > 0) {
          await tx.insert(bookGenres).values(genreIds.map((genreId) => ({ bookId: id, genreId })));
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
    const [book] = await this.db
      .update(books)
      .set({ coverFileId })
      .where(eq(books.id, bookId))
      .returning();
    return book ?? null;
  }

  /** Batch loads author links for federation and nested field resolution. */
  async authorsByBookIds(bookIds: string[]): Promise<Map<string, BookAuthorLink[]>> {
    const result = new Map<string, BookAuthorLink[]>();
    if (bookIds.length === 0) return result;

    const rows = await this.db
      .select({ bookId: bookAuthors.bookId, role: bookAuthors.role, author: authors })
      .from(bookAuthors)
      .innerJoin(authors, eq(authors.id, bookAuthors.authorId))
      .where(inArray(bookAuthors.bookId, bookIds))
      .orderBy(bookAuthors.position, authors.name);

    for (const row of rows) {
      const links = result.get(row.bookId) ?? [];
      links.push({ author: row.author, role: row.role });
      result.set(row.bookId, links);
    }
    return result;
  }

  async genresByBookIds(bookIds: string[]): Promise<Map<string, GenreRow[]>> {
    const result = new Map<string, GenreRow[]>();
    if (bookIds.length === 0) return result;

    const rows = await this.db
      .select({ bookId: bookGenres.bookId, genre: genres })
      .from(bookGenres)
      .innerJoin(genres, eq(genres.id, bookGenres.genreId))
      .where(inArray(bookGenres.bookId, bookIds))
      .orderBy(genres.name);

    for (const row of rows) {
      const list = result.get(row.bookId) ?? [];
      list.push(row.genre);
      result.set(row.bookId, list);
    }
    return result;
  }

  async publishersByIds(ids: string[]): Promise<PublisherRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(publishers).where(inArray(publishers.id, ids));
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

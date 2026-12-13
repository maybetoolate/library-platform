/**
 * Book use-cases: validation, ISBN handling and cache invalidation.
 */
import { Errors, paginate, parseInput, type JsonCache, type PageArgs } from '@lib/core';
import { z } from 'zod';
import { parseIsbn13 } from '../../domain/isbn.js';
import { bookCacheKey } from '../../lib/cache-keys.js';
import { withDatabaseErrors } from '../../lib/db-errors.js';
import { MAX_YEAR } from '../../lib/schemas.js';
import type { BookRow, NewBookRow } from '../../db/schema.js';
import type { GqlAuthorRole } from '../../generated/graphql.js';
import type { AuthorLinkInput, BookFilter, BookRepository } from './book.repository.js';
import { GRAPHQL_AUTHOR_ROLES, fromGraphqlRole } from './book.roles.js';

const authorLinkSchema = z.object({
  authorId: z.string().uuid(),
  role: z.enum(GRAPHQL_AUTHOR_ROLES).default('AUTHOR'),
});

const bookFields = {
  title: z.string().trim().min(1, 'Title is required').max(500),
  subtitle: z.string().trim().max(500).nullish(),
  isbn13: z.string().trim().max(32).nullish(),
  description: z.string().max(20_000).nullish(),
  language: z.string().trim().toLowerCase().min(2).max(8),
  publishedYear: z.number().int().min(1).max(MAX_YEAR).nullish(),
  pageCount: z.number().int().min(1).max(100_000).nullish(),
  publisherId: z.string().uuid().nullish(),
  authors: z.array(authorLinkSchema).max(20).optional(),
  genreIds: z.array(z.string().uuid()).max(20).optional(),
};

const createBookSchema = z.object({
  ...bookFields,
  language: bookFields.language.default('en'),
});

const updateBookSchema = z.object(bookFields).partial();

const setCoverSchema = z.object({
  bookId: z.string().uuid(),
  fileId: z.string().uuid().nullable(),
});

export type CreateBookInput = z.input<typeof createBookSchema>;
export type UpdateBookInput = z.input<typeof updateBookSchema>;

export type ListBooksArgs = PageArgs & { filter?: BookFilter | null };

export class BookService {
  constructor(
    private readonly repository: BookRepository,
    private readonly cache: JsonCache,
    private readonly cacheTtlSeconds: number,
  ) {}

  async findByIsbn(isbn: string): Promise<BookRow | null> {
    return this.repository.findByIsbn(parseIsbn13(isbn));
  }

  async list(args: ListBooksArgs) {
    const { filter } = args;
    const normalized: BookFilter = {
      ...filter,
      language: filter?.language?.toLowerCase() ?? null,
      search: filter?.search?.trim() ?? null,
    };

    return paginate(args, (page) => this.repository.list({ ...page, filter: normalized }));
  }

  async create(input: CreateBookInput): Promise<BookRow> {
    const data = parseInput(createBookSchema, input);

    const values: NewBookRow = {
      title: data.title,
      subtitle: data.subtitle ?? null,
      isbn13: data.isbn13 ? parseIsbn13(data.isbn13) : null,
      description: data.description ?? null,
      language: data.language,
      publishedYear: data.publishedYear ?? null,
      pageCount: data.pageCount ?? null,
      publisherId: data.publisherId ?? null,
    };

    return withDatabaseErrors(() =>
      this.repository.create(values, this.toAuthorLinks(data.authors), data.genreIds ?? []),
    );
  }

  async update(id: string, input: UpdateBookInput): Promise<BookRow> {
    const data = parseInput(updateBookSchema, input);
    const values: Partial<NewBookRow> = {};

    if (data.title !== undefined) values.title = data.title;
    if (data.subtitle !== undefined) values.subtitle = data.subtitle ?? null;
    if (data.isbn13 !== undefined) values.isbn13 = data.isbn13 ? parseIsbn13(data.isbn13) : null;
    if (data.description !== undefined) values.description = data.description ?? null;
    if (data.language !== undefined) values.language = data.language;
    if (data.publishedYear !== undefined) values.publishedYear = data.publishedYear ?? null;
    if (data.pageCount !== undefined) values.pageCount = data.pageCount ?? null;
    if (data.publisherId !== undefined) values.publisherId = data.publisherId ?? null;

    const authorLinks = data.authors ? this.toAuthorLinks(data.authors) : undefined;

    const book = await withDatabaseErrors(() =>
      this.repository.update(id, values, authorLinks, data.genreIds),
    );

    if (!book) throw Errors.notFound('Book', id);
    await this.invalidate(id);
    return book;
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.repository.delete(id);
    if (deleted) await this.invalidate(id);
    return deleted;
  }

  async setCover(bookId: string, fileId: string | null): Promise<BookRow> {
    const parsed = parseInput(setCoverSchema, { bookId, fileId });
    const book = await this.repository.setCover(parsed.bookId, parsed.fileId);
    if (!book) throw Errors.notFound('Book', bookId);
    await this.invalidate(bookId);
    return book;
  }

  async listByAuthor(authorId: string, limit?: number | null): Promise<BookRow[]> {
    return this.repository.listByAuthor(authorId, clampLimit(limit));
  }

  async listByPublisher(publisherId: string, limit?: number | null): Promise<BookRow[]> {
    return this.repository.listByPublisher(publisherId, clampLimit(limit));
  }

  async listByGenre(genreId: string, limit?: number | null): Promise<BookRow[]> {
    return this.repository.listByGenre(genreId, clampLimit(limit));
  }

  /** Cache invalidation is best effort: a stale read self-heals after the TTL. */
  private async invalidate(bookId: string): Promise<void> {
    if (this.cacheTtlSeconds === 0) return;
    await this.cache.delete(bookCacheKey(bookId));
  }

  private toAuthorLinks(
    authors: Array<{ authorId: string; role: GqlAuthorRole }> | undefined,
  ): AuthorLinkInput[] {
    return (authors ?? []).map((link) => ({
      authorId: link.authorId,
      role: fromGraphqlRole(link.role),
    }));
  }
}

function clampLimit(limit: number | null | undefined): number {
  if (limit == null || !Number.isInteger(limit) || limit < 1) return 20;
  return Math.min(limit, 50);
}

/**
 * Book use-cases: validation, ISBN handling and cache invalidation.
 */
import { parseInput, normalizeFirst, keysetBoundary, buildConnection, Errors } from '@lib/core';
import type { JsonCache } from '@lib/core';
import { z } from 'zod';
import { parseIsbn13 } from '../../domain/isbn.js';
import { bookCacheKey } from '../../lib/cache-keys.js';
import { mapDatabaseError } from '../../lib/db-errors.js';
import type { BookRow, NewBookRow, AuthorRole } from '../../db/schema.js';
import type { BookAuthorLink, BookFilter, BookRepository } from './book.repository.js';

/** GraphQL enum values are upper-case; the database enum is lower-case. */
const ROLE_FROM_GRAPHQL: Record<string, AuthorRole> = {
  AUTHOR: 'author',
  COAUTHOR: 'coauthor',
  TRANSLATOR: 'translator',
  EDITOR: 'editor',
  ILLUSTRATOR: 'illustrator',
};

const authorLinkSchema = z.object({
  authorId: z.string().uuid(),
  role: z.enum(['AUTHOR', 'COAUTHOR', 'TRANSLATOR', 'EDITOR', 'ILLUSTRATOR']).default('AUTHOR'),
});

const MAX_YEAR = new Date().getFullYear() + 1;

const createBookSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(500),
  subtitle: z.string().trim().max(500).nullish(),
  isbn13: z.string().trim().max(32).nullish(),
  description: z.string().max(20_000).nullish(),
  language: z.string().trim().toLowerCase().min(2).max(8).default('en'),
  publishedYear: z.number().int().min(1).max(MAX_YEAR).nullish(),
  pageCount: z.number().int().min(1).max(100_000).nullish(),
  publisherId: z.string().uuid().nullish(),
  authors: z.array(authorLinkSchema).max(20).optional(),
  genreIds: z.array(z.string().uuid()).max(20).optional(),
});

const updateBookSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  subtitle: z.string().trim().max(500).nullish(),
  isbn13: z.string().trim().max(32).nullish(),
  description: z.string().max(20_000).nullish(),
  language: z.string().trim().toLowerCase().min(2).max(8).optional(),
  publishedYear: z.number().int().min(1).max(MAX_YEAR).nullish(),
  pageCount: z.number().int().min(1).max(100_000).nullish(),
  publisherId: z.string().uuid().nullish(),
  authors: z.array(authorLinkSchema).max(20).optional(),
  genreIds: z.array(z.string().uuid()).max(20).optional(),
});

export type CreateBookInput = z.infer<typeof createBookSchema>;
export type UpdateBookInput = z.infer<typeof updateBookSchema>;

export interface ListBooksArgs {
  first?: number | null;
  after?: string | null;
  filter?: BookFilter | null;
}

export class BookService {
  constructor(
    private readonly repository: BookRepository,
    private readonly cache: JsonCache,
    private readonly cacheTtlSeconds: number,
  ) {}

  async findById(id: string): Promise<BookRow | null> {
    return this.repository.findById(id);
  }

  async findByIds(ids: string[]): Promise<BookRow[]> {
    return this.repository.findByIds(ids);
  }

  async findByIsbn(isbn: string): Promise<BookRow | null> {
    return this.repository.findByIsbn(parseIsbn13(isbn));
  }

  async list(args: ListBooksArgs) {
    const first = normalizeFirst(args.first);
    const boundary = keysetBoundary(args.after);
    const filter: BookFilter = {
      ...args.filter,
      language: args.filter?.language?.toLowerCase() ?? null,
      search: args.filter?.search?.trim() ?? null,
    };

    const { rows, totalCount } = await this.repository.list({ first, boundary, filter });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async create(input: CreateBookInput): Promise<BookRow> {
    const data = parseInput(createBookSchema, input);
    const isbn13 = data.isbn13 ? parseIsbn13(data.isbn13) : null;
    const authorLinks = this.toAuthorLinks(data.authors);

    try {
      return await this.repository.create(
        {
          title: data.title,
          subtitle: data.subtitle ?? null,
          isbn13,
          description: data.description ?? null,
          language: data.language,
          publishedYear: data.publishedYear ?? null,
          pageCount: data.pageCount ?? null,
          publisherId: data.publisherId ?? null,
        },
        authorLinks,
        data.genreIds ?? [],
      );
    } catch (error) {
      throw mapDatabaseError(error);
    }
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

    let book: BookRow | null;
    try {
      book = await this.repository.update(id, values, authorLinks, data.genreIds);
    } catch (error) {
      throw mapDatabaseError(error);
    }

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
    const parsed = parseInput(
      z.object({ bookId: z.string().uuid(), fileId: z.string().uuid().nullable() }),
      { bookId, fileId },
    );
    const book = await this.repository.setCover(parsed.bookId, parsed.fileId);
    if (!book) throw Errors.notFound('Book', bookId);
    await this.invalidate(bookId);
    return book;
  }

  async listByAuthor(authorId: string, limit = 20): Promise<BookRow[]> {
    return this.repository.listByAuthor(authorId, clampLimit(limit));
  }

  async listByPublisher(publisherId: string, limit = 20): Promise<BookRow[]> {
    return this.repository.listByPublisher(publisherId, clampLimit(limit));
  }

  async listByGenre(genreId: string, limit = 20): Promise<BookRow[]> {
    return this.repository.listByGenre(genreId, clampLimit(limit));
  }

  /** Cache invalidation is best effort: a stale read self-heals after the TTL. */
  private async invalidate(bookId: string): Promise<void> {
    if (this.cacheTtlSeconds === 0) return;
    await this.cache.delete(bookCacheKey(bookId));
  }

  private toAuthorLinks(
    authors: Array<{ authorId: string; role: string }> | undefined,
  ): Array<{ authorId: string; role: AuthorRole }> {
    return (authors ?? []).map((link) => ({
      authorId: link.authorId,
      role: ROLE_FROM_GRAPHQL[link.role] ?? 'author',
    }));
  }
}

function clampLimit(limit: number): number {
  if (!Number.isInteger(limit) || limit < 1) return 20;
  return Math.min(limit, 50);
}

export type { BookAuthorLink };

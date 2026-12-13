/**
 * Per-request DataLoaders for the catalog.
 *
 * Loaders deduplicate and batch nested lookups (authors, genres, publishers)
 * within one GraphQL request. The book-by-id loader additionally uses Redis as a
 * read-through cache, which matters most for federation `__resolveReference`
 * calls where the gateway resolves the same book repeatedly.
 */
import DataLoader from 'dataloader';
import { createByIdLoader, createGroupedLoader, type JsonCache } from '@lib/core';
import { bookCacheKey } from '../../lib/cache-keys.js';
import type { BookRow, GenreRow, PublisherRow } from '../../db/schema.js';
import type { BookAuthorLink, BookRepository } from './book.repository.js';
import type { PublisherRepository } from '../publisher/publisher.repository.js';

interface CachedBook extends Omit<BookRow, 'createdAt' | 'updatedAt'> {
  createdAt: string;
  updatedAt: string;
}

export interface CatalogLoaders {
  bookById: DataLoader<string, BookRow | null>;
  bookAuthors: DataLoader<string, BookAuthorLink[]>;
  bookGenres: DataLoader<string, GenreRow[]>;
  publisherById: DataLoader<string, PublisherRow | null>;
}

export interface CatalogLoaderDeps {
  bookRepository: BookRepository;
  publisherRepository: PublisherRepository;
  cache: JsonCache;
  cacheTtlSeconds: number;
}

function cacheBook(row: BookRow): CachedBook {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function reviveBook(row: CachedBook): BookRow {
  return { ...row, createdAt: new Date(row.createdAt), updatedAt: new Date(row.updatedAt) };
}

export function createCatalogLoaders(deps: CatalogLoaderDeps): CatalogLoaders {
  const useCache = deps.cacheTtlSeconds > 0;

  const bookById = new DataLoader<string, BookRow | null>(
    async (ids) => {
      // DataLoader batches unique keys, so no de-duplication is needed here.
      const found = new Map<string, BookRow>();
      const missing: string[] = [];

      if (useCache) {
        const cached = await Promise.all(
          ids.map(async (id) => [id, await deps.cache.get<CachedBook>(bookCacheKey(id))] as const),
        );
        for (const [id, value] of cached) {
          if (value) found.set(id, reviveBook(value));
          else missing.push(id);
        }
      } else {
        missing.push(...ids);
      }

      if (missing.length > 0) {
        const rows = await deps.bookRepository.findByIds(missing);
        for (const row of rows) found.set(row.id, row);

        if (useCache) {
          await Promise.all(
            rows.map((row) =>
              deps.cache.set(bookCacheKey(row.id), cacheBook(row), deps.cacheTtlSeconds),
            ),
          );
        }
      }

      return ids.map((id) => found.get(id) ?? null);
    },
    { maxBatchSize: 100 },
  );

  const bookAuthors = createGroupedLoader((ids) => deps.bookRepository.authorsByBookIds(ids));
  const bookGenres = createGroupedLoader((ids) => deps.bookRepository.genresByBookIds(ids));
  const publisherById = createByIdLoader((ids) => deps.publisherRepository.findByIds(ids));

  return { bookById, bookAuthors, bookGenres, publisherById };
}

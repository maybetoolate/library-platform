/**
 * Per-request DataLoaders for the catalog.
 *
 * Loaders deduplicate and batch nested lookups (authors, genres, publishers)
 * within one GraphQL request. The book-by-id loader additionally uses Redis as a
 * read-through cache, which matters most for federation `__resolveReference`
 * calls where the gateway resolves the same book repeatedly.
 */
import DataLoader from 'dataloader';
import type { JsonCache } from '@lib/core';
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
      const uniqueIds = [...new Set(ids)];
      const found = new Map<string, BookRow>();
      const missing: string[] = [];

      if (useCache) {
        const cached = await Promise.all(
          uniqueIds.map(
            async (id) => [id, await deps.cache.get<CachedBook>(bookCacheKey(id))] as const,
          ),
        );
        for (const [id, value] of cached) {
          if (value) found.set(id, reviveBook(value));
          else missing.push(id);
        }
      } else {
        missing.push(...uniqueIds);
      }

      if (missing.length > 0) {
        const rows = await deps.bookRepository.findByIds(missing);
        for (const row of rows) {
          found.set(row.id, row);
          if (useCache) {
            await deps.cache.set(bookCacheKey(row.id), cacheBook(row), deps.cacheTtlSeconds);
          }
        }
      }

      return ids.map((id) => found.get(id) ?? null);
    },
    { maxBatchSize: 100 },
  );

  const bookAuthors = new DataLoader<string, BookAuthorLink[]>(async (bookIds) => {
    const map = await deps.bookRepository.authorsByBookIds([...bookIds]);
    return bookIds.map((id) => map.get(id) ?? []);
  });

  const bookGenres = new DataLoader<string, GenreRow[]>(async (bookIds) => {
    const map = await deps.bookRepository.genresByBookIds([...bookIds]);
    return bookIds.map((id) => map.get(id) ?? []);
  });

  const publisherById = new DataLoader<string, PublisherRow | null>(async (ids) => {
    const uniqueIds = [...new Set(ids)];
    const rows = await deps.bookRepository.publishersByIds(uniqueIds);
    const map = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => map.get(id) ?? null);
  });

  return { bookById, bookAuthors, bookGenres, publisherById };
}

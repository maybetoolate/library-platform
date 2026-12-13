/**
 * Per-request catalog context.
 */
import {
  createContextBuilder,
  type JsonCache,
  type BaseContext,
  type Logger,
  type RequestLike,
  type TokenConfig,
} from '@lib/core';
import { db } from './db/client.js';
import { BookRepository } from './modules/book/book.repository.js';
import { BookService } from './modules/book/book.service.js';
import { createCatalogLoaders, type CatalogLoaders } from './modules/book/book.loaders.js';
import { AuthorRepository } from './modules/author/author.repository.js';
import { AuthorService } from './modules/author/author.service.js';
import { PublisherRepository } from './modules/publisher/publisher.repository.js';
import { PublisherService } from './modules/publisher/publisher.service.js';
import { GenreRepository } from './modules/genre/genre.repository.js';
import { GenreService } from './modules/genre/genre.service.js';

export interface CatalogServices {
  book: BookService;
  author: AuthorService;
  publisher: PublisherService;
  genre: GenreService;
}

export interface CatalogContext extends BaseContext {
  loaders: CatalogLoaders;
  services: CatalogServices;
}

export interface CatalogContextDeps {
  cache: JsonCache;
  logger: Logger;
  tokenConfig: TokenConfig;
  bookCacheTtlSeconds: number;
}

export function createCatalogContextFactory(deps: CatalogContextDeps) {
  // Repositories and services are stateless apart from the cache; create them
  // once per process. DataLoaders must stay per-request.
  const repositories = {
    book: new BookRepository(db),
    author: new AuthorRepository(db),
    publisher: new PublisherRepository(db),
    genre: new GenreRepository(db),
  };

  const services: CatalogServices = {
    book: new BookService(repositories.book, deps.cache, deps.bookCacheTtlSeconds),
    author: new AuthorService(repositories.author),
    publisher: new PublisherService(repositories.publisher),
    genre: new GenreService(repositories.genre),
  };

  const buildBaseContext = createContextBuilder({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
  });

  return async (request: RequestLike): Promise<CatalogContext> => {
    const base = await buildBaseContext(request);
    return {
      ...base,
      services,
      loaders: createCatalogLoaders({
        bookRepository: repositories.book,
        publisherRepository: repositories.publisher,
        cache: deps.cache,
        cacheTtlSeconds: deps.bookCacheTtlSeconds,
      }),
    };
  };
}

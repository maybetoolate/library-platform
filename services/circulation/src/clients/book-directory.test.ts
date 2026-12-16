import { describe, expect, it, vi } from 'vitest';
import type { JsonCache } from '@lib/core';
import { BookDirectory, UNKNOWN_BOOK_TITLE } from './book-directory.js';

const BOOK_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';

function cacheKey(id: string): string {
  return `title:${id}`;
}

function fakeLogger() {
  return {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    child: vi.fn(),
  };
}

function setup(
  options: {
    cacheTtlSeconds?: number;
    cachedTitles?: Record<string, string>;
    query?: (bookId: string) => Promise<unknown>;
  } = {},
) {
  const cachedTitles = options.cachedTitles ?? {};
  const logger = fakeLogger();
  const cache = {
    get: vi.fn(async (key: string) => {
      const title = cachedTitles[key.slice('title:'.length)];
      return title === undefined ? null : { title };
    }),
    getMany: vi.fn(async (keys: string[]) => {
      const values = new Map<string, { title: string }>();
      for (const key of keys) {
        const title = cachedTitles[key.slice('title:'.length)];
        if (title !== undefined) values.set(key, { title });
      }
      return values;
    }),
    set: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
  };
  const client = {
    query: vi.fn(async (_query: string, variables: { id: string }) => {
      const title = await (
        options.query ?? (async (id: string) => ({ book: { title: `Title ${id}` } }))
      )(variables.id);
      return title;
    }),
  };
  const directory = new BookDirectory(
    client as never,
    cache as unknown as JsonCache,
    options.cacheTtlSeconds ?? 60,
    logger as never,
  );

  return { directory, cache, client, logger };
}

describe('BookDirectory.getTitle', () => {
  it('returns a cached title without calling the catalog', async () => {
    const { directory, client } = setup({ cachedTitles: { [BOOK_ID]: 'Cached' } });

    await expect(directory.getTitle(BOOK_ID)).resolves.toBe('Cached');
    expect(client.query).not.toHaveBeenCalled();
  });

  it('fetches a missing title and caches it', async () => {
    const { directory, client, cache } = setup();

    await expect(directory.getTitle(BOOK_ID)).resolves.toBe(`Title ${BOOK_ID}`);
    expect(client.query).toHaveBeenCalledWith(expect.any(String), { id: BOOK_ID });
    expect(cache.set).toHaveBeenCalledWith(cacheKey(BOOK_ID), { title: `Title ${BOOK_ID}` }, 60);
  });

  it('throws NOT_FOUND when the catalog has no such book', async () => {
    const { directory, cache } = setup({ query: async () => ({ book: null }) });

    await expect(directory.getTitle(BOOK_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(cache.set).not.toHaveBeenCalled();
  });
});

describe('BookDirectory.getTitleSafe', () => {
  it('returns the placeholder and warns when the catalog fails', async () => {
    const failure = new Error('catalog down');
    const { directory, logger } = setup({
      query: async () => {
        throw failure;
      },
    });

    await expect(directory.getTitleSafe(BOOK_ID)).resolves.toBe(UNKNOWN_BOOK_TITLE);
    expect(logger.warn).toHaveBeenCalledWith(
      { err: failure, bookId: BOOK_ID },
      'could not resolve book title',
    );
  });
});

describe('BookDirectory.getTitlesSafe', () => {
  it('returns an empty map without reading the cache for no ids', async () => {
    const { directory, cache } = setup();

    await expect(directory.getTitlesSafe([])).resolves.toEqual(new Map());
    expect(cache.getMany).not.toHaveBeenCalled();
  });

  it('dedupes ids, reads cached titles once and fetches only misses', async () => {
    const { directory, cache, client } = setup({ cachedTitles: { [BOOK_ID]: 'Cached' } });

    const titles = await directory.getTitlesSafe([BOOK_ID, BOOK_ID, OTHER_ID]);

    expect(cache.getMany).toHaveBeenCalledWith([cacheKey(BOOK_ID), cacheKey(OTHER_ID)]);
    // The batched read already resolved the misses; no per-id cache re-read.
    expect(cache.get).not.toHaveBeenCalled();
    expect(client.query).toHaveBeenCalledOnce();
    expect(client.query).toHaveBeenCalledWith(expect.any(String), { id: OTHER_ID });
    expect(titles).toEqual(
      new Map([
        [BOOK_ID, 'Cached'],
        [OTHER_ID, `Title ${OTHER_ID}`],
      ]),
    );
  });

  it('fetches every title when the cache is disabled', async () => {
    const { directory, cache, client } = setup({
      cacheTtlSeconds: 0,
      cachedTitles: { [BOOK_ID]: 'Cached' },
    });

    const titles = await directory.getTitlesSafe([BOOK_ID, OTHER_ID]);

    expect(cache.getMany).not.toHaveBeenCalled();
    expect(client.query).toHaveBeenCalledTimes(2);
    expect(titles.get(BOOK_ID)).toBe(`Title ${BOOK_ID}`);
    expect(titles.get(OTHER_ID)).toBe(`Title ${OTHER_ID}`);
  });

  it('falls back per id when one catalog lookup fails', async () => {
    const failure = new Error('catalog down');
    const { directory, logger } = setup({
      query: async (id) => {
        if (id === BOOK_ID) throw failure;
        return { book: { title: `Title ${id}` } };
      },
    });

    const titles = await directory.getTitlesSafe([BOOK_ID, OTHER_ID]);

    expect(titles.get(BOOK_ID)).toBe(UNKNOWN_BOOK_TITLE);
    expect(titles.get(OTHER_ID)).toBe(`Title ${OTHER_ID}`);
    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledWith(
      { err: failure, bookId: BOOK_ID },
      'could not resolve book title',
    );
  });
});

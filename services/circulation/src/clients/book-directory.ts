/**
 * Read-through cache for book titles.
 *
 * Circulation only needs the title for search results, receipts and
 * notification events, so it fetches the value from the catalog on demand and
 * caches it in Redis. Titles are mutable, hence the short TTL; a stale title is
 * harmless and never affects loan state.
 */
import { requireFound, type JsonCache, type Logger } from '@lib/core';
import type { ServiceClient } from '@lib/core';
import { bookTitleCacheKey } from '../lib/cache-keys.js';

interface BookTitleResponse {
  book: { title: string } | null;
}

interface CachedTitle {
  title: string;
}

const BOOK_TITLE_QUERY = /* GraphQL */ `
  query BookTitle($id: ID!) {
    book(id: $id) {
      title
    }
  }
`;

export const UNKNOWN_BOOK_TITLE = 'Unknown title';

export class BookDirectory {
  constructor(
    private readonly client: ServiceClient,
    private readonly cache: JsonCache,
    private readonly cacheTtlSeconds: number,
    private readonly logger: Logger,
  ) {}

  private get cacheEnabled(): boolean {
    return this.cacheTtlSeconds > 0;
  }

  private async readCache(bookId: string): Promise<string | null> {
    if (!this.cacheEnabled) return null;
    const cached = await this.cache.get<CachedTitle>(bookTitleCacheKey(bookId));
    return cached?.title ?? null;
  }

  private async writeCache(bookId: string, title: string): Promise<void> {
    if (!this.cacheEnabled) return;
    await this.cache.set(bookTitleCacheKey(bookId), { title }, this.cacheTtlSeconds);
  }

  /** Returns the title or throws `NOT_FOUND` when the catalog has no such book. */
  async getTitle(bookId: string): Promise<string> {
    const cached = await this.readCache(bookId);
    if (cached) return cached;
    return this.fetchTitle(bookId);
  }

  /** Fetches one title from the catalog and fills the cache. */
  private async fetchTitle(bookId: string): Promise<string> {
    const data = await this.client.query<BookTitleResponse>(BOOK_TITLE_QUERY, { id: bookId });
    const book = requireFound(data.book, 'Book', bookId);

    await this.writeCache(bookId, book.title);
    return book.title;
  }

  /**
   * Best-effort variant for event payloads: an unavailable catalog must never
   * fail a successful loan, so the placeholder title is used instead.
   */
  async getTitleSafe(bookId: string): Promise<string> {
    const cached = await this.readCache(bookId);
    return cached ?? this.fetchTitleSafe(bookId);
  }

  /** Fetches a title without consulting the cache, falling back to the placeholder. */
  private async fetchTitleSafe(bookId: string): Promise<string> {
    try {
      return await this.fetchTitle(bookId);
    } catch (error) {
      this.logger.warn({ err: error, bookId }, 'could not resolve book title');
      return UNKNOWN_BOOK_TITLE;
    }
  }

  /**
   * Batched, best-effort title lookup for scheduled scans. Cached titles are
   * read in one round trip; only misses hit the catalog.
   */
  async getTitlesSafe(bookIds: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(bookIds)];
    const titles = new Map<string, string>();
    if (unique.length === 0) return titles;

    const cached = this.cacheEnabled
      ? await this.cache.getMany<CachedTitle>(unique.map((id) => bookTitleCacheKey(id)))
      : new Map<string, CachedTitle>();

    const missing: string[] = [];
    for (const id of unique) {
      const title = cached.get(bookTitleCacheKey(id))?.title;
      if (title) titles.set(id, title);
      else missing.push(id);
    }

    // The batch read above already proved these ids are misses; going through
    // `getTitleSafe` would repeat the cache lookup for every one of them.
    const fetched = await Promise.all(
      missing.map(async (id) => [id, await this.fetchTitleSafe(id)] as const),
    );
    for (const [id, title] of fetched) titles.set(id, title);

    return titles;
  }
}

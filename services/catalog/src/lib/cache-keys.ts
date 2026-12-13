/**
 * Redis cache keys owned by the catalog service.
 *
 * Keys are centralised so the loader (reader) and mutations (invalidation) can
 * never drift apart.
 */
export function bookCacheKey(bookId: string): string {
  return `book:${bookId}`;
}

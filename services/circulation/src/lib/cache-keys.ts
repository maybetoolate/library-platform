/**
 * Redis cache keys owned by the circulation service.
 */
export function bookTitleCacheKey(bookId: string): string {
  return `title:${bookId}`;
}

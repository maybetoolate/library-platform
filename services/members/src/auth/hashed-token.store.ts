/**
 * Base for opaque Redis-backed token stores.
 *
 * Only the SHA-256 hash of a token is stored, so a Redis dump cannot be
 * replayed. Consumption uses `GETDEL`, making redemption atomic and single-use.
 */
import type Redis from 'ioredis';
import { hashSecret } from './secret-hash.js';

export class HashedTokenStore {
  constructor(
    protected readonly redis: Redis,
    protected readonly prefix: string,
    protected readonly ttlSeconds: number,
  ) {}

  /** Redis key from an already-hashed token. */
  protected keyForHash(hash: string): string {
    return `${this.prefix}${hash}`;
  }

  /** Redis key for a token; the raw token never reaches Redis. */
  protected key(token: string): string {
    return this.keyForHash(hashSecret(token));
  }

  /** Returns the stored value and revokes the token atomically. */
  async consume(token: string): Promise<string | null> {
    return this.redis.getdel(this.key(token));
  }

  async revoke(token: string): Promise<void> {
    await this.redis.del(this.key(token));
  }
}

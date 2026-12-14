/**
 * Refresh-token session store.
 *
 * Refresh tokens are opaque random strings. Only their SHA-256 hash is stored
 * in Redis, so a Redis dump cannot be replayed. Rotation is mandatory: every
 * refresh consumes the old token and issues a new one.
 */
import { randomBytes } from 'node:crypto';
import type Redis from 'ioredis';
import { hashSecret } from './secret-hash.js';

export class RefreshTokenStore {
  constructor(
    private readonly redis: Redis,
    private readonly ttlSeconds: number,
  ) {}

  private key(token: string): string {
    return `auth:refresh:${hashSecret(token)}`;
  }

  async issue(accountId: string): Promise<string> {
    const token = randomBytes(48).toString('base64url');
    await this.redis.set(this.key(token), accountId, 'EX', this.ttlSeconds);
    return token;
  }

  /**
   * Returns the account id and revokes the token atomically.
   *
   * `GETDEL` guarantees that two concurrent refreshes cannot both succeed with
   * the same token, which is what makes rotation safe against replay.
   */
  async consume(token: string): Promise<string | null> {
    return this.redis.getdel(this.key(token));
  }

  async revoke(token: string): Promise<void> {
    await this.redis.del(this.key(token));
  }
}

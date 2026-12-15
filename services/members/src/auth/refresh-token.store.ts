/**
 * Refresh-token session store.
 *
 * Refresh tokens are opaque random strings. Rotation is mandatory: every
 * refresh consumes the old token and issues a new one.
 */
import type Redis from 'ioredis';
import { HashedTokenStore } from './hashed-token.store.js';
import { generateToken } from './secret-hash.js';

export class RefreshTokenStore extends HashedTokenStore {
  constructor(redis: Redis, ttlSeconds: number) {
    super(redis, 'auth:refresh:', ttlSeconds);
  }

  async issue(accountId: string): Promise<string> {
    const token = generateToken(48);
    await this.redis.set(this.key(token), accountId, 'EX', this.ttlSeconds);
    return token;
  }
}

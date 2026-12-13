/**
 * Redis client factory and a tiny JSON cache helper.
 *
 * Redis is used for response caching, refresh-token sessions and BullMQ. The
 * client is configured with `maxRetriesPerRequest: null` because BullMQ workers
 * require connections that do not fail in-flight blocking commands.
 */
import Redis, { type RedisOptions } from 'ioredis';
import type { Logger } from './logger.js';

export function createRedis(url: string, logger?: Logger, options: RedisOptions = {}): Redis {
  const client = new Redis(url, {
    // Request-path clients (caches, refresh tokens, health probes) must fail
    // fast during a Redis outage. BullMQ gets its own options with `null` from
    // `redisOptionsFromUrl`, which is the only place that must not fail.
    maxRetriesPerRequest: 3,
    commandTimeout: 2_000,
    enableReadyCheck: true,
    retryStrategy: (attempt) => Math.min(attempt * 200, 3_000),
    ...options,
  });

  client.on('error', (error) => {
    logger?.error({ err: error }, 'redis connection error');
  });

  return client;
}

/**
 * Versioned, namespaced JSON cache.
 *
 * Values are serialised as JSON with a TTL. Deserialisation failures are treated
 * as cache misses so a schema change can never break reads.
 */
export class JsonCache {
  constructor(
    private readonly redis: Redis,
    private readonly namespace: string,
  ) {}

  private key(key: string): string {
    return `${this.namespace}:${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get(this.key(key));
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      await this.redis.del(this.key(key));
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.redis.set(this.key(key), JSON.stringify(value), 'EX', ttlSeconds);
  }

  /** Batch read used by event scans so one round trip covers a whole page. */
  async getMany<T>(keys: string[]): Promise<Map<string, T>> {
    const result = new Map<string, T>();
    if (keys.length === 0) return result;

    const raw = await this.redis.mget(keys.map((key) => this.key(key)));
    raw.forEach((value, index) => {
      const key = keys[index];
      if (value === null || key === undefined) return;
      try {
        result.set(key, JSON.parse(value) as T);
      } catch {
        // Ignore malformed entries; the caller refetches them.
      }
    });
    return result;
  }

  async delete(key: string): Promise<void> {
    await this.redis.del(this.key(key));
  }
}

/**
 * Per-account login throttling.
 *
 * nginx limits requests per IP, which does not stop a distributed password
 * spray against one account. Failed attempts are counted in Redis under a
 * hash of the normalized email (so the key does not store PII and cannot be
 * used to enumerate accounts). A successful login clears the counter.
 */
import { createHash } from 'node:crypto';
import type Redis from 'ioredis';
import { AppError, ErrorCodes } from '@lib/core';

export interface LoginThrottleOptions {
  /** Failures allowed inside the window before the account is locked. */
  maxFailures: number;
  /** How long a failure counter lives, in seconds. */
  windowSeconds: number;
}

export interface LoginThrottleLike {
  assertAllowed(email: string): Promise<void>;
  recordFailure(email: string): Promise<void>;
  reset(email: string): Promise<void>;
}

export class LoginThrottle implements LoginThrottleLike {
  constructor(
    private readonly redis: Redis,
    private readonly options: LoginThrottleOptions,
  ) {}

  private key(email: string): string {
    const digest = createHash('sha256').update(email).digest('hex');
    return `auth:login:fail:${digest}`;
  }

  async assertAllowed(email: string): Promise<void> {
    const key = this.key(email);
    const [value, ttl] = await Promise.all([this.redis.get(key), this.redis.ttl(key)]);
    const failures = Number(value ?? 0);
    if (failures < this.options.maxFailures) return;

    throw new AppError(ErrorCodes.RATE_LIMITED, 'Too many failed login attempts; try again later', {
      details: { retryAfterSeconds: ttl > 0 ? ttl : this.options.windowSeconds },
    });
  }

  async recordFailure(email: string): Promise<void> {
    const key = this.key(email);
    const failures = await this.redis.incr(key);
    if (failures === 1) {
      await this.redis.expire(key, this.options.windowSeconds);
    }
  }

  async reset(email: string): Promise<void> {
    await this.redis.del(this.key(email));
  }
}

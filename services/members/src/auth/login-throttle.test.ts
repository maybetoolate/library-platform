import { describe, expect, it } from 'vitest';
import type Redis from 'ioredis';
import { LoginThrottle } from './login-throttle.js';

/** Minimal in-memory Redis surface used by the throttle. */
function fakeRedis() {
  const values = new Map<string, { value: number; expiresAt: number }>();
  return {
    values,
    async get(key: string) {
      const entry = values.get(key);
      if (!entry) return null;
      if (entry.expiresAt < Date.now()) {
        values.delete(key);
        return null;
      }
      return String(entry.value);
    },
    async ttl(key: string) {
      const entry = values.get(key);
      return entry ? Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1_000)) : -2;
    },
    async incr(key: string) {
      const entry = values.get(key) ?? {
        value: 0,
        expiresAt: Date.now() + 60_000,
      };
      entry.value += 1;
      values.set(key, entry);
      return entry.value;
    },
    async expire(key: string, seconds: number) {
      const entry = values.get(key);
      if (!entry) return 0;
      entry.expiresAt = Date.now() + seconds * 1_000;
      return 1;
    },
    async del(key: string) {
      return values.delete(key) ? 1 : 0;
    },
  };
}

describe('LoginThrottle', () => {
  it('locks an account after the configured number of failures', async () => {
    const redis = fakeRedis();
    const throttle = new LoginThrottle(redis as unknown as Redis, {
      maxFailures: 2,
      windowSeconds: 900,
    });

    await throttle.assertAllowed('reader@example.com');
    await throttle.recordFailure('reader@example.com');
    await throttle.assertAllowed('reader@example.com');
    await throttle.recordFailure('reader@example.com');

    await expect(throttle.assertAllowed('reader@example.com')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
  });

  it('does not leak the email into the Redis key', async () => {
    const redis = fakeRedis();
    const throttle = new LoginThrottle(redis as unknown as Redis, {
      maxFailures: 3,
      windowSeconds: 900,
    });
    await throttle.recordFailure('secret@example.com');

    expect([...redis.values.keys()][0]).not.toContain('secret@example.com');
  });

  it('clears failures after a successful login', async () => {
    const redis = fakeRedis();
    const throttle = new LoginThrottle(redis as unknown as Redis, {
      maxFailures: 1,
      windowSeconds: 900,
    });
    await throttle.recordFailure('reader@example.com');
    await throttle.reset('reader@example.com');
    await expect(throttle.assertAllowed('reader@example.com')).resolves.toBeUndefined();
  });
});

/**
 * Redis-backed token stores. Skipped unless REDIS_TEST_URL is set, so the
 * default unit suite stays dependency-free; CI provides a Redis service.
 */
import Redis from 'ioredis';
import { afterAll, describe, expect, it } from 'vitest';
import { RefreshTokenStore } from './refresh-token.store.js';
import { VerificationTokenStore } from './verification-token.store.js';

const url = process.env.REDIS_TEST_URL;
const redis = url ? new Redis(url) : null;

afterAll(async () => {
  await redis?.quit();
});

describe.skipIf(!url)('token stores', () => {
  it('consumes a refresh token exactly once', async () => {
    const store = new RefreshTokenStore(redis!, 60);
    const token = await store.issue('account-1');

    await expect(store.consume(token)).resolves.toBe('account-1');
    await expect(store.consume(token)).resolves.toBeNull();
  });

  it('honours revocation of a refresh token', async () => {
    const store = new RefreshTokenStore(redis!, 60);
    const token = await store.issue('account-1');
    await store.revoke(token);
    await expect(store.consume(token)).resolves.toBeNull();
  });

  it('consumes a verification token exactly once', async () => {
    const store = new VerificationTokenStore(redis!, 60);
    const token = await store.issue('account-2');

    await expect(store.consume(token)).resolves.toBe('account-2');
    await expect(store.consume(token)).resolves.toBeNull();
  });

  it('invalidates older verification links when a new one is issued', async () => {
    const store = new VerificationTokenStore(redis!, 60);
    const first = await store.issue('account-3');
    const second = await store.issue('account-3');

    await expect(store.consume(first)).resolves.toBeNull();
    await expect(store.consume(second)).resolves.toBe('account-3');
  });

  it('rate-limits verification issuance per account', async () => {
    const store = new VerificationTokenStore(redis!, 60);
    const first = await store.issueWithCooldown('account-4', 60);
    const second = await store.issueWithCooldown('account-4', 60);

    expect(first).toBeTruthy();
    expect(second).toBeNull();
  });
});

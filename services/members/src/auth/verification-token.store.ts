/**
 * Single-use email-verification tokens.
 *
 * Like refresh tokens, only the SHA-256 hash is stored in Redis, so a dump does
 * not expose usable links. `GETDEL` makes redemption atomic: a forwarded or
 * replayed link succeeds at most once.
 */
import { createHash, randomBytes } from 'node:crypto';
import type Redis from 'ioredis';

function digest(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class VerificationTokenStore {
  constructor(
    private readonly redis: Redis,
    private readonly ttlSeconds: number,
  ) {}

  private key(token: string): string {
    return `auth:verify:${digest(token)}`;
  }

  /** Newest outstanding token hash for an account, used to revoke older links. */
  private accountKey(accountId: string): string {
    return `auth:verify:account:${accountId}`;
  }

  private cooldownKey(accountId: string): string {
    return `auth:verify:cooldown:${accountId}`;
  }

  async issue(accountId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const hash = digest(token);

    // Only the newest link per account stays valid. Without this, an email
    // inbox keeps several working links alive for the whole TTL.
    const previous = await this.redis.get(this.accountKey(accountId));
    if (previous) await this.redis.del(`auth:verify:${previous}`);

    await this.redis
      .multi()
      .set(this.key(token), accountId, 'EX', this.ttlSeconds)
      .set(this.accountKey(accountId), hash, 'EX', this.ttlSeconds)
      .exec();
    return token;
  }

  /**
   * Issues a token at most once per cooldown window. Returns null when the
   * caller should treat the request as already handled.
   */
  async issueWithCooldown(accountId: string, cooldownSeconds: number): Promise<string | null> {
    const claimed = await this.redis.set(
      this.cooldownKey(accountId),
      '1',
      'EX',
      cooldownSeconds,
      'NX',
    );
    if (claimed !== 'OK') return null;
    return this.issue(accountId);
  }

  /** Returns the account id and revokes the token atomically. */
  async consume(token: string): Promise<string | null> {
    const hash = digest(token);
    const accountId = await this.redis.getdel(this.key(token));
    if (!accountId) return null;
    const current = await this.redis.get(this.accountKey(accountId));
    if (current === hash) await this.redis.del(this.accountKey(accountId));
    return accountId;
  }

  /** Invalidates any outstanding link for an account. */
  async revoke(token: string): Promise<void> {
    await this.redis.del(this.key(token));
  }
}

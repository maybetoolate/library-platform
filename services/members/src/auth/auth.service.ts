/**
 * Authentication use-cases: registration, login and refresh-token rotation.
 */
import {
  assertStrongPassword,
  Errors,
  hashPassword,
  needsRehash,
  normalizeEmail,
  parseInput,
  signAccessToken,
  verifyPassword,
  type Role,
  type TokenConfig,
} from '@lib/core';
import { z } from 'zod';
import { addressInputSchema } from '../domain/address.js';
import type { AccountRow, MemberRow, MembershipTier } from '../db/schema.js';
import type { MembersRepository } from '../repository/members.repository.js';
import type { MembersEventPublisher } from '../events.js';
import type { RefreshTokenStore } from './refresh-token.store.js';
import type { LoginThrottleLike } from './login-throttle.js';
import type { VerificationTokenStore } from './verification-token.store.js';
import type { CaptchaVerifierLike } from './captcha.js';

const registerSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(10).max(200),
  displayName: z.string().trim().min(1).max(200),
  /**
   * Accepted for GraphQL compatibility but ignored: self-registration always
   * starts on the basic tier. Staff change tiers through `updateMember`.
   */
  tier: z.enum(['BASIC', 'STUDENT', 'PREMIUM']).optional(),
  phone: z.string().trim().max(32).nullish(),
  address: addressInputSchema.nullish(),
  /** Cloudflare Turnstile token; required when CAPTCHA is configured. */
  captchaToken: z.string().trim().max(4_096).optional(),
});

export type RegisterMemberInput = z.infer<typeof registerSchema>;

export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  account: AccountRow;
}

export interface AuthServiceDeps {
  repository: MembersRepository;
  tokens: RefreshTokenStore;
  events: MembersEventPublisher;
  tokenConfig: TokenConfig;
  accessTokenTtlSeconds: number;
  throttle: LoginThrottleLike;
  verificationTokens: VerificationTokenStore;
  verificationTokensTtlHours: number;
  captcha: CaptchaVerifierLike;
  /** Base URL used in verification links. */
  publicAppUrl: string;
}

export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  async register(input: RegisterMemberInput): Promise<AuthPayload> {
    const data = parseInput(registerSchema, input);
    try {
      await this.deps.captcha.verify(data.captchaToken);
    } catch (error) {
      throw Errors.badInput(error instanceof Error ? error.message : 'CAPTCHA verification failed');
    }
    assertStrongPassword(data.password);

    const passwordHash = await hashPassword(data.password);
    // Never trust a caller-supplied tier: it would grant premium borrowing
    // limits for free.
    const tier: MembershipTier = 'basic';

    let created: { account: AccountRow; member: MemberRow };
    try {
      created = await this.deps.repository.createMemberAccount({
        email: normalizeEmail(data.email),
        passwordHash,
        displayName: data.displayName,
        tier,
        phone: data.phone ?? null,
        address: {
          line1: data.address?.line1 ?? null,
          line2: data.address?.line2 ?? null,
          city: data.address?.city ?? null,
          region: data.address?.region ?? null,
          postalCode: data.address?.postalCode ?? null,
          country: data.address?.country ?? null,
        },
      });
    } catch (error) {
      const pgError = error as { code?: string; constraint?: string };
      if (pgError.code === '23505' && pgError.constraint === 'accounts_email_unique') {
        throw Errors.conflict('An account with this email already exists');
      }
      throw error;
    }

    this.deps.repository.touchLastLogin(created.account.id).catch(() => undefined);
    await this.deps.events.memberRegistered(created.account, created.member);
    await this.sendVerification(created.account);

    return this.issueTokens(created.account);
  }

  async login(email: string, password: string): Promise<AuthPayload> {
    const normalized = normalizeEmail(email);
    await this.deps.throttle.assertAllowed(normalized);

    const account = await this.deps.repository.findAccountByEmail(normalized);

    // Compare against a dummy hash when the account is missing to avoid a
    // trivial timing oracle, and always return the same message.
    const passwordValid = account
      ? await verifyPassword(password, account.passwordHash)
      : await verifyPassword(password, 'scrypt$65536$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA');

    if (!account || !passwordValid) {
      await this.deps.throttle.recordFailure(normalized);
      throw Errors.unauthenticated('Invalid email or password');
    }

    // Credentials are valid: clear the counter before any account-state check
    // so a suspended user does not stay locked out after being reinstated.
    await this.deps.throttle.reset(normalized);

    if (needsRehash(account.passwordHash)) {
      // Transparently upgrade hashes created under older cost parameters.
      void hashPassword(password)
        .then((passwordHash) => this.deps.repository.updateAccount(account.id, { passwordHash }))
        .catch(() => undefined);
    }

    if (account.status !== 'active') {
      throw Errors.forbidden(`This account is ${account.status}`);
    }

    await this.deps.repository.touchLastLogin(account.id);
    return this.issueTokens(account);
  }

  async refresh(refreshToken: string): Promise<AuthPayload> {
    const accountId = await this.deps.tokens.consume(refreshToken);
    if (!accountId) {
      throw Errors.unauthenticated('Refresh token is invalid or expired');
    }

    const account = await this.deps.repository.findAccountById(accountId);
    if (!account) {
      throw Errors.unauthenticated('Account no longer exists');
    }
    if (account.status !== 'active') {
      throw Errors.forbidden(`This account is ${account.status}`);
    }

    return this.issueTokens(account);
  }

  async logout(refreshToken: string): Promise<boolean> {
    await this.deps.tokens.revoke(refreshToken);
    return true;
  }

  /**
   * Redeems an emailed verification token. The token is single-use, so the
   * caller receives a fresh token pair carrying `emailVerified: true`.
   */
  async verifyEmail(token: string): Promise<AuthPayload> {
    const accountId = await this.deps.verificationTokens.consume(token);
    if (!accountId) {
      throw Errors.badInput('Verification link is invalid or has expired');
    }

    const account = await this.deps.repository.markEmailVerified(accountId);
    if (!account) throw Errors.notFound('Account', accountId);
    if (account.status !== 'active') {
      throw Errors.forbidden(`This account is ${account.status}`);
    }

    return this.issueTokens(account);
  }

  /** Re-sends a verification link; idempotent for already-verified accounts. */
  async resendVerification(accountId: string): Promise<boolean> {
    const account = await this.deps.repository.findAccountById(accountId);
    if (!account) throw Errors.notFound('Account', accountId);
    if (account.emailVerified) return true;
    if (account.status !== 'active') throw Errors.forbidden(`This account is ${account.status}`);
    await this.sendVerification(account);
    return true;
  }

  private async sendVerification(account: AccountRow): Promise<void> {
    const ttlHours = this.deps.verificationTokensTtlHours;
    // A short per-account cooldown keeps the authenticated resend mutation from
    // being used as a mail bomb; callers still get an idempotent success.
    const token = await this.deps.verificationTokens.issueWithCooldown(account.id, 60);
    if (!token) return;
    const url = new URL('/verify-email', this.deps.publicAppUrl);
    url.searchParams.set('token', token);
    await this.deps.events.verificationRequested(
      account,
      url.toString(),
      new Date(Date.now() + ttlHours * 3_600_000),
    );
  }

  private async issueTokens(account: AccountRow): Promise<AuthPayload> {
    const accessToken = await signAccessToken(
      {
        accountId: account.id,
        email: account.email,
        role: account.role.toUpperCase() as Role,
        emailVerified: account.emailVerified,
      },
      this.deps.tokenConfig,
      this.deps.accessTokenTtlSeconds,
    );
    const refreshToken = await this.deps.tokens.issue(account.id);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.deps.accessTokenTtlSeconds,
      account,
    };
  }
}

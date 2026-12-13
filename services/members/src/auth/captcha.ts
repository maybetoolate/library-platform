/**
 * Optional CAPTCHA verification for self-registration.
 *
 * When `TURNSTILE_SECRET` is configured, the client must send a Cloudflare
 * Turnstile token. Verification is server-side and fails closed; when unset,
 * registration relies on rate limits and email verification instead.
 */
import type { Logger } from '@lib/core';

export interface CaptchaVerifierLike {
  verify(token: string | undefined): Promise<void>;
}

export class TurnstileVerifier implements CaptchaVerifierLike {
  constructor(
    private readonly secret: string,
    private readonly logger: Logger,
    private readonly endpoint = 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  ) {}

  async verify(token: string | undefined): Promise<void> {
    if (!token) throw new Error('CAPTCHA token is required');

    const body = new URLSearchParams({ secret: this.secret, response: token });
    const response = await fetch(this.endpoint, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      this.logger.warn({ status: response.status }, 'CAPTCHA verification request failed');
      throw new Error('CAPTCHA verification is unavailable');
    }

    const result = (await response.json()) as { success?: boolean };
    if (result.success !== true) throw new Error('CAPTCHA verification failed');
  }
}

/** Used when no CAPTCHA secret is configured. */
export const allowAllCaptcha: CaptchaVerifierLike = {
  verify: async () => undefined,
};

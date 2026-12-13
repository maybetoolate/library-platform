import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowAllCaptcha, TurnstileVerifier } from './captcha.js';

const logger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  child: vi.fn(),
} as never;

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: { ok: boolean; status?: number; body?: unknown }) {
  const fetchMock = vi.fn(async () =>
    Promise.resolve({
      ok: response.ok,
      status: response.status ?? (response.ok ? 200 : 500),
      json: async () => response.body,
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('TurnstileVerifier', () => {
  it('accepts a token the verification endpoint approves', async () => {
    const fetchMock = stubFetch({ ok: true, body: { success: true } });
    const verifier = new TurnstileVerifier('secret', logger, 'https://verify.test');

    await expect(verifier.verify('token')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://verify.test');
    expect(String(init.body)).toContain('secret=secret');
  });

  it('fails closed when the token is missing or rejected', async () => {
    stubFetch({ ok: true, body: { success: false } });
    const verifier = new TurnstileVerifier('secret', logger, 'https://verify.test');

    await expect(verifier.verify(undefined)).rejects.toThrow(/required/i);
    await expect(verifier.verify('token')).rejects.toThrow(/verification failed/i);
  });

  it('treats an unavailable verification service as a failure', async () => {
    stubFetch({ ok: false, status: 503 });
    const verifier = new TurnstileVerifier('secret', logger, 'https://verify.test');

    await expect(verifier.verify('token')).rejects.toThrow(/unavailable/i);
  });

  it('allows registration when CAPTCHA is not configured', async () => {
    await expect(allowAllCaptcha.verify(undefined)).resolves.toBeUndefined();
  });
});

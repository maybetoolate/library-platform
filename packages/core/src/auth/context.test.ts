import { describe, expect, it, vi } from 'vitest';
import type { Logger } from '../logger.js';
import { createServiceContextFactory } from './context.js';

function fakeLogger(): Logger {
  const logger = {
    trace: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    fatal: vi.fn(),
    child: vi.fn(),
  };
  logger.child.mockReturnValue(logger);
  return logger as unknown as Logger;
}

const tokenConfig = {
  issuer: 'test',
  audience: 'test',
  publicKey: 'unused',
  serviceSecret: 'unused',
  serviceAudience: 'test-service',
};

describe('createServiceContextFactory', () => {
  it('attaches the service objects and a fresh set of loaders per request', async () => {
    const services = { widget: { id: 'service-1' } };
    const createLoaders = vi.fn(() => ({ widgetById: { id: 'loader-1' } }));
    const factory = createServiceContextFactory({
      logger: fakeLogger(),
      tokenConfig,
      services,
      createLoaders,
    });

    const first = await factory({ headers: {} });
    const second = await factory({ headers: { 'x-request-id': 'request-2' } });

    expect(first.services).toBe(services);
    expect(first.loaders).toEqual({ widgetById: { id: 'loader-1' } });
    expect(first.auth).toBeNull();
    expect(second.requestId).toBe('request-2');
    expect(createLoaders).toHaveBeenCalledTimes(2);
  });
});

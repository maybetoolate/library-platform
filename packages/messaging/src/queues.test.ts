import { describe, expect, it, vi } from 'vitest';
import { startWorkersIfEnabled } from './queues.js';

function fakeLogger() {
  return {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    child: vi.fn(),
  };
}

describe('startWorkersIfEnabled', () => {
  it('does not start workers when disabled', async () => {
    const start = vi.fn(async () => ({ close: async () => undefined }));

    const workers = await startWorkersIfEnabled(
      { enabled: false, name: 'test', logger: fakeLogger() as never },
      start,
    );

    expect(workers).toBeNull();
    expect(start).not.toHaveBeenCalled();
  });

  it('returns the running workers when enabled', async () => {
    const running = { close: async () => undefined };
    const start = vi.fn(async () => running);

    const workers = await startWorkersIfEnabled(
      { enabled: true, name: 'test', logger: fakeLogger() as never },
      start,
    );

    expect(workers).toBe(running);
    expect(start).toHaveBeenCalledOnce();
  });

  it('logs a startup failure and keeps serving', async () => {
    const failure = new Error('redis down');
    const logger = fakeLogger();

    const workers = await startWorkersIfEnabled(
      { enabled: true, name: 'files', logger: logger as never },
      async () => {
        throw failure;
      },
    );

    expect(workers).toBeNull();
    expect(logger.error).toHaveBeenCalledWith({ err: failure }, 'could not start files workers');
  });
});

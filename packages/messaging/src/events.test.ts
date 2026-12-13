import { describe, expect, it, vi } from 'vitest';
import { BestEffortPublisher, type EventBus } from './events.js';

function fakeBus(publish: EventBus['publish']): EventBus {
  return {
    connect: async () => undefined,
    publish,
    subscribe: async () => undefined,
    close: async () => undefined,
  };
}

function fakeLogger() {
  return {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    child: vi.fn(),
  };
}

describe('BestEffortPublisher', () => {
  it('publishes through the event bus', async () => {
    const publish = vi.fn(async () => undefined);
    const logger = fakeLogger();
    const publisher = new BestEffortPublisher(
      fakeBus(publish as EventBus['publish']),
      logger as never,
      'test',
    );

    await publisher.publish('file.upload_expired', { fileId: 'file-1' });

    expect(publish).toHaveBeenCalledWith('file.upload_expired', { fileId: 'file-1' });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('swallows a broker failure and logs it', async () => {
    const failure = new Error('broker down');
    const logger = fakeLogger();
    const publisher = new BestEffortPublisher(
      fakeBus(async () => {
        throw failure;
      }),
      logger as never,
      'test',
    );

    await expect(
      publisher.publish('file.upload_expired', { fileId: 'file-1' }),
    ).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(
      { err: failure, event: 'file.upload_expired' },
      'failed to publish test event',
    );
  });
});

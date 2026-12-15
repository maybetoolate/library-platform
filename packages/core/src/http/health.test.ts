import { describe, expect, it, vi } from 'vitest';
import { serviceHealthChecks } from './health.js';

describe('serviceHealthChecks', () => {
  it('probes postgres and redis under their standard names', async () => {
    const database = { ping: vi.fn().mockResolvedValue(undefined) };
    const redis = { ping: vi.fn().mockResolvedValue(undefined) };

    const checks = serviceHealthChecks(database, redis);
    await Promise.all([checks.postgres(), checks.redis()]);

    expect(database.ping).toHaveBeenCalledOnce();
    expect(redis.ping).toHaveBeenCalledOnce();
  });

  it('includes service-specific probes under their own names', async () => {
    const database = { ping: vi.fn().mockResolvedValue(undefined) };
    const redis = { ping: vi.fn().mockResolvedValue(undefined) };
    const broker = vi.fn().mockResolvedValue(undefined);

    const checks = serviceHealthChecks(database, redis, { rabbitmq: broker });
    await checks.rabbitmq();

    expect(checks.rabbitmq).toBe(broker);
    expect(broker).toHaveBeenCalledOnce();
  });
});

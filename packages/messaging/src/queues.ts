/**
 * BullMQ queue and worker factories.
 *
 * BullMQ handles work that is *owned by one service* and needs retries,
 * scheduling or rate limiting (due-date scans, notification delivery, upload
 * cleanup). Cross-service facts use RabbitMQ domain events instead.
 */
import { Queue, Worker, type Job, type JobsOptions, type Processor } from 'bullmq';
import type { RedisOptions } from 'ioredis';
import type { Logger } from '@lib/core';

/** Converts a Redis URL into BullMQ/ioredis connection options. */
export function redisOptionsFromUrl(url: string): RedisOptions {
  const parsed = new URL(url);
  const database = parsed.pathname.replace('/', '');

  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    db: database ? Number(database) : 0,
    // Required by BullMQ workers to avoid failing blocking commands.
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  };
}

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 2_000 },
  removeOnComplete: { age: 3_600, count: 1_000 },
  removeOnFail: { age: 7 * 24 * 3_600 },
};

export function createQueue<T = unknown>(
  name: string,
  connection: RedisOptions,
  defaultJobOptions: JobsOptions = {},
): Queue<T> {
  return new Queue<T>(name, {
    connection,
    defaultJobOptions: { ...DEFAULT_JOB_OPTIONS, ...defaultJobOptions },
  });
}

export interface CreateWorkerOptions<T> {
  name: string;
  connection: RedisOptions;
  processor: Processor<T>;
  logger: Logger;
  concurrency?: number;
}

export function createWorker<T = unknown>(options: CreateWorkerOptions<T>): Worker<T> {
  const worker = new Worker<T>(options.name, options.processor, {
    connection: options.connection,
    concurrency: options.concurrency ?? 5,
  });

  worker.on('completed', (job: Job<T>) => {
    options.logger.debug({ queue: options.name, jobId: job.id }, 'job completed');
  });

  worker.on('failed', (job: Job<T> | undefined, error: Error) => {
    options.logger.error(
      { queue: options.name, jobId: job?.id, attempt: job?.attemptsMade, err: error },
      'job failed',
    );
  });

  worker.on('error', (error: Error) => {
    options.logger.error({ queue: options.name, err: error }, 'worker error');
  });

  return worker;
}

/**
 * Registers an idempotent repeatable job. BullMQ deduplicates schedulers by
 * name, so calling this on every boot is safe.
 */
export async function scheduleRepeatableJob(
  queue: Queue,
  options: { name: string; everyMs: number; data?: Record<string, unknown> },
): Promise<void> {
  await queue.add(options.name, options.data ?? {}, {
    repeat: { every: options.everyMs },
    removeOnComplete: { age: 3_600, count: 100 },
  });
}

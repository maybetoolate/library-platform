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

/** A repeatable task registered when a worker starts. */
export interface RepeatableTask {
  name: string;
  everyMs: number;
  data?: Record<string, unknown>;
}

export interface StartQueueWorkerOptions<T> {
  /** Queue name; ignored when `queue` is supplied. */
  name: string;
  connection: RedisOptions;
  processor: Processor<T>;
  logger: Logger;
  concurrency?: number;
  repeatables?: ReadonlyArray<RepeatableTask>;
  /**
   * Reuse an existing queue, for example one the service also enqueues to.
   * The queue is then owned by the caller and left open on shutdown.
   */
  queue?: Queue<T>;
}

export interface RunningQueueWorker {
  close: () => Promise<void>;
}

export interface StartWorkersOptions {
  /** From `RUN_WORKERS`; false keeps a replica serving without background work. */
  enabled: boolean;
  /** Service name used in the failure log. */
  name: string;
  logger: Logger;
}

/**
 * Starts a service's background workers unless they are disabled.
 *
 * Worker startup is best effort: a broken queue must not stop the subgraph from
 * serving reads. Readiness probes and the failure log surface the degradation.
 */
export async function startWorkersIfEnabled<T>(
  options: StartWorkersOptions,
  start: () => Promise<T>,
): Promise<T | null> {
  if (!options.enabled) return null;
  try {
    return await start();
  } catch (error) {
    options.logger.error({ err: error }, `could not start ${options.name} workers`);
    return null;
  }
}

/**
 * Starts a worker and registers its repeatable tasks.
 *
 * Owns the queue it creates; a supplied `queue` stays open so the caller can
 * keep enqueuing during shutdown.
 */
export async function startQueueWorker<T = unknown>(
  options: StartQueueWorkerOptions<T>,
): Promise<RunningQueueWorker> {
  const queue = options.queue ?? createQueue<T>(options.name, options.connection);
  const ownsQueue = options.queue === undefined;
  const worker = createWorker({
    name: queue.name,
    connection: options.connection,
    logger: options.logger,
    concurrency: options.concurrency,
    processor: options.processor,
  });

  for (const repeatable of options.repeatables ?? []) {
    await scheduleRepeatableJob(queue, repeatable);
  }

  return {
    close: async () => {
      await worker.close();
      if (ownsQueue) await queue.close();
    },
  };
}

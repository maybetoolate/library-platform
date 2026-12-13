/**
 * BullMQ wiring for circulation background work.
 */
import type { Logger } from '@lib/core';
import { MINUTE_MS } from '@lib/core';
import {
  createQueue,
  createWorker,
  redisOptionsFromUrl,
  scheduleRepeatableJob,
} from '@lib/messaging';
import { CIRCULATION_QUEUE, TASK_DUE_SOON, TASK_HOLD_EXPIRY, TASK_OVERDUE } from './tasks.js';
import type { CirculationTasks } from './tasks.js';

export interface CirculationWorkersOptions {
  redisUrl: string;
  tasks: CirculationTasks;
  logger: Logger;
}

export interface CirculationWorkers {
  close: () => Promise<void>;
}

export async function startCirculationWorkers(
  options: CirculationWorkersOptions,
): Promise<CirculationWorkers> {
  const connection = redisOptionsFromUrl(options.redisUrl);
  const queue = createQueue(CIRCULATION_QUEUE, connection);
  const worker = createWorker({
    name: CIRCULATION_QUEUE,
    connection,
    logger: options.logger,
    concurrency: 2,
    processor: async (job) => {
      await options.tasks.run(job.name);
    },
  });

  // Repeatable jobs are deduplicated by name, so re-registering on boot is safe.
  await scheduleRepeatableJob(queue, { name: TASK_DUE_SOON, everyMs: 15 * MINUTE_MS });
  await scheduleRepeatableJob(queue, { name: TASK_OVERDUE, everyMs: 30 * MINUTE_MS });
  await scheduleRepeatableJob(queue, { name: TASK_HOLD_EXPIRY, everyMs: 5 * MINUTE_MS });

  return {
    close: async () => {
      await worker.close();
      await queue.close();
    },
  };
}

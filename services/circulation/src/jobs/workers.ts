/**
 * BullMQ wiring for circulation background work.
 */
import type { Logger } from '@lib/core';
import { MINUTE_MS } from '@lib/core';
import { redisOptionsFromUrl, startQueueWorker } from '@lib/messaging';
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
  return startQueueWorker({
    name: CIRCULATION_QUEUE,
    connection: redisOptionsFromUrl(options.redisUrl),
    logger: options.logger,
    concurrency: 2,
    processor: async (job) => {
      await options.tasks.run(job.name);
    },
    // Repeatable jobs are deduplicated by name, so re-registering on boot is safe.
    repeatables: [
      { name: TASK_DUE_SOON, everyMs: 15 * MINUTE_MS },
      { name: TASK_OVERDUE, everyMs: 30 * MINUTE_MS },
      { name: TASK_HOLD_EXPIRY, everyMs: 5 * MINUTE_MS },
    ],
  });
}

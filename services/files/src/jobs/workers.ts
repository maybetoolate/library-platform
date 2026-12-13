/**
 * BullMQ wiring for files maintenance.
 */
import type { Logger } from '@lib/core';
import { MINUTE_MS } from '@lib/core';
import {
  createQueue,
  createWorker,
  redisOptionsFromUrl,
  scheduleRepeatableJob,
} from '@lib/messaging';
import { FILES_QUEUE, TASK_UPLOAD_GC } from './tasks.js';
import type { FilesTasks } from './tasks.js';

export interface FilesWorkers {
  close: () => Promise<void>;
}

export async function startFilesWorkers(options: {
  redisUrl: string;
  tasks: FilesTasks;
  logger: Logger;
  gcIntervalMinutes: number;
}): Promise<FilesWorkers> {
  const connection = redisOptionsFromUrl(options.redisUrl);
  const queue = createQueue(FILES_QUEUE, connection);
  const worker = createWorker({
    name: FILES_QUEUE,
    connection,
    logger: options.logger,
    concurrency: 1,
    processor: async (job) => {
      await options.tasks.run(job.name);
    },
  });

  await scheduleRepeatableJob(queue, {
    name: TASK_UPLOAD_GC,
    everyMs: options.gcIntervalMinutes * MINUTE_MS,
  });

  return {
    close: async () => {
      await worker.close();
      await queue.close();
    },
  };
}

/**
 * BullMQ worker for notification delivery and retention cleanup.
 */
import type { Logger } from '@lib/core';
import { MINUTE_MS } from '@lib/core';
import { createWorker, redisOptionsFromUrl, scheduleRepeatableJob } from '@lib/messaging';
import type { DeliveryQueue } from './queue.js';
import type { NotificationsService } from '../service/notifications.service.js';

export const TASK_DELIVER = 'deliver-notification';
export const TASK_CLEANUP = 'notification-cleanup';
export const TASK_SWEEP = 'notification-sweep';

export interface NotificationWorkers {
  close: () => Promise<void>;
}

export async function startNotificationWorkers(options: {
  redisUrl: string;
  queue: DeliveryQueue;
  service: NotificationsService;
  logger: Logger;
  cleanupIntervalMs: number;
}): Promise<NotificationWorkers> {
  const connection = redisOptionsFromUrl(options.redisUrl);
  const worker = createWorker({
    name: options.queue.name,
    connection,
    logger: options.logger,
    concurrency: 10,
    processor: async (job) => {
      switch (job.name) {
        case TASK_DELIVER: {
          const notificationId = (job.data as { notificationId?: unknown }).notificationId;
          if (typeof notificationId !== 'string') {
            throw new Error('Delivery job is missing notificationId');
          }
          await options.service.deliver(notificationId);
          return;
        }
        case TASK_CLEANUP: {
          const deleted = await options.service.cleanup();
          options.logger.info({ deleted }, 'notification retention cleanup complete');
          return;
        }
        case TASK_SWEEP: {
          const queued = await options.service.requeueStale();
          if (queued > 0) {
            options.logger.info({ queued }, 'requeued stale pending notifications');
          }
          return;
        }
        default:
          options.logger.warn({ task: job.name }, 'unknown notification task');
      }
    },
  });

  await scheduleRepeatableJob(options.queue, {
    name: TASK_CLEANUP,
    everyMs: options.cleanupIntervalMs,
  });

  await scheduleRepeatableJob(options.queue, {
    name: TASK_SWEEP,
    everyMs: 10 * MINUTE_MS,
  });

  return {
    close: async () => {
      await worker.close();
    },
  };
}

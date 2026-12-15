/**
 * Notification queue creation and scheduling.
 *
 * Kept separate from the worker so the service can enqueue delivery jobs even
 * when this replica is not running workers (for example during a rolling
 * deploy or a read-only instance).
 */
import type { Queue } from 'bullmq';
import { createQueue, redisOptionsFromUrl } from '@lib/messaging';
import type { DeliveryScheduler } from '../service/notifications.service.js';

export type DeliveryQueue = Queue<{ notificationId?: string }>;

export const TASK_DELIVER = 'deliver-notification';

const NOTIFICATIONS_QUEUE = 'notifications';

export function createDeliveryQueue(redisUrl: string): DeliveryQueue {
  return createQueue<{ notificationId?: string }>(
    NOTIFICATIONS_QUEUE,
    redisOptionsFromUrl(redisUrl),
  );
}

/**
 * Scheduler adapter passed into the service. The deterministic job id makes
 * double-scheduling the same notification harmless.
 */
export function createDeliveryScheduler(queue: DeliveryQueue): DeliveryScheduler {
  return {
    async enqueue(notificationId: string): Promise<void> {
      await queue.add(
        TASK_DELIVER,
        { notificationId },
        {
          jobId: `deliver:${notificationId}`,
          attempts: 6,
          backoff: { type: 'exponential', delay: 5_000 },
        },
      );
    },
  };
}

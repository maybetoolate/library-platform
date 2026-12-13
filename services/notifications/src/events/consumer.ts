/**
 * Domain event consumer.
 *
 * Each supported event is persisted as a notification and scheduled for
 * delivery. Unknown events are acknowledged so a producer can add events
 * without breaking consumers (the contract is additive).
 */
import type { Logger } from '@lib/core';
import type { AnyDomainEvent } from '@lib/messaging';
import type { NotificationsService } from '../service/notifications.service.js';

export const NOTIFICATION_EVENTS_QUEUE = 'notifications.events';

export const NOTIFICATION_EVENT_PATTERNS = [
  'loan.created',
  'loan.due_soon',
  'loan.overdue',
  'loan.returned',
  'hold.ready',
  'hold.expired',
  'fine.created',
  'member.registered',
  'member.verification_requested',
];

export function createNotificationEventHandler(
  service: NotificationsService,
  logger: Logger,
): (event: AnyDomainEvent) => Promise<void> {
  return async (event: AnyDomainEvent): Promise<void> => {
    const notification = await service.createFromEvent(event);
    if (notification) {
      logger.debug(
        { event: event.name, notificationId: notification.id },
        'notification created from event',
      );
    }
  };
}

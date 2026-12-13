/**
 * Member projection consumer.
 *
 * RabbitMQ keeps the local snapshot close to the members service without a
 * synchronous dependency on every request. Delivery is at-least-once, so each
 * handler performs an idempotent upsert or update.
 */
import type { Logger } from '@lib/core';
import type { DomainEvent, DomainEventMap } from '@lib/messaging';
import type { MemberDirectory } from '../clients/member-directory.js';

export const MEMBER_EVENTS_QUEUE = 'circulation.members';

export function createMemberEventsHandler(
  directory: MemberDirectory,
  logger: Logger,
): (event: DomainEvent) => Promise<void> {
  return async (event: DomainEvent): Promise<void> => {
    switch (event.name) {
      case 'member.registered': {
        const payload = event.payload as DomainEventMap['member.registered'];
        await directory.onRegistered(payload);
        logger.debug({ memberId: payload.memberId }, 'member snapshot created from event');
        return;
      }
      case 'member.updated': {
        const payload = event.payload as DomainEventMap['member.updated'];
        await directory.onUpdated(payload);
        logger.debug({ memberId: payload.memberId }, 'member snapshot updated from event');
        return;
      }
      case 'member.status_changed': {
        const payload = event.payload as DomainEventMap['member.status_changed'];
        await directory.onStatusChanged(payload.memberId, payload.status);
        logger.debug(
          { memberId: payload.memberId, status: payload.status },
          'member status projected from event',
        );
        return;
      }
      default:
        logger.debug({ event: event.name }, 'ignored non-member event');
    }
  };
}

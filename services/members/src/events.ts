/**
 * Member domain events published by this service.
 *
 * Publication is best effort: an event bus outage must not roll back a
 * successful registration. Consumers (circulation, notifications) treat these
 * events as notifications and can recover from missed messages.
 */
import type { DomainEventMap } from '@lib/messaging';
import { BestEffortPublisher, type EventBus } from '@lib/messaging';
import type { Logger } from '@lib/core';
import type { AccountRow, MemberRow } from './db/schema.js';

export class MembersEventPublisher extends BestEffortPublisher {
  constructor(bus: EventBus, logger: Logger) {
    super(bus, logger, 'member');
  }

  async memberRegistered(account: AccountRow, member: MemberRow): Promise<void> {
    await this.publish('member.registered', {
      memberId: member.id,
      email: account.email,
      displayName: account.displayName,
      membershipNumber: member.membershipNumber,
      tier: member.tier,
    });
  }

  async memberUpdated(account: AccountRow, member: MemberRow): Promise<void> {
    await this.publish('member.updated', {
      memberId: member.id,
      email: account.email,
      displayName: account.displayName,
      tier: member.tier,
      maxActiveLoans: member.maxActiveLoans,
      maxHolds: member.maxHolds,
    });
  }

  async verificationRequested(
    account: AccountRow,
    verificationUrl: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.publish('member.verification_requested', {
      memberId: account.id,
      email: account.email,
      displayName: account.displayName,
      verificationUrl,
      expiresAt: expiresAt.toISOString(),
    });
  }

  async memberErased(memberId: string): Promise<void> {
    await this.publish('member.erased', { memberId });
  }

  async statusChanged(memberId: string, status: string, reason?: string): Promise<void> {
    await this.publish('member.status_changed', {
      memberId,
      status: status as DomainEventMap['member.status_changed']['status'],
      ...(reason ? { reason } : {}),
    });
  }
}

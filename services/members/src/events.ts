/**
 * Member domain events published by this service.
 *
 * Publication is best effort: an event bus outage must not roll back a
 * successful registration. Consumers (circulation, notifications) treat these
 * events as notifications and can recover from missed messages.
 */
import type { MembershipStatus } from '@lib/messaging';
import { BestEffortPublisher, type EventBus } from '@lib/messaging';
import type { Logger } from '@lib/core';
import type { AccountRow, MemberRow } from './db/schema.js';

/** Contact fields every member-facing event carries. */
function accountContact(account: AccountRow, memberId: string) {
  return { memberId, email: account.email, displayName: account.displayName };
}

export class MembersEventPublisher extends BestEffortPublisher {
  constructor(bus: EventBus, logger: Logger) {
    super(bus, logger, 'member');
  }

  async memberRegistered(account: AccountRow, member: MemberRow): Promise<void> {
    await this.publish('member.registered', {
      ...accountContact(account, member.id),
      membershipNumber: member.membershipNumber,
      tier: member.tier,
    });
  }

  async memberUpdated(account: AccountRow, member: MemberRow): Promise<void> {
    await this.publish('member.updated', {
      ...accountContact(account, member.id),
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
      ...accountContact(account, account.id),
      verificationUrl,
      expiresAt: expiresAt.toISOString(),
    });
  }

  async memberErased(memberId: string): Promise<void> {
    await this.publish('member.erased', { memberId });
  }

  async statusChanged(memberId: string, status: MembershipStatus, reason?: string): Promise<void> {
    await this.publish('member.status_changed', {
      memberId,
      status,
      ...(reason ? { reason } : {}),
    });
  }
}

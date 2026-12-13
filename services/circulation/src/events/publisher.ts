/**
 * Circulation domain events.
 *
 * Publication is best effort: the loan transaction has already committed, so a
 * broker outage must not turn a successful checkout into a client error.
 * Consumers (notifications) treat events as at-least-once notifications.
 */
import type { Logger } from '@lib/core';
import type { DomainEventMap, EventBus, EventName } from '@lib/messaging';
import type { CopyRow, FineRow, HoldRow, LoanRow, MemberSnapshotRow } from '../db/schema.js';

export class CirculationEventPublisher {
  constructor(
    private readonly bus: EventBus,
    private readonly logger: Logger,
  ) {}

  private async publish<K extends EventName>(name: K, payload: DomainEventMap[K]): Promise<void> {
    try {
      await this.bus.publish(name, payload);
    } catch (error) {
      this.logger.error({ err: error, event: name }, 'failed to publish circulation event');
    }
  }

  async loanCreated(
    loan: LoanRow,
    copy: CopyRow,
    member: MemberSnapshotRow,
    bookTitle: string,
  ): Promise<void> {
    await this.publish('loan.created', {
      loanId: loan.id,
      memberId: loan.memberId,
      memberEmail: member.email,
      memberName: member.displayName,
      bookId: loan.bookId,
      bookTitle,
      copyBarcode: copy.barcode,
      borrowedAt: loan.borrowedAt.toISOString(),
      dueAt: loan.dueAt.toISOString(),
    });
  }

  async loanRenewed(loan: LoanRow, bookTitle: string): Promise<void> {
    await this.publish('loan.renewed', {
      loanId: loan.id,
      memberId: loan.memberId,
      bookTitle,
      dueAt: loan.dueAt.toISOString(),
      renewedCount: loan.renewedCount,
    });
  }

  async loanReturned(
    loan: LoanRow,
    member: MemberSnapshotRow,
    bookTitle: string,
    lateDays: number,
    fineCents: number,
  ): Promise<void> {
    await this.publish('loan.returned', {
      loanId: loan.id,
      memberId: loan.memberId,
      memberEmail: member.email,
      memberName: member.displayName,
      bookTitle,
      returnedAt: (loan.returnedAt ?? new Date()).toISOString(),
      lateDays,
      fineCents,
    });
  }

  async loanDueSoon(
    loan: LoanRow,
    member: MemberSnapshotRow,
    bookTitle: string,
    daysRemaining: number,
  ): Promise<void> {
    await this.publish('loan.due_soon', {
      loanId: loan.id,
      memberId: loan.memberId,
      memberEmail: member.email,
      memberName: member.displayName,
      bookTitle,
      dueAt: loan.dueAt.toISOString(),
      daysRemaining,
    });
  }

  async loanOverdue(
    loan: LoanRow,
    member: MemberSnapshotRow,
    bookTitle: string,
    daysOverdue: number,
  ): Promise<void> {
    await this.publish('loan.overdue', {
      loanId: loan.id,
      memberId: loan.memberId,
      memberEmail: member.email,
      memberName: member.displayName,
      bookTitle,
      dueAt: loan.dueAt.toISOString(),
      daysOverdue,
    });
  }

  async holdReady(hold: HoldRow, member: MemberSnapshotRow, bookTitle: string): Promise<void> {
    await this.publish('hold.ready', {
      holdId: hold.id,
      memberId: hold.memberId,
      memberEmail: member.email,
      memberName: member.displayName,
      bookTitle,
      expiresAt: (hold.expiresAt ?? new Date()).toISOString(),
    });
  }

  async holdExpired(hold: HoldRow, member: MemberSnapshotRow, bookTitle: string): Promise<void> {
    await this.publish('hold.expired', {
      holdId: hold.id,
      memberId: hold.memberId,
      memberEmail: member.email,
      memberName: member.displayName,
      bookTitle,
    });
  }

  async fineCreated(fine: FineRow, member: MemberSnapshotRow): Promise<void> {
    await this.publish('fine.created', {
      fineId: fine.id,
      memberId: fine.memberId,
      memberEmail: member.email,
      memberName: member.displayName,
      amountCents: fine.amountCents,
      reason: fine.reason,
    });
  }
}

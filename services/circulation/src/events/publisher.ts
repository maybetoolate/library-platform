/**
 * Circulation domain events.
 *
 * Publication is best effort: the loan transaction has already committed, so a
 * broker outage must not turn a successful checkout into a client error.
 * Consumers (notifications) treat events as at-least-once notifications.
 */
import type { Logger } from '@lib/core';
import { BestEffortPublisher, type EventBus, type MemberContact } from '@lib/messaging';
import type { CopyRow, FineRow, HoldRow, LoanRow, MemberSnapshotRow } from '../db/schema.js';

/** Contact details every member-facing event carries. */
function memberContact(memberId: string, member: MemberSnapshotRow): MemberContact {
  return { memberId, memberEmail: member.email, memberName: member.displayName };
}

export class CirculationEventPublisher extends BestEffortPublisher {
  constructor(bus: EventBus, logger: Logger) {
    super(bus, logger, 'circulation');
  }

  async loanCreated(
    loan: LoanRow,
    copy: CopyRow,
    member: MemberSnapshotRow,
    bookTitle: string,
  ): Promise<void> {
    await this.publish('loan.created', {
      loanId: loan.id,
      ...memberContact(loan.memberId, member),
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
      ...memberContact(loan.memberId, member),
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
      ...memberContact(loan.memberId, member),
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
      ...memberContact(loan.memberId, member),
      bookTitle,
      dueAt: loan.dueAt.toISOString(),
      daysOverdue,
    });
  }

  async holdReady(hold: HoldRow, member: MemberSnapshotRow, bookTitle: string): Promise<void> {
    await this.publish('hold.ready', {
      holdId: hold.id,
      ...memberContact(hold.memberId, member),
      bookTitle,
      expiresAt: (hold.expiresAt ?? new Date()).toISOString(),
    });
  }

  async holdExpired(hold: HoldRow, member: MemberSnapshotRow, bookTitle: string): Promise<void> {
    await this.publish('hold.expired', {
      holdId: hold.id,
      ...memberContact(hold.memberId, member),
      bookTitle,
    });
  }

  async fineCreated(fine: FineRow, member: MemberSnapshotRow): Promise<void> {
    await this.publish('fine.created', {
      fineId: fine.id,
      ...memberContact(fine.memberId, member),
      amountCents: fine.amountCents,
      reason: fine.reason,
    });
  }
}

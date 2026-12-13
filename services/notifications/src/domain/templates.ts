/**
 * Notification templates.
 *
 * Templates are pure functions over domain events so wording can be tested
 * without a database or broker. Every draft carries structured `data` as well,
 * allowing web clients to render localized messages instead of the text body.
 */
import type { DomainEvent, DomainEventMap } from '@lib/messaging';

export type NotificationCategory = 'loan' | 'hold' | 'fine' | 'account' | 'system';

export interface NotificationDraft {
  recipientAccountId: string;
  recipientEmail: string;
  recipientName: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${DATE_FORMAT.format(date)} UTC`;
}

export function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function days(count: number): string {
  return `${count} day${count === 1 ? '' : 's'}`;
}

/** Maps an event type to the preferences bucket that can mute it. */
export function categoryForType(type: string): NotificationCategory {
  if (type.startsWith('loan.')) return 'loan';
  if (type.startsWith('hold.')) return 'hold';
  if (type.startsWith('fine.')) return 'fine';
  if (type.startsWith('member.')) return 'account';
  return 'system';
}

export function buildNotification(event: DomainEvent): NotificationDraft | null {
  switch (event.name) {
    case 'loan.created': {
      const payload = event.payload as DomainEventMap['loan.created'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.memberEmail,
        recipientName: payload.memberName,
        type: event.name,
        title: `Checked out: ${payload.bookTitle}`,
        body: `You borrowed “${payload.bookTitle}” (copy ${payload.copyBarcode}) on ${formatDate(
          payload.borrowedAt,
        )}. It is due on ${formatDate(payload.dueAt)}.`,
        data: { loanId: payload.loanId, bookId: payload.bookId, dueAt: payload.dueAt },
      };
    }

    case 'loan.due_soon': {
      const payload = event.payload as DomainEventMap['loan.due_soon'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.memberEmail,
        recipientName: payload.memberName,
        type: event.name,
        title: `Due soon: ${payload.bookTitle}`,
        body: `“${payload.bookTitle}” is due on ${formatDate(payload.dueAt)} (${days(
          payload.daysRemaining,
        )} remaining). Renew it if you need more time.`,
        data: { loanId: payload.loanId, dueAt: payload.dueAt },
      };
    }

    case 'loan.overdue': {
      const payload = event.payload as DomainEventMap['loan.overdue'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.memberEmail,
        recipientName: payload.memberName,
        type: event.name,
        title: `Overdue: ${payload.bookTitle}`,
        body: `“${payload.bookTitle}” was due on ${formatDate(payload.dueAt)} and is now ${days(
          payload.daysOverdue,
        )} overdue. A daily fine applies until it is returned.`,
        data: { loanId: payload.loanId, dueAt: payload.dueAt },
      };
    }

    case 'loan.returned': {
      const payload = event.payload as DomainEventMap['loan.returned'];
      const fine =
        payload.fineCents > 0
          ? ` A late fee of ${formatMoney(payload.fineCents)} was assessed.`
          : ' No late fee was assessed.';
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.memberEmail,
        recipientName: payload.memberName,
        type: event.name,
        title: `Returned: ${payload.bookTitle}`,
        body: `“${payload.bookTitle}” was returned on ${formatDate(payload.returnedAt)}.${fine}`,
        data: {
          loanId: payload.loanId,
          lateDays: payload.lateDays,
          fineCents: payload.fineCents,
        },
      };
    }

    case 'hold.ready': {
      const payload = event.payload as DomainEventMap['hold.ready'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.memberEmail,
        recipientName: payload.memberName,
        type: event.name,
        title: `Ready for pickup: ${payload.bookTitle}`,
        body: `“${payload.bookTitle}” is waiting for you. Collect it before ${formatDate(
          payload.expiresAt,
        )} or the hold will expire.`,
        data: { holdId: payload.holdId, expiresAt: payload.expiresAt },
      };
    }

    case 'hold.expired': {
      const payload = event.payload as DomainEventMap['hold.expired'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.memberEmail,
        recipientName: payload.memberName,
        type: event.name,
        title: `Hold expired: ${payload.bookTitle}`,
        body: `Your hold on “${payload.bookTitle}” expired because it was not collected in time. You can place a new hold at any time.`,
        data: { holdId: payload.holdId },
      };
    }

    case 'fine.created': {
      const payload = event.payload as DomainEventMap['fine.created'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.memberEmail,
        recipientName: payload.memberName,
        type: event.name,
        title: `Fine assessed: ${formatMoney(payload.amountCents)}`,
        body: `A fine of ${formatMoney(payload.amountCents)} was assessed (${payload.reason.replaceAll(
          '_',
          ' ',
        )}). Pay or ask staff to waive it to keep borrowing.`,
        data: { fineId: payload.fineId, amountCents: payload.amountCents, reason: payload.reason },
      };
    }

    case 'member.registered': {
      const payload = event.payload as DomainEventMap['member.registered'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.email,
        recipientName: payload.displayName,
        type: event.name,
        title: 'Welcome to the library',
        body: `Welcome, ${payload.displayName}! Your membership number is ${payload.membershipNumber}. You can now borrow books and place holds.`,
        data: { membershipNumber: payload.membershipNumber, tier: payload.tier },
      };
    }

    case 'member.verification_requested': {
      const payload = event.payload as DomainEventMap['member.verification_requested'];
      return {
        recipientAccountId: payload.memberId,
        recipientEmail: payload.email,
        recipientName: payload.displayName,
        type: event.name,
        title: 'Verify your email address',
        body: `Welcome, ${payload.displayName}! Confirm your email address to finish setting up your library account: ${payload.verificationUrl} (valid until ${formatDate(payload.expiresAt)}).`,
        data: { verificationUrl: payload.verificationUrl, expiresAt: payload.expiresAt },
      };
    }

    // Internal events do not produce member-facing notifications.
    case 'member.updated':
    case 'member.status_changed':
    case 'member.erased':
    case 'loan.renewed':
    case 'file.ready':
    case 'file.upload_expired':
      return null;

    default:
      return null;
  }
}

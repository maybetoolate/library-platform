import { describe, expect, it } from 'vitest';
import { createDomainEvent } from '@lib/messaging';
import { buildNotification, categoryForType, formatDate, formatMoney } from './templates.js';

describe('notification templates', () => {
  it('formats money and dates deterministically', () => {
    expect(formatMoney(125)).toBe('$1.25');
    expect(formatMoney(0)).toBe('$0.00');
    expect(formatDate('2026-01-15T10:30:00.000Z')).toContain('2026');
  });

  it('categorises event types for preferences', () => {
    expect(categoryForType('loan.due_soon')).toBe('loan');
    expect(categoryForType('hold.ready')).toBe('hold');
    expect(categoryForType('fine.created')).toBe('fine');
    expect(categoryForType('member.registered')).toBe('account');
    expect(categoryForType('file.ready')).toBe('system');
  });

  it('renders a due-soon reminder', () => {
    const event = createDomainEvent('circulation', 'loan.due_soon', {
      loanId: 'loan-1',
      memberId: 'member-1',
      memberEmail: 'reader@example.com',
      memberName: 'Reader',
      bookTitle: 'Dune',
      dueAt: '2026-02-01T12:00:00.000Z',
      daysRemaining: 2,
    });

    const draft = buildNotification(event);
    expect(draft).not.toBeNull();
    expect(draft?.recipientAccountId).toBe('member-1');
    expect(draft?.title).toBe('Due soon: Dune');
    expect(draft?.body).toContain('2 days remaining');
    expect(draft?.type).toBe('loan.due_soon');
  });

  it('mentions the assessed fine on a late return', () => {
    const event = createDomainEvent('circulation', 'loan.returned', {
      loanId: 'loan-2',
      memberId: 'member-2',
      memberEmail: 'late@example.com',
      memberName: 'Late Reader',
      bookTitle: 'Ulysses',
      returnedAt: '2026-02-10T12:00:00.000Z',
      lateDays: 3,
      fineCents: 75,
    });

    const draft = buildNotification(event);
    expect(draft?.body).toContain('$0.75');
  });

  it('renders a welcome message and ignores internal events', () => {
    const welcome = createDomainEvent('members', 'member.registered', {
      memberId: 'member-3',
      email: 'new@example.com',
      displayName: 'New Reader',
      membershipNumber: 'LIB-0003',
      tier: 'basic',
    });
    expect(buildNotification(welcome)?.title).toBe('Welcome to the library');

    const internal = createDomainEvent('files', 'file.upload_expired', { fileId: 'file-1' });
    expect(buildNotification(internal)).toBeNull();
  });
});

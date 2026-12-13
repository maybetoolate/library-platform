import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@lib/core';
import {
  addDays,
  calculateDueDate,
  calculateFineCents,
  calculateLateDays,
  daysUntil,
  evaluateRenewal,
  isOverdue,
} from './rules.js';

describe('circulation rules', () => {
  it('adds days without mutating the input', () => {
    const start = new Date('2026-01-01T10:00:00Z');
    expect(addDays(start, 2).toISOString()).toBe('2026-01-03T10:00:00.000Z');
    expect(start.toISOString()).toBe('2026-01-01T10:00:00.000Z');
  });

  it('calculates the due date from the loan period', () => {
    const due = calculateDueDate(new Date('2026-01-01T00:00:00Z'), 14);
    expect(due.toISOString()).toBe('2026-01-15T00:00:00.000Z');
  });

  it('rounds late days up and never returns a negative value', () => {
    const due = new Date('2026-01-15T00:00:00Z');
    expect(calculateLateDays(due, new Date(due.getTime() - DAY_MS))).toBe(0);
    expect(calculateLateDays(due, new Date(due.getTime() + 1))).toBe(1);
    expect(calculateLateDays(due, new Date(due.getTime() + DAY_MS))).toBe(1);
    expect(calculateLateDays(due, new Date(due.getTime() + DAY_MS + 1))).toBe(2);
  });

  it('computes fines from late days', () => {
    expect(calculateFineCents(0, 25)).toBe(0);
    expect(calculateFineCents(3, 25)).toBe(75);
    expect(calculateFineCents(2, 0)).toBe(0);
  });

  it('reports overdue state and remaining days', () => {
    const now = new Date('2026-01-10T00:00:00Z');
    expect(isOverdue(new Date('2026-01-09T23:59:00Z'), now)).toBe(true);
    expect(isOverdue(new Date('2026-01-11T00:00:00Z'), now)).toBe(false);
    expect(daysUntil(new Date('2026-01-13T00:00:00Z'), now)).toBe(3);
    expect(daysUntil(new Date('2026-01-09T00:00:00Z'), now)).toBe(-1);
  });

  describe('renewal policy', () => {
    const base = {
      status: 'active' as const,
      dueAt: new Date('2026-01-15T00:00:00Z'),
      renewedCount: 0,
      maxRenewals: 2,
      hasOutstandingHolds: false,
      loanPeriodDays: 14,
    };

    it('extends from the current due date', () => {
      const decision = evaluateRenewal(base);
      expect(decision).toEqual({
        allowed: true,
        newDueAt: new Date('2026-01-29T00:00:00Z'),
      });
    });

    it('blocks overdue loans', () => {
      expect(evaluateRenewal({ ...base, status: 'overdue' })).toEqual({
        allowed: false,
        reason: 'overdue',
      });
    });

    it('blocks when the renewal limit is reached', () => {
      expect(evaluateRenewal({ ...base, renewedCount: 2 })).toEqual({
        allowed: false,
        reason: 'max_renewals_reached',
      });
    });

    it('blocks when another member is waiting', () => {
      expect(evaluateRenewal({ ...base, hasOutstandingHolds: true })).toEqual({
        allowed: false,
        reason: 'outstanding_holds',
      });
    });

    it('blocks returned loans', () => {
      expect(evaluateRenewal({ ...base, status: 'returned' })).toEqual({
        allowed: false,
        reason: 'not_active',
      });
    });
  });
});

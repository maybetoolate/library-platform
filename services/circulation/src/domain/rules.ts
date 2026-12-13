/**
 * Pure circulation policy.
 *
 * These functions hold the borrowing rules that do not need I/O. Keeping them
 * pure makes the policy unit-testable and prevents date arithmetic from being
 * duplicated across resolvers, jobs and the domain service.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1_000;

/** Adds whole days to a date without mutating the input. */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

/** Due date for a loan that starts now (or at `borrowedAt`). */
export function calculateDueDate(borrowedAt: Date, loanPeriodDays: number): Date {
  return addDays(borrowedAt, loanPeriodDays);
}

/** Whole days late, rounded up; 0 when on time. */
export function calculateLateDays(dueAt: Date, returnedAt: Date): number {
  const diff = returnedAt.getTime() - dueAt.getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / MS_PER_DAY);
}

/** Fine amount in cents for a number of late days. */
export function calculateFineCents(lateDays: number, dailyFineCents: number): number {
  if (lateDays <= 0 || dailyFineCents <= 0) return 0;
  return lateDays * dailyFineCents;
}

/** Days remaining until the due date, rounded up (negative when overdue). */
export function daysUntil(dueAt: Date, now: Date): number {
  return Math.ceil((dueAt.getTime() - now.getTime()) / MS_PER_DAY);
}

export function isOverdue(dueAt: Date, now: Date): boolean {
  return dueAt.getTime() < now.getTime();
}

export type RenewalBlockReason =
  | 'not_active'
  | 'overdue'
  | 'max_renewals_reached'
  | 'outstanding_holds';

export type RenewalDecision =
  | { allowed: true; newDueAt: Date }
  | { allowed: false; reason: RenewalBlockReason };

export interface RenewalEvaluationInput {
  status: 'active' | 'returned' | 'overdue';
  dueAt: Date;
  renewedCount: number;
  maxRenewals: number;
  /** True when another member is waiting (pending or ready hold). */
  hasOutstandingHolds: boolean;
  loanPeriodDays: number;
}

/**
 * Evaluates whether a loan can be renewed.
 *
 * Renewals extend from the current due date (not from today) so a member can
 * never "bank" time by renewing early, and overdue loans must be returned first.
 */
export function evaluateRenewal(input: RenewalEvaluationInput): RenewalDecision {
  if (input.status === 'returned') return { allowed: false, reason: 'not_active' };
  if (input.status === 'overdue') return { allowed: false, reason: 'overdue' };
  if (input.renewedCount >= input.maxRenewals) {
    return { allowed: false, reason: 'max_renewals_reached' };
  }
  if (input.hasOutstandingHolds) {
    return { allowed: false, reason: 'outstanding_holds' };
  }
  return { allowed: true, newDueAt: addDays(input.dueAt, input.loanPeriodDays) };
}

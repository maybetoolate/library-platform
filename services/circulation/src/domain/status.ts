/**
 * Status groups shared by circulation SQL and views.
 *
 * A loan is "open" until it is returned; a hold is "open" while it still
 * occupies one of the member's hold slots. Naming the groups keeps repository
 * filters, scans and entitlement checks from drifting apart if a status is
 * added to either enum.
 */
import type { HoldStatus, LoanStatus } from '../db/schema.js';

/** Statuses that still occupy an active loan slot. */
export const OPEN_LOAN_STATUSES = ['active', 'overdue'] as const satisfies readonly LoanStatus[];

/** Statuses that still occupy an active hold slot. */
export const OPEN_HOLD_STATUSES = ['pending', 'ready'] as const satisfies readonly HoldStatus[];

/**
 * Enum translation for the circulation subgraph.
 *
 * The GraphQL API uses upper-case enum values while PostgreSQL uses
 * lower-case ones. Keeping both directions here means a new enum value fails to
 * compile until it is mapped, instead of silently falling back at runtime.
 */
import type {
  CopyCondition,
  CopyStatus,
  FineReason,
  FineStatus,
  HoldStatus,
  LoanStatus,
} from '../../db/schema.js';
import type {
  GqlCopyCondition,
  GqlCopyStatus,
  GqlFineReason,
  GqlFineStatus,
  GqlHoldStatus,
  GqlLoanStatus,
} from '../../generated/graphql.js';
import { enumKeys } from '@lib/core';

export const COPY_STATUS_FROM_GRAPHQL = {
  AVAILABLE: 'available',
  ON_LOAN: 'on_loan',
  RESERVED: 'reserved',
  LOST: 'lost',
  DAMAGED: 'damaged',
} satisfies Record<GqlCopyStatus, CopyStatus>;

export const COPY_STATUS_TO_GRAPHQL = {
  available: 'AVAILABLE',
  on_loan: 'ON_LOAN',
  reserved: 'RESERVED',
  lost: 'LOST',
  damaged: 'DAMAGED',
} satisfies Record<CopyStatus, GqlCopyStatus>;

export const COPY_CONDITION_FROM_GRAPHQL = {
  NEW: 'new',
  GOOD: 'good',
  FAIR: 'fair',
  POOR: 'poor',
} satisfies Record<GqlCopyCondition, CopyCondition>;

export const COPY_CONDITION_TO_GRAPHQL = {
  new: 'NEW',
  good: 'GOOD',
  fair: 'FAIR',
  poor: 'POOR',
} satisfies Record<CopyCondition, GqlCopyCondition>;

/** GraphQL copy names, used by input validation. */
export const GRAPHQL_COPY_CONDITIONS = enumKeys(COPY_CONDITION_FROM_GRAPHQL);
export const GRAPHQL_COPY_STATUSES = enumKeys(COPY_STATUS_FROM_GRAPHQL);

export const LOAN_STATUS_FROM_GRAPHQL = {
  ACTIVE: 'active',
  RETURNED: 'returned',
  OVERDUE: 'overdue',
} satisfies Record<GqlLoanStatus, LoanStatus>;

export const LOAN_STATUS_TO_GRAPHQL = {
  active: 'ACTIVE',
  returned: 'RETURNED',
  overdue: 'OVERDUE',
} satisfies Record<LoanStatus, GqlLoanStatus>;

export const HOLD_STATUS_FROM_GRAPHQL = {
  PENDING: 'pending',
  READY: 'ready',
  FULFILLED: 'fulfilled',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
} satisfies Record<GqlHoldStatus, HoldStatus>;

export const HOLD_STATUS_TO_GRAPHQL = {
  pending: 'PENDING',
  ready: 'READY',
  fulfilled: 'FULFILLED',
  cancelled: 'CANCELLED',
  expired: 'EXPIRED',
} satisfies Record<HoldStatus, GqlHoldStatus>;

export const FINE_STATUS_FROM_GRAPHQL = {
  UNPAID: 'unpaid',
  PAID: 'paid',
  WAIVED: 'waived',
} satisfies Record<GqlFineStatus, FineStatus>;

export const FINE_STATUS_TO_GRAPHQL = {
  unpaid: 'UNPAID',
  paid: 'PAID',
  waived: 'WAIVED',
} satisfies Record<FineStatus, GqlFineStatus>;

export const FINE_REASON_TO_GRAPHQL = {
  late_return: 'LATE_RETURN',
  damage: 'DAMAGE',
  lost_book: 'LOST_BOOK',
} satisfies Record<FineReason, GqlFineReason>;

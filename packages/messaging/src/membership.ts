/**
 * Default membership entitlements.
 *
 * The members service owns the policy: limits are copied onto the member row at
 * creation so later policy changes do not alter existing members. It publishes
 * the effective values on `member.updated`; circulation only needs the defaults
 * to project `member.registered`, which carries the tier but not the limits.
 */
import type { MembershipTier } from './events.js';

export interface MembershipLimits {
  maxActiveLoans: number;
  maxHolds: number;
}

export const DEFAULT_MEMBERSHIP_LIMITS = {
  basic: { maxActiveLoans: 5, maxHolds: 3 },
  student: { maxActiveLoans: 10, maxHolds: 5 },
  premium: { maxActiveLoans: 20, maxHolds: 10 },
} satisfies Record<MembershipTier, MembershipLimits>;

export function defaultLimitsForTier(tier: MembershipTier): MembershipLimits {
  return DEFAULT_MEMBERSHIP_LIMITS[tier];
}

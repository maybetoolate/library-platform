/**
 * Membership tiers define borrowing entitlements.
 *
 * Limits are copied onto the member row at creation time so changing the policy
 * does not silently alter existing members; staff can override per member.
 */
import type { MembershipTier } from '../db/schema.js';

export interface MemberLimits {
  maxActiveLoans: number;
  maxHolds: number;
}

export const TIER_LIMITS: Record<MembershipTier, MemberLimits> = {
  basic: { maxActiveLoans: 5, maxHolds: 3 },
  student: { maxActiveLoans: 10, maxHolds: 5 },
  premium: { maxActiveLoans: 20, maxHolds: 10 },
};

export function limitsForTier(tier: MembershipTier): MemberLimits {
  return TIER_LIMITS[tier];
}

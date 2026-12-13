/**
 * Membership tiers define borrowing entitlements.
 *
 * The defaults live in `@lib/messaging` because circulation also projects the
 * `member.registered` event, which carries a tier but not the limits.
 */
import type { MembershipLimits } from '@lib/messaging';
import { DEFAULT_MEMBERSHIP_LIMITS } from '@lib/messaging';
import type { MembershipTier } from '../db/schema.js';

export type MemberLimits = MembershipLimits;

export const TIER_LIMITS: Record<MembershipTier, MemberLimits> = DEFAULT_MEMBERSHIP_LIMITS;

export function limitsForTier(tier: MembershipTier): MemberLimits {
  return TIER_LIMITS[tier];
}

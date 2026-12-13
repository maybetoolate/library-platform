import { describe, expect, it } from 'vitest';
import { DEFAULT_MEMBERSHIP_LIMITS, defaultLimitsForTier } from './membership.js';

describe('membership limits', () => {
  it('defines the documented defaults for every tier', () => {
    expect(DEFAULT_MEMBERSHIP_LIMITS).toEqual({
      basic: { maxActiveLoans: 5, maxHolds: 3 },
      student: { maxActiveLoans: 10, maxHolds: 5 },
      premium: { maxActiveLoans: 20, maxHolds: 10 },
    });
  });

  it('resolves limits by tier', () => {
    expect(defaultLimitsForTier('student')).toEqual({ maxActiveLoans: 10, maxHolds: 5 });
  });
});

import { describe, expect, it } from 'vitest';
import { generateMembershipNumber } from './membership-number.js';

describe('generateMembershipNumber', () => {
  it('follows the documented format', () => {
    const number = generateMembershipNumber(new Date('2026-01-01T00:00:00Z'));
    expect(number).toMatch(/^LIB-2026-[A-HJ-NP-Z2-9]{6}$/);
  });

  it('generates distinct values', () => {
    const values = new Set(Array.from({ length: 500 }, () => generateMembershipNumber()));
    expect(values.size).toBe(500);
  });
});

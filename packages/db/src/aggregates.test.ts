import { describe, expect, it } from 'vitest';
import { numericValue } from './aggregates.js';

describe('numericValue', () => {
  it('converts the string form PostgreSQL returns for aggregates', () => {
    expect(numericValue({ value: '42' })).toBe(42);
  });

  it('passes numbers through', () => {
    expect(numericValue({ value: 7 })).toBe(7);
  });

  it('treats a missing or null aggregate as zero', () => {
    expect(numericValue({ value: null })).toBe(0);
    expect(numericValue(undefined)).toBe(0);
  });
});

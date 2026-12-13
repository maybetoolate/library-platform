import { describe, expect, it } from 'vitest';
import { requireRow } from './mutations.js';

describe('requireRow', () => {
  it('returns the row when present', () => {
    expect(requireRow({ id: 'row-1' }, 'Widget insert')).toEqual({ id: 'row-1' });
  });

  it('throws the operation name when the write returned nothing', () => {
    expect(() => requireRow(undefined, 'Widget insert')).toThrow('Widget insert returned no row');
    expect(() => requireRow(null, 'Widget update')).toThrow('Widget update returned no row');
  });
});

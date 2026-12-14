import { describe, expect, it } from 'vitest';
import { defined, requireRow } from './mutations.js';

describe('requireRow', () => {
  it('returns the row when present', () => {
    expect(requireRow({ id: 'row-1' }, 'Widget insert')).toEqual({ id: 'row-1' });
  });

  it('throws the operation name when the write returned nothing', () => {
    expect(() => requireRow(undefined, 'Widget insert')).toThrow('Widget insert returned no row');
    expect(() => requireRow(null, 'Widget update')).toThrow('Widget update returned no row');
  });
});

describe('defined', () => {
  it('drops absent fields', () => {
    expect(defined({ name: 'Ada', bio: undefined })).toEqual({ name: 'Ada' });
  });

  it('keeps explicit nulls so updates can clear a column', () => {
    expect(defined({ name: undefined, bio: null })).toEqual({ bio: null });
  });

  it('keeps falsy values', () => {
    expect(defined({ title: '', publishedYear: 0, active: false })).toEqual({
      title: '',
      publishedYear: 0,
      active: false,
    });
  });
});

import { describe, expect, it } from 'vitest';
import { defined } from './patch.js';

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

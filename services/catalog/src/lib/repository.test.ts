import { describe, expect, it } from 'vitest';
import { firstOrNull } from './repository.js';

describe('firstOrNull', () => {
  it('returns the first row', async () => {
    await expect(firstOrNull(Promise.resolve([{ id: 'a' }, { id: 'b' }]))).resolves.toEqual({
      id: 'a',
    });
  });

  it('returns null when the query matched nothing', async () => {
    await expect(firstOrNull(Promise.resolve([]))).resolves.toBeNull();
  });
});

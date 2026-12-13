import { describe, expect, it } from 'vitest';
import { firstOrNull, groupBy } from './collections.js';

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

describe('groupBy', () => {
  it('groups values by key and preserves their order', () => {
    const rows = [
      { bookId: 'b1', name: 'Alpha' },
      { bookId: 'b2', name: 'Beta' },
      { bookId: 'b1', name: 'Gamma' },
    ];

    const groups = groupBy(
      rows,
      (row) => row.bookId,
      (row) => row.name,
    );

    expect([...groups]).toEqual([
      ['b1', ['Alpha', 'Gamma']],
      ['b2', ['Beta']],
    ]);
  });

  it('returns an empty map when there are no rows', () => {
    expect(
      groupBy(
        [],
        (row: { id: string }) => row.id,
        (row) => row,
      ).size,
    ).toBe(0);
  });
});

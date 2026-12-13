import { describe, expect, it, vi } from 'vitest';
import { createByIdLoader, createGroupedLoader } from './loaders.js';

describe('createByIdLoader', () => {
  it('batches the keys and preserves their order', async () => {
    const load = vi.fn(async (ids: string[]) =>
      ids.filter((id) => id !== 'missing').map((id) => ({ id })),
    );
    const loader = createByIdLoader(load);

    const [first, missing, second] = await Promise.all([
      loader.load('a'),
      loader.load('missing'),
      loader.load('b'),
    ]);

    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(['a', 'missing', 'b']);
    expect(first).toEqual({ id: 'a' });
    expect(missing).toBeNull();
    expect(second).toEqual({ id: 'b' });
  });
});

describe('createGroupedLoader', () => {
  it('returns an empty array for missing groups', async () => {
    const load = vi.fn(async (ids: string[]) => {
      const groups = new Map<string, { id: string }[]>();
      for (const id of ids) {
        if (id !== 'missing') groups.set(id, [{ id }]);
      }
      return groups;
    });
    const loader = createGroupedLoader(load);

    const [present, missing] = await Promise.all([loader.load('a'), loader.load('missing')]);

    expect(load).toHaveBeenCalledTimes(1);
    expect(present).toEqual([{ id: 'a' }]);
    expect(missing).toEqual([]);
  });
});

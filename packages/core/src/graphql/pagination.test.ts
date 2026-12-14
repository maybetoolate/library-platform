import { describe, expect, it } from 'vitest';
import {
  buildConnection,
  decodeCursor,
  DEFAULT_PAGE_SIZE,
  encodeCursor,
  MAX_PAGE_SIZE,
  normalizeFirst,
  pageArgs,
  paginate,
  type PageResult,
} from './pagination.js';

const at = (iso: string) => new Date(iso);

const row = (id: string, createdAt: string) => ({ id, createdAt: at(createdAt) });

describe('pageArgs', () => {
  it('keeps only pagination fields', () => {
    const args = { first: 10, after: 'cursor', filter: { search: 'x' } };

    expect(pageArgs(args)).toEqual({ first: 10, after: 'cursor' });
  });

  it('preserves absent values as undefined', () => {
    expect(pageArgs({})).toEqual({ first: undefined, after: undefined });
  });
});

describe('normalizeFirst', () => {
  it('falls back to the default page size', () => {
    expect(normalizeFirst(undefined)).toBe(DEFAULT_PAGE_SIZE);
    expect(normalizeFirst(null)).toBe(DEFAULT_PAGE_SIZE);
  });

  it('clamps oversized pages', () => {
    expect(normalizeFirst(MAX_PAGE_SIZE + 1)).toBe(MAX_PAGE_SIZE);
  });

  it('rejects non-positive or fractional page sizes', () => {
    expect(() => normalizeFirst(0)).toThrow(/positive integer/i);
    expect(() => normalizeFirst(-1)).toThrow(/positive integer/i);
    expect(() => normalizeFirst(1.5)).toThrow(/positive integer/i);
  });
});

describe('cursors', () => {
  it('round-trips the sort key', () => {
    const cursor = encodeCursor(
      row('3f0f0e3e-0000-4000-8000-000000000001', '2026-01-02T03:04:05.000Z'),
    );
    expect(decodeCursor(cursor)).toEqual({
      createdAt: at('2026-01-02T03:04:05.000Z'),
      id: '3f0f0e3e-0000-4000-8000-000000000001',
    });
  });

  it('rejects tampered cursors', () => {
    expect(() => decodeCursor('not-a-cursor')).toThrow(/pagination cursor/i);
  });
});

describe('buildConnection', () => {
  it('reports no next page for an exact window', () => {
    const connection = buildConnection({
      rows: [row('a1', '2026-01-01T00:00:00.000Z')],
      requested: 1,
      totalCount: 1,
    });

    expect(connection.edges).toHaveLength(1);
    expect(connection.pageInfo.hasNextPage).toBe(false);
    expect(connection.pageInfo.hasPreviousPage).toBe(false);
    expect(connection.pageInfo.startCursor).toBe(connection.pageInfo.endCursor);
    expect(connection.totalCount).toBe(1);
  });

  it('trims the look-ahead row and reports the next page', () => {
    const connection = buildConnection({
      rows: [row('a1', '2026-01-02T00:00:00.000Z'), row('a2', '2026-01-01T00:00:00.000Z')],
      requested: 1,
      totalCount: 5,
    });

    expect(connection.edges.map((edge) => edge.node.id)).toEqual(['a1']);
    expect(connection.pageInfo.hasNextPage).toBe(true);
    expect(connection.totalCount).toBe(5);
  });

  it('returns empty metadata when there are no rows', () => {
    const connection = buildConnection({ rows: [], requested: 20, totalCount: 0 });

    expect(connection.edges).toEqual([]);
    expect(connection.pageInfo).toEqual({
      hasNextPage: false,
      hasPreviousPage: false,
      startCursor: null,
      endCursor: null,
    });
  });
});

describe('paginate', () => {
  it('normalizes args and wraps the fetched page', async () => {
    const requested: Array<{ first: number; boundary: unknown }> = [];
    const page: PageResult<ReturnType<typeof row>> = {
      rows: [row('a1', '2026-01-01T00:00:00.000Z'), row('a2', '2025-12-31T00:00:00.000Z')],
      totalCount: 2,
    };

    const connection = await paginate({ first: 1, after: null }, async (query) => {
      requested.push(query);
      return page;
    });

    expect(requested).toEqual([{ first: 1, boundary: null }]);
    expect(connection.edges).toHaveLength(1);
    expect(connection.pageInfo.hasNextPage).toBe(true);
  });
});

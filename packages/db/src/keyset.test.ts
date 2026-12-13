import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';
import { listKeysetPage } from './keyset.js';

const widgets = pgTable('widgets', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

const rows = [
  {
    id: '3f0f0e3e-0000-4000-8000-000000000001',
    name: 'Alpha',
    createdAt: new Date('2026-01-02T00:00:00.000Z'),
  },
];

function fakeDb(totalCount: number) {
  const limits: number[] = [];
  const wheres: unknown[] = [];

  const db = {
    select(fields?: Record<string, unknown>) {
      if (fields) {
        return { from: () => ({ where: async () => [{ value: totalCount }] }) };
      }
      return {
        from: () => ({
          where: (where: unknown) => {
            wheres.push(where);
            return {
              orderBy: () => ({
                limit: async (limit: number) => {
                  limits.push(limit);
                  return rows;
                },
              }),
            };
          },
        }),
      };
    },
  };

  return {
    db: db as unknown as PostgresJsDatabase<Record<string, unknown>>,
    limits,
    wheres,
  };
}

describe('listKeysetPage', () => {
  it('returns the page rows with the unpaginated total', async () => {
    const { db } = fakeDb(42);

    await expect(listKeysetPage(db, widgets, { first: 20, boundary: null })).resolves.toEqual({
      rows,
      totalCount: 42,
    });
  });

  it('fetches one extra row to detect the next page', async () => {
    const { db, limits, wheres } = fakeDb(1);

    await listKeysetPage(db, widgets, { first: 20, boundary: null });

    expect(limits).toEqual([21]);
    expect(wheres).toEqual([undefined]);
  });

  it('adds the keyset predicate for a cursor page', async () => {
    const { db, wheres } = fakeDb(2);

    await listKeysetPage(db, widgets, {
      first: 5,
      boundary: { createdAt: new Date('2026-01-01T00:00:00.000Z'), id: rows[0]!.id },
    });

    expect(wheres[0]).toBeDefined();
  });
});

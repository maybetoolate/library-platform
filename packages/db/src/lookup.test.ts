import { eq } from 'drizzle-orm';
import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';
import { findFirstBy, findFirstWhere, listByIds } from './lookup.js';

const widgets = pgTable('widgets', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
});

const rows = [{ id: '3f0f0e3e-0000-4000-8000-000000000001', name: 'Alpha' }];

function fakeDb() {
  const wheres: unknown[] = [];

  const db = {
    select() {
      return {
        from() {
          return {
            where(where: unknown) {
              wheres.push(where);
              return Promise.resolve(rows);
            },
          };
        },
      };
    },
  };

  return { db: db as unknown as PostgresJsDatabase<Record<string, unknown>>, wheres };
}

describe('listByIds', () => {
  it('returns rows for the requested ids', async () => {
    const { db } = fakeDb();

    await expect(listByIds(db, widgets, widgets.id, [rows[0]!.id])).resolves.toEqual(rows);
  });

  it('skips the query for an empty batch', async () => {
    let queried = false;
    const db = {
      select() {
        queried = true;
        return {};
      },
    } as unknown as PostgresJsDatabase<Record<string, unknown>>;

    await expect(listByIds(db, widgets, widgets.id, [])).resolves.toEqual([]);
    expect(queried).toBe(false);
  });

  it('adds an id predicate for a non-empty batch', async () => {
    const { db, wheres } = fakeDb();

    await listByIds(db, widgets, widgets.id, [rows[0]!.id]);

    expect(wheres[0]).toBeDefined();
  });
});

function fakeFindDb(result: unknown[]) {
  let limited = 0;
  const db = {
    select() {
      return {
        from() {
          return {
            where() {
              return {
                limit() {
                  limited += 1;
                  return Promise.resolve(result);
                },
              };
            },
          };
        },
      };
    },
  };

  return {
    db: db as unknown as PostgresJsDatabase<Record<string, unknown>>,
    limited: () => limited,
  };
}

describe('findFirstWhere', () => {
  it('returns the first row matching the predicate', async () => {
    const { db } = fakeFindDb(rows);

    await expect(findFirstWhere(db, widgets, eq(widgets.name, 'Alpha'))).resolves.toEqual(rows[0]);
  });

  it('returns null when no row matches', async () => {
    const { db } = fakeFindDb([]);

    await expect(findFirstWhere(db, widgets, eq(widgets.name, 'Missing'))).resolves.toBeNull();
  });

  it('limits the query to one row', async () => {
    const { db, limited } = fakeFindDb(rows);

    await findFirstWhere(db, widgets, eq(widgets.name, 'Alpha'));

    expect(limited()).toBe(1);
  });
});

describe('findFirstBy', () => {
  it('returns the first matching row', async () => {
    const { db } = fakeFindDb(rows);

    await expect(findFirstBy(db, widgets, widgets.id, rows[0]!.id)).resolves.toEqual(rows[0]);
  });

  it('returns null when no row matches', async () => {
    const { db } = fakeFindDb([]);

    await expect(findFirstBy(db, widgets, widgets.id, rows[0]!.id)).resolves.toBeNull();
  });

  it('limits the query to one row', async () => {
    const { db, limited } = fakeFindDb(rows);

    await findFirstBy(db, widgets, widgets.id, rows[0]!.id);

    expect(limited()).toBe(1);
  });
});

import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';
import { countRows, numericValue } from './aggregates.js';

const widgets = pgTable('widgets', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
});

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

function fakeCountDb(rows: unknown[]) {
  let where: unknown;
  const db = {
    select() {
      return {
        from() {
          return {
            where(condition: unknown) {
              where = condition;
              return Promise.resolve(rows);
            },
          };
        },
      };
    },
  };

  return {
    db: db as unknown as PostgresJsDatabase<Record<string, unknown>>,
    where: () => where,
  };
}

describe('countRows', () => {
  it('returns the numeric count', async () => {
    const { db } = fakeCountDb([{ value: '3' }]);

    await expect(countRows(db, widgets)).resolves.toBe(3);
  });

  it('returns zero for an empty aggregate', async () => {
    const { db } = fakeCountDb([]);

    await expect(countRows(db, widgets)).resolves.toBe(0);
  });

  it('passes the filter through to the query', async () => {
    const { db, where } = fakeCountDb([{ value: '1' }]);

    await countRows(db, widgets, undefined);

    expect(where()).toBeUndefined();
  });
});

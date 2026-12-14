import { eq } from 'drizzle-orm';
import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';
import {
  defined,
  deleteById,
  insertReturning,
  requireRow,
  updateById,
  updateFirstWhere,
} from './mutations.js';

const widgets = pgTable('widgets', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
});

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

function fakeUpdateDb(rows: unknown[]) {
  let patch: unknown;
  const db = {
    update() {
      return {
        set(values: unknown) {
          patch = values;
          return {
            where() {
              return {
                returning() {
                  return Promise.resolve(rows);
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
    patch: () => patch,
  };
}

describe('updateFirstWhere', () => {
  it('returns the first updated row', async () => {
    const { db } = fakeUpdateDb([{ id: 'row-1', name: 'Updated' }]);

    await expect(
      updateFirstWhere(db, widgets, eq(widgets.name, 'Old'), { name: 'Updated' }),
    ).resolves.toEqual({ id: 'row-1', name: 'Updated' });
  });

  it('returns null when nothing matched', async () => {
    const { db } = fakeUpdateDb([]);

    await expect(
      updateFirstWhere(db, widgets, eq(widgets.name, 'Missing'), { name: 'Updated' }),
    ).resolves.toBeNull();
  });

  it('passes the supplied columns to the update', async () => {
    const { db, patch } = fakeUpdateDb([{ id: 'row-1', name: 'Updated' }]);

    await updateFirstWhere(db, widgets, eq(widgets.id, 'row-1'), { name: 'Updated' });

    expect(patch()).toEqual({ name: 'Updated' });
  });
});

describe('updateById', () => {
  it('returns the updated row', async () => {
    const { db } = fakeUpdateDb([{ id: 'row-1', name: 'Updated' }]);

    await expect(updateById(db, widgets, 'row-1', { name: 'Updated' })).resolves.toEqual({
      id: 'row-1',
      name: 'Updated',
    });
  });

  it('returns null when no row matched', async () => {
    const { db } = fakeUpdateDb([]);

    await expect(updateById(db, widgets, 'missing', { name: 'Updated' })).resolves.toBeNull();
  });

  it('passes only the supplied columns to the update', async () => {
    const { db, patch } = fakeUpdateDb([{ id: 'row-1', name: 'Updated' }]);

    await updateById(db, widgets, 'row-1', { name: 'Updated' });

    expect(patch()).toEqual({ name: 'Updated' });
  });
});

function fakeDeleteDb(rows: unknown[]) {
  const db = {
    delete() {
      return {
        where() {
          return {
            returning() {
              return Promise.resolve(rows);
            },
          };
        },
      };
    },
  };

  return db as unknown as PostgresJsDatabase<Record<string, unknown>>;
}

describe('deleteById', () => {
  it('reports when the row was deleted', async () => {
    const db = fakeDeleteDb([{ id: 'row-1' }]);

    await expect(deleteById(db, widgets, 'row-1')).resolves.toBe(true);
  });

  it('reports when no row matched', async () => {
    const db = fakeDeleteDb([]);

    await expect(deleteById(db, widgets, 'missing')).resolves.toBe(false);
  });
});

function fakeInsertDb(rows: unknown[]) {
  let inserted: unknown;
  const db = {
    insert() {
      return {
        values(values: unknown) {
          inserted = values;
          return {
            returning() {
              return Promise.resolve(rows);
            },
          };
        },
      };
    },
  };

  return {
    db: db as unknown as PostgresJsDatabase<Record<string, unknown>>,
    inserted: () => inserted,
  };
}

describe('insertReturning', () => {
  it('returns the inserted row', async () => {
    const { db } = fakeInsertDb([{ id: 'row-1', name: 'New' }]);

    await expect(insertReturning(db, widgets, { name: 'New' }, 'Widget insert')).resolves.toEqual({
      id: 'row-1',
      name: 'New',
    });
  });

  it('passes the values through unchanged', async () => {
    const { db, inserted } = fakeInsertDb([{ id: 'row-1', name: 'New' }]);

    await insertReturning(db, widgets, { name: 'New' }, 'Widget insert');

    expect(inserted()).toEqual({ name: 'New' });
  });

  it('throws the operation name when the insert returned nothing', async () => {
    const { db } = fakeInsertDb([]);

    await expect(insertReturning(db, widgets, { name: 'New' }, 'Widget insert')).rejects.toThrow(
      'Widget insert returned no row',
    );
  });
});

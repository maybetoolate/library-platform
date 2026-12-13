/**
 * Column conventions shared by every table.
 */
import { timestamp, uuid } from 'drizzle-orm/pg-core';

/** UUID primary key with a database-side default (`gen_random_uuid()`). */
export const uuidPrimaryKey = () => uuid('id').primaryKey().defaultRandom();

/**
 * `created_at` / `updated_at` columns with timezone-aware timestamps.
 * `updated_at` is refreshed by Drizzle on every update.
 */
export const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, precision: 3 })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

export type Timestamps = {
  createdAt: Date;
  updatedAt: Date;
};

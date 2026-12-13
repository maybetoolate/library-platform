/**
 * Circulation schema.
 *
 * Owns physical copies, loans, holds and fines. Book ids and member ids are
 * external references (no cross-database foreign keys); member data is
 * projected locally for validation, while book titles are resolved on demand
 * with a cache.
 */
import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const uuidPrimaryKey = () => uuid('id').primaryKey().defaultRandom();

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, precision: 3 })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

export const copyStatusEnum = pgEnum('copy_status', [
  'available',
  'on_loan',
  'reserved',
  'lost',
  'damaged',
]);
export const copyConditionEnum = pgEnum('copy_condition', ['new', 'good', 'fair', 'poor']);
export const loanStatusEnum = pgEnum('loan_status', ['active', 'returned', 'overdue']);
export const holdStatusEnum = pgEnum('hold_status', [
  'pending',
  'ready',
  'fulfilled',
  'cancelled',
  'expired',
]);
export const fineStatusEnum = pgEnum('fine_status', ['unpaid', 'paid', 'waived']);
export const fineReasonEnum = pgEnum('fine_reason', ['late_return', 'damage', 'lost_book']);
export const memberStatusEnum = pgEnum('member_status', ['active', 'suspended', 'closed']);

export const copies = pgTable(
  'copies',
  {
    id: uuidPrimaryKey(),
    bookId: uuid('book_id').notNull(),
    barcode: varchar('barcode', { length: 64 }).notNull(),
    status: copyStatusEnum('status').notNull().default('available'),
    condition: copyConditionEnum('condition').notNull().default('good'),
    acquiredAt: timestamp('acquired_at', { withTimezone: true, precision: 3 })
      .defaultNow()
      .notNull(),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('copies_barcode_unique').on(table.barcode),
    index('copies_book_status_idx').on(table.bookId, table.status),
    index('copies_created_idx').on(table.createdAt, table.id),
  ],
);

/**
 * Local projection of member entitlements, kept up to date by RabbitMQ events.
 * A lazily fetched copy is stored here when a member borrows before the
 * projection has caught up.
 */
export const memberSnapshots = pgTable('member_snapshots', {
  memberId: uuid('member_id').primaryKey(),
  email: varchar('email', { length: 320 }).notNull(),
  displayName: text('display_name').notNull(),
  membershipNumber: varchar('membership_number', { length: 32 }),
  status: memberStatusEnum('status').notNull().default('active'),
  tier: varchar('tier', { length: 16 }).notNull().default('basic'),
  maxActiveLoans: integer('max_active_loans').notNull().default(5),
  maxHolds: integer('max_holds').notNull().default(3),
  syncedAt: timestamp('synced_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
  ...timestamps,
});

export const loans = pgTable(
  'loans',
  {
    id: uuidPrimaryKey(),
    copyId: uuid('copy_id')
      .notNull()
      .references(() => copies.id, { onDelete: 'restrict' }),
    /** Denormalised for query convenience; validated against the copy on write. */
    bookId: uuid('book_id').notNull(),
    memberId: uuid('member_id').notNull(),
    borrowedAt: timestamp('borrowed_at', { withTimezone: true, precision: 3 })
      .defaultNow()
      .notNull(),
    dueAt: timestamp('due_at', { withTimezone: true, precision: 3 }).notNull(),
    returnedAt: timestamp('returned_at', { withTimezone: true, precision: 3 }),
    renewedCount: integer('renewed_count').notNull().default(0),
    status: loanStatusEnum('status').notNull().default('active'),
    dueReminderSentAt: timestamp('due_reminder_sent_at', { withTimezone: true, precision: 3 }),
    ...timestamps,
  },
  (table) => [
    // A copy can only be on one open loan at a time.
    uniqueIndex('loans_open_copy_unique')
      .on(table.copyId)
      .where(sql`status in ('active', 'overdue')`),
    // A member cannot borrow two copies of the same book simultaneously.
    uniqueIndex('loans_open_member_book_unique')
      .on(table.memberId, table.bookId)
      .where(sql`status in ('active', 'overdue')`),
    index('loans_member_status_idx').on(table.memberId, table.status),
    index('loans_due_status_idx').on(table.dueAt, table.status),
    index('loans_created_idx').on(table.createdAt, table.id),
  ],
);

export const holds = pgTable(
  'holds',
  {
    id: uuidPrimaryKey(),
    bookId: uuid('book_id').notNull(),
    memberId: uuid('member_id').notNull(),
    status: holdStatusEnum('status').notNull().default('pending'),
    placedAt: timestamp('placed_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
    notifiedAt: timestamp('notified_at', { withTimezone: true, precision: 3 }),
    expiresAt: timestamp('expires_at', { withTimezone: true, precision: 3 }),
    fulfilledAt: timestamp('fulfilled_at', { withTimezone: true, precision: 3 }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true, precision: 3 }),
    /** Copy reserved for pickup while the hold is `ready`. */
    reservedCopyId: uuid('reserved_copy_id').references(() => copies.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('holds_open_member_book_unique')
      .on(table.bookId, table.memberId)
      .where(sql`status in ('pending', 'ready')`),
    index('holds_book_status_idx').on(table.bookId, table.status, table.placedAt),
    index('holds_member_idx').on(table.memberId, table.status),
  ],
);

export const fines = pgTable(
  'fines',
  {
    id: uuidPrimaryKey(),
    loanId: uuid('loan_id')
      .notNull()
      .references(() => loans.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id').notNull(),
    amountCents: integer('amount_cents').notNull(),
    reason: fineReasonEnum('reason').notNull(),
    status: fineStatusEnum('status').notNull().default('unpaid'),
    assessedAt: timestamp('assessed_at', { withTimezone: true, precision: 3 })
      .defaultNow()
      .notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true, precision: 3 }),
    waivedAt: timestamp('waived_at', { withTimezone: true, precision: 3 }),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('fines_member_status_idx').on(table.memberId, table.status),
    index('fines_loan_idx').on(table.loanId),
  ],
);

export type CopyRow = typeof copies.$inferSelect;
export type NewCopyRow = typeof copies.$inferInsert;
export type LoanRow = typeof loans.$inferSelect;
export type NewLoanRow = typeof loans.$inferInsert;
export type HoldRow = typeof holds.$inferSelect;
export type NewHoldRow = typeof holds.$inferInsert;
export type FineRow = typeof fines.$inferSelect;
export type NewFineRow = typeof fines.$inferInsert;
export type MemberSnapshotRow = typeof memberSnapshots.$inferSelect;
export type NewMemberSnapshotRow = typeof memberSnapshots.$inferInsert;
export type CopyStatus = (typeof copyStatusEnum.enumValues)[number];
export type LoanStatus = (typeof loanStatusEnum.enumValues)[number];
export type HoldStatus = (typeof holdStatusEnum.enumValues)[number];
export type FineStatus = (typeof fineStatusEnum.enumValues)[number];
export type CopyCondition = (typeof copyConditionEnum.enumValues)[number];
export type FineReason = (typeof fineReasonEnum.enumValues)[number];

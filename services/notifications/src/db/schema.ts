/**
 * Notifications schema.
 *
 * Every event produces a durable row before any email is attempted, so the
 * in-app inbox is complete even when SMTP is down. Delivery is retried by a
 * BullMQ worker and row status reflects the last attempt.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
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

export const notificationChannelEnum = pgEnum('notification_channel', ['email', 'in_app']);
export const notificationStatusEnum = pgEnum('notification_status', [
  'pending',
  'sent',
  'failed',
  'suppressed',
]);

export const notifications = pgTable(
  'notifications',
  {
    id: uuidPrimaryKey(),
    /**
     * Id of the domain event that produced this row. At-least-once delivery
     * means the same event can arrive twice; the unique index makes ingestion
     * idempotent.
     */
    sourceEventId: uuid('source_event_id'),
    /** Member/account id; notifications are addressed to the account. */
    recipientAccountId: uuid('recipient_account_id').notNull(),
    recipientEmail: varchar('recipient_email', { length: 320 }).notNull(),
    recipientName: text('recipient_name').notNull(),
    /** Source event name, e.g. `loan.due_soon`. */
    type: varchar('type', { length: 64 }).notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    channel: notificationChannelEnum('channel').notNull().default('email'),
    status: notificationStatusEnum('status').notNull().default('pending'),
    /** Structured payload for clients that render their own message. */
    data: jsonb('data').$type<Record<string, unknown>>(),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    sentAt: timestamp('sent_at', { withTimezone: true, precision: 3 }),
    readAt: timestamp('read_at', { withTimezone: true, precision: 3 }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('notifications_source_event_unique').on(table.sourceEventId),
    index('notifications_recipient_created_idx').on(table.recipientAccountId, table.createdAt),
    index('notifications_status_idx').on(table.status, table.createdAt),
    index('notifications_type_idx').on(table.type),
  ],
);

export const notificationPreferences = pgTable('notification_preferences', {
  memberId: uuid('member_id').primaryKey(),
  emailEnabled: boolean('email_enabled').notNull().default(true),
  loanReminders: boolean('loan_reminders').notNull().default(true),
  holdAlerts: boolean('hold_alerts').notNull().default(true),
  fineAlerts: boolean('fine_alerts').notNull().default(true),
  ...timestamps,
});

export type NotificationRow = typeof notifications.$inferSelect;
export type NewNotificationRow = typeof notifications.$inferInsert;
export type NotificationPreferencesRow = typeof notificationPreferences.$inferSelect;
export type NewNotificationPreferencesRow = typeof notificationPreferences.$inferInsert;
export type NotificationStatus = (typeof notificationStatusEnum.enumValues)[number];
export type NotificationChannel = (typeof notificationChannelEnum.enumValues)[number];

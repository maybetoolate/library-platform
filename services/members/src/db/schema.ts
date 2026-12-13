/**
 * Members schema.
 *
 * One service owns both authentication accounts and library membership
 * profiles. Staff accounts have a role but no member profile; patrons have a
 * 1:1 profile whose id equals the account id, which keeps federation references
 * simple (`Member.id === Account.id`).
 */
import {
  boolean,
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

export const accountRoleEnum = pgEnum('account_role', ['member', 'librarian', 'admin']);
export const accountStatusEnum = pgEnum('account_status', ['active', 'suspended', 'closed']);
export const membershipTierEnum = pgEnum('membership_tier', ['basic', 'student', 'premium']);

export const accounts = pgTable(
  'accounts',
  {
    id: uuidPrimaryKey(),
    /** Always stored lowercase; see normalizeEmail(). */
    email: varchar('email', { length: 320 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    role: accountRoleEnum('role').notNull().default('member'),
    status: accountStatusEnum('status').notNull().default('active'),
    /** False until the member follows the emailed verification link. */
    emailVerified: boolean('email_verified').notNull().default(false),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true, precision: 3 }),
    ...timestamps,
  },
  (table) => [uniqueIndex('accounts_email_unique').on(table.email)],
);

export const members = pgTable(
  'members',
  {
    id: uuid('id')
      .primaryKey()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    membershipNumber: varchar('membership_number', { length: 32 }).notNull(),
    tier: membershipTierEnum('tier').notNull().default('basic'),
    joinedAt: timestamp('joined_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
    phone: varchar('phone', { length: 32 }),
    addressLine1: text('address_line1'),
    addressLine2: text('address_line2'),
    city: text('city'),
    region: text('region'),
    postalCode: varchar('postal_code', { length: 20 }),
    country: varchar('country', { length: 2 }),
    maxActiveLoans: integer('max_active_loans').notNull().default(5),
    maxHolds: integer('max_holds').notNull().default(3),
    ...timestamps,
  },
  (table) => [uniqueIndex('members_membership_number_unique').on(table.membershipNumber)],
);

export type AccountRow = typeof accounts.$inferSelect;
export type NewAccountRow = typeof accounts.$inferInsert;
export type MemberRow = typeof members.$inferSelect;
export type NewMemberRow = typeof members.$inferInsert;
export type AccountRole = (typeof accountRoleEnum.enumValues)[number];
export type AccountStatus = (typeof accountStatusEnum.enumValues)[number];
export type MembershipTier = (typeof membershipTierEnum.enumValues)[number];

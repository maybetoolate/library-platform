/**
 * Files schema.
 *
 * Metadata only: object bytes live in Garage, keyed by an opaque object key.
 * Uploads are two-phase (ticket -> complete) so a client cannot claim a file it
 * never uploaded, and abandoned tickets are garbage collected.
 */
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

export const filePurposeEnum = pgEnum('file_purpose', [
  'book_cover',
  'ebook',
  'avatar',
  'attachment',
]);

export const fileStatusEnum = pgEnum('file_status', ['pending', 'ready', 'deleted']);

export const fileAssets = pgTable(
  'file_assets',
  {
    id: uuidPrimaryKey(),
    ownerAccountId: uuid('owner_account_id').notNull(),
    purpose: filePurposeEnum('purpose').notNull(),
    status: fileStatusEnum('status').notNull().default('pending'),
    originalName: text('original_name').notNull(),
    objectKey: varchar('object_key', { length: 512 }).notNull(),
    contentType: varchar('content_type', { length: 255 }).notNull(),
    /** Declared size at upload time; verified against the stored object. */
    sizeBytes: integer('size_bytes').notNull(),
    actualSizeBytes: integer('actual_size_bytes'),
    /** Set while pending; the ticket is invalid after this instant. */
    expiresAt: timestamp('expires_at', { withTimezone: true, precision: 3 }),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true, precision: 3 }),
    deletedAt: timestamp('deleted_at', { withTimezone: true, precision: 3 }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('file_assets_object_key_unique').on(table.objectKey),
    index('file_assets_owner_created_idx').on(table.ownerAccountId, table.createdAt),
    index('file_assets_purpose_idx').on(table.purpose),
    index('file_assets_status_expires_idx').on(table.status, table.expiresAt),
  ],
);

export type FileAssetRow = typeof fileAssets.$inferSelect;
export type NewFileAssetRow = typeof fileAssets.$inferInsert;
export type FilePurpose = (typeof filePurposeEnum.enumValues)[number];
export type FileStatus = (typeof fileStatusEnum.enumValues)[number];

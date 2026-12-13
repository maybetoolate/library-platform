/**
 * Notification persistence.
 */
import { and, count, eq, inArray, isNull, lt, sql, type SQL } from 'drizzle-orm';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../db/client.js';
import {
  notificationPreferences,
  notifications,
  type NewNotificationPreferencesRow,
  type NewNotificationRow,
  type NotificationPreferencesRow,
  type NotificationRow,
  type NotificationStatus,
} from '../db/schema.js';

export interface ListNotificationsFilter {
  recipientAccountId?: string | null;
  status?: NotificationStatus | null;
  type?: string | null;
  unreadOnly?: boolean | null;
}

export interface ListNotificationsParams {
  first: number;
  boundary: { createdAt: Date; id: string } | null;
  filter: ListNotificationsFilter;
}

export class NotificationsRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<NotificationRow | null> {
    const [row] = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.id, id))
      .limit(1);
    return row ?? null;
  }

  async findByIds(ids: string[]): Promise<NotificationRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(notifications).where(inArray(notifications.id, ids));
  }

  async create(values: NewNotificationRow): Promise<NotificationRow> {
    const [row] = await this.db.insert(notifications).values(values).returning();
    if (!row) throw new Error('Notification insert returned no row');
    return row;
  }

  /**
   * Inserts a notification unless its source event was already processed.
   * Returns `null` for a duplicate delivery.
   */
  async createFromEvent(values: NewNotificationRow): Promise<NotificationRow | null> {
    const [row] = await this.db
      .insert(notifications)
      .values(values)
      .onConflictDoNothing({ target: notifications.sourceEventId })
      .returning();
    return row ?? null;
  }

  /** Pending rows that were never queued (e.g. the enqueue call failed). */
  async findStalePending(olderThan: Date, limit: number): Promise<string[]> {
    const rows = await this.db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'pending'),
          lt(notifications.createdAt, olderThan),
          isNull(notifications.sentAt),
        ),
      )
      .limit(limit);
    return rows.map((row) => row.id);
  }

  async update(id: string, values: Partial<NewNotificationRow>): Promise<NotificationRow | null> {
    const [row] = await this.db
      .update(notifications)
      .set(values)
      .where(eq(notifications.id, id))
      .returning();
    return row ?? null;
  }

  async list(params: ListNotificationsParams): Promise<{
    rows: NotificationRow[];
    totalCount: number;
  }> {
    const filters: SQL[] = [];

    if (params.filter.recipientAccountId) {
      filters.push(eq(notifications.recipientAccountId, params.filter.recipientAccountId));
    }
    if (params.filter.status) filters.push(eq(notifications.status, params.filter.status));
    if (params.filter.type) filters.push(eq(notifications.type, params.filter.type));
    if (params.filter.unreadOnly) filters.push(isNull(notifications.readAt));

    const where = filters.length > 0 ? and(...filters) : undefined;
    const totalResult = await this.db.select({ value: count() }).from(notifications).where(where);
    const keyset = keysetPredicate(notifications.createdAt, notifications.id, params.boundary);

    const rows = await this.db
      .select()
      .from(notifications)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(notifications.createdAt, notifications.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalResult[0]?.value ?? 0) };
  }

  async markRead(
    id: string,
    recipientAccountId: string,
    readAt: Date,
  ): Promise<NotificationRow | null> {
    const [row] = await this.db
      .update(notifications)
      .set({ readAt })
      .where(
        and(eq(notifications.id, id), eq(notifications.recipientAccountId, recipientAccountId)),
      )
      .returning();
    return row ?? null;
  }

  async markAllRead(recipientAccountId: string, readAt: Date): Promise<number> {
    const rows = await this.db
      .update(notifications)
      .set({ readAt })
      .where(
        and(eq(notifications.recipientAccountId, recipientAccountId), isNull(notifications.readAt)),
      )
      .returning({ id: notifications.id });
    return rows.length;
  }

  async countUnread(recipientAccountId: string): Promise<number> {
    const result = await this.db
      .select({ value: count() })
      .from(notifications)
      .where(
        and(eq(notifications.recipientAccountId, recipientAccountId), isNull(notifications.readAt)),
      );
    return Number(result[0]?.value ?? 0);
  }

  /** Retention cleanup for delivered notifications. */
  async deleteOlderThan(cutoff: Date): Promise<number> {
    const rows = await this.db
      .delete(notifications)
      .where(
        and(
          lt(notifications.createdAt, cutoff),
          inArray(notifications.status, ['sent', 'suppressed']),
        ),
      )
      .returning({ id: notifications.id });
    return rows.length;
  }

  async getPreferences(memberId: string): Promise<NotificationPreferencesRow | null> {
    const [row] = await this.db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.memberId, memberId))
      .limit(1);
    return row ?? null;
  }

  async upsertPreferences(
    memberId: string,
    values: Omit<NewNotificationPreferencesRow, 'memberId'>,
  ): Promise<NotificationPreferencesRow> {
    const [row] = await this.db
      .insert(notificationPreferences)
      .values({ memberId, ...values })
      .onConflictDoUpdate({
        target: notificationPreferences.memberId,
        set: { ...values, updatedAt: new Date() },
      })
      .returning();
    if (!row) throw new Error('Notification preferences upsert returned no row');
    return row;
  }

  async ping(): Promise<void> {
    await this.db.execute(sql`select 1`);
  }
}

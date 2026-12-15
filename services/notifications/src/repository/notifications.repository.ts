/**
 * Notification persistence.
 */
import { and, eq, inArray, isNull, lt, type SQL } from 'drizzle-orm';
import { firstOrNull, type PageQuery } from '@lib/core';
import {
  insertReturning,
  listByIds,
  countRows,
  findFirstBy,
  listKeysetPage,
  requireRow,
  updateById,
  updateFirstWhere,
} from '@lib/db';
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

export interface ListNotificationsParams extends PageQuery {
  filter: ListNotificationsFilter;
}

export class NotificationsRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<NotificationRow | null> {
    return findFirstBy(this.db, notifications, notifications.id, id);
  }

  async findByIds(ids: string[]): Promise<NotificationRow[]> {
    return listByIds(this.db, notifications, notifications.id, ids);
  }

  async create(values: NewNotificationRow): Promise<NotificationRow> {
    return insertReturning(this.db, notifications, values, 'Notification insert');
  }

  /**
   * Inserts a notification unless its source event was already processed.
   * Returns `null` for a duplicate delivery.
   */
  async createFromEvent(values: NewNotificationRow): Promise<NotificationRow | null> {
    return firstOrNull(
      this.db
        .insert(notifications)
        .values(values)
        .onConflictDoNothing({ target: notifications.sourceEventId })
        .returning(),
    );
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
    return updateById(this.db, notifications, id, values);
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

    const where = and(...filters);
    return listKeysetPage(this.db, notifications, params, where);
  }

  async markRead(
    id: string,
    recipientAccountId: string,
    readAt: Date,
  ): Promise<NotificationRow | null> {
    return updateFirstWhere(
      this.db,
      notifications,
      and(eq(notifications.id, id), eq(notifications.recipientAccountId, recipientAccountId)),
      { readAt },
    );
  }

  /** Unread rows for one recipient; shared by the mark-read and count paths. */
  private unreadFor(recipientAccountId: string): SQL {
    return and(
      eq(notifications.recipientAccountId, recipientAccountId),
      isNull(notifications.readAt),
    ) as SQL;
  }

  async markAllRead(recipientAccountId: string, readAt: Date): Promise<number> {
    const rows = await this.db
      .update(notifications)
      .set({ readAt })
      .where(this.unreadFor(recipientAccountId))
      .returning({ id: notifications.id });
    return rows.length;
  }

  async countUnread(recipientAccountId: string): Promise<number> {
    return countRows(this.db, notifications, this.unreadFor(recipientAccountId));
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
    return findFirstBy(
      this.db,
      notificationPreferences,
      notificationPreferences.memberId,
      memberId,
    );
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
    return requireRow(row, 'Notification preferences upsert');
  }
}

/**
 * Notification use-cases.
 *
 * Ingest is split from delivery: consuming an event only writes the in-app
 * notification and schedules a job. The delivery job then checks preferences
 * and talks to SMTP, so broker consumption stays fast and an SMTP outage
 * retries without blocking other events.
 */
import {
  buildConnection,
  Errors,
  isStaff,
  keysetBoundary,
  normalizeFirst,
  parseInput,
  type AuthUser,
  type Logger,
} from '@lib/core';
import { z } from 'zod';
import type { DomainEvent } from '@lib/messaging';
import {
  buildNotification,
  categoryForType,
  type NotificationCategory,
} from '../domain/templates.js';
import type {
  NewNotificationRow,
  NotificationPreferencesRow,
  NotificationRow,
} from '../db/schema.js';
import type {
  ListNotificationsFilter,
  NotificationsRepository,
} from '../repository/notifications.repository.js';
import type { EmailTransport } from '../lib/email-transport.js';

/** The queue is injected so the service does not depend on BullMQ directly. */
export interface DeliveryScheduler {
  enqueue(notificationId: string): Promise<void>;
}

export interface NotificationPreferencesView {
  memberId: string;
  emailEnabled: boolean;
  loanReminders: boolean;
  holdAlerts: boolean;
  fineAlerts: boolean;
  updatedAt: Date | null;
}

const preferencesSchema = z.object({
  emailEnabled: z.boolean().optional(),
  loanReminders: z.boolean().optional(),
  holdAlerts: z.boolean().optional(),
  fineAlerts: z.boolean().optional(),
});

export type UpdatePreferencesInput = z.infer<typeof preferencesSchema>;

export interface PagedArgs {
  first?: number | null;
  after?: string | null;
}

export interface NotificationsServiceDeps {
  repository: NotificationsRepository;
  transport: EmailTransport;
  scheduler: DeliveryScheduler;
  logger: Logger;
  retentionDays: number;
}

export class NotificationsService {
  private readonly repository: NotificationsRepository;
  private readonly transport: EmailTransport;
  private readonly scheduler: DeliveryScheduler;
  private readonly logger: Logger;
  private readonly retentionDays: number;

  constructor(deps: NotificationsServiceDeps) {
    this.repository = deps.repository;
    this.transport = deps.transport;
    this.scheduler = deps.scheduler;
    this.logger = deps.logger;
    this.retentionDays = deps.retentionDays;
  }

  async findById(id: string): Promise<NotificationRow | null> {
    return this.repository.findById(id);
  }

  /**
   * Projects an event into a notification. Returns null for events that are
   * internal or have no member-facing message.
   */
  async createFromEvent(event: DomainEvent): Promise<NotificationRow | null> {
    const draft = buildNotification(event);
    if (!draft) {
      this.logger.debug({ event: event.name }, 'event does not produce a notification');
      return null;
    }

    const values: NewNotificationRow = {
      sourceEventId: event.id,
      recipientAccountId: draft.recipientAccountId,
      recipientEmail: draft.recipientEmail,
      recipientName: draft.recipientName,
      type: draft.type,
      title: draft.title,
      body: draft.body,
      channel: 'email',
      status: 'pending',
      data: draft.data,
    };

    // At-least-once delivery: the unique source event id makes this idempotent.
    const notification = await this.repository.createFromEvent(values);
    if (!notification) {
      this.logger.debug({ event: event.name, eventId: event.id }, 'duplicate event ignored');
      return null;
    }

    await this.scheduler.enqueue(notification.id);
    return notification;
  }

  /**
   * Re-queues pending rows whose enqueue call was lost (broker/Redis outage
   * between the database insert and the queue write).
   */
  async requeueStale(): Promise<number> {
    const cutoff = new Date(Date.now() - 10 * 60 * 1_000);
    const ids = await this.repository.findStalePending(cutoff, 200);
    let queued = 0;
    for (const id of ids) {
      try {
        await this.scheduler.enqueue(id);
        queued += 1;
      } catch (error) {
        this.logger.warn({ err: error, notificationId: id }, 'could not requeue notification');
        break;
      }
    }
    return queued;
  }

  /**
   * Attempts email delivery. Throws on transport failure so BullMQ retries;
   * suppressed notifications complete without calling SMTP.
   */
  async deliver(notificationId: string): Promise<void> {
    const notification = await this.repository.findById(notificationId);
    if (!notification) {
      this.logger.warn({ notificationId }, 'delivery requested for a missing notification');
      return;
    }
    if (notification.status === 'sent' || notification.status === 'suppressed') return;

    const preferences = await this.getPreferences(notification.recipientAccountId);
    if (!this.allows(preferences, notification.type)) {
      await this.repository.update(notification.id, {
        status: 'suppressed',
        attempts: notification.attempts + 1,
        lastError: null,
      });
      this.logger.info(
        { notificationId: notification.id, type: notification.type },
        'notification suppressed by preferences',
      );
      return;
    }

    try {
      await this.transport.send({
        to: notification.recipientEmail,
        subject: notification.title,
        text: notification.body,
      });
      await this.repository.update(notification.id, {
        status: 'sent',
        sentAt: new Date(),
        attempts: notification.attempts + 1,
        lastError: null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown delivery error';
      await this.repository.update(notification.id, {
        status: 'failed',
        attempts: notification.attempts + 1,
        lastError: message.slice(0, 2_000),
      });
      throw error;
    }
  }

  async listMine(recipientAccountId: string, args: PagedArgs & { unreadOnly?: boolean | null }) {
    return this.list({
      ...args,
      filter: { recipientAccountId, unreadOnly: args.unreadOnly ?? false },
    });
  }

  async listAll(args: PagedArgs & { filter?: ListNotificationsFilter | null }) {
    return this.list(args);
  }

  private async list(args: PagedArgs & { filter?: ListNotificationsFilter | null }) {
    const first = normalizeFirst(args.first);
    const boundary = keysetBoundary(args.after);
    const filter: ListNotificationsFilter = {
      recipientAccountId: args.filter?.recipientAccountId ?? null,
      status: args.filter?.status ?? null,
      type: args.filter?.type ?? null,
      unreadOnly: args.filter?.unreadOnly ?? false,
    };

    const { rows, totalCount } = await this.repository.list({ first, boundary, filter });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async markRead(actor: AuthUser, notificationId: string): Promise<NotificationRow> {
    const notification = await this.repository.findById(notificationId);
    if (!notification) throw Errors.notFound('Notification', notificationId);
    if (
      notification.recipientAccountId !== actor.accountId &&
      !isStaff(actor) &&
      actor.role !== 'SERVICE'
    ) {
      throw Errors.forbidden();
    }

    if (notification.readAt) return notification;

    const updated = await this.repository.markRead(
      notification.id,
      notification.recipientAccountId,
      new Date(),
    );
    if (!updated) throw Errors.conflict('Notification could not be marked as read');
    return updated;
  }

  async markAllRead(recipientAccountId: string): Promise<number> {
    return this.repository.markAllRead(recipientAccountId, new Date());
  }

  async unreadCount(recipientAccountId: string): Promise<number> {
    return this.repository.countUnread(recipientAccountId);
  }

  async getPreferences(memberId: string): Promise<NotificationPreferencesView> {
    const stored = await this.repository.getPreferences(memberId);
    if (stored) return stored;

    return {
      memberId,
      emailEnabled: true,
      loanReminders: true,
      holdAlerts: true,
      fineAlerts: true,
      updatedAt: null,
    };
  }

  async updatePreferences(
    memberId: string,
    input: UpdatePreferencesInput,
  ): Promise<NotificationPreferencesView> {
    const data = parseInput(preferencesSchema, input);
    const existing = await this.repository.getPreferences(memberId);

    const row: NotificationPreferencesRow = await this.repository.upsertPreferences(memberId, {
      emailEnabled: data.emailEnabled ?? existing?.emailEnabled ?? true,
      loanReminders: data.loanReminders ?? existing?.loanReminders ?? true,
      holdAlerts: data.holdAlerts ?? existing?.holdAlerts ?? true,
      fineAlerts: data.fineAlerts ?? existing?.fineAlerts ?? true,
    });

    return row;
  }

  /** Deletes delivered notifications older than the retention window. */
  async cleanup(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - this.retentionDays * 24 * 60 * 60 * 1_000);
    return this.repository.deleteOlderThan(cutoff);
  }

  private allows(preferences: NotificationPreferencesView, type: string): boolean {
    if (!preferences.emailEnabled) return false;

    const category = categoryForType(type);
    const enabledByCategory: Record<NotificationCategory, boolean> = {
      loan: preferences.loanReminders,
      hold: preferences.holdAlerts,
      fine: preferences.fineAlerts,
      account: true,
      system: true,
    };
    return enabledByCategory[category];
  }
}

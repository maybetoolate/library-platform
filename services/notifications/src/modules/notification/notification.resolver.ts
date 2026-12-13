/**
 * Notification resolvers.
 */
import { Errors, isStaff, requireAuth, requireRole } from '@lib/core';
import type { NotificationsContext } from '../../context.js';
import type { NotificationRow, NotificationStatus } from '../../db/schema.js';
import type { UpdatePreferencesInput } from '../../service/notifications.service.js';

interface PagedArgs {
  first?: number | null;
  after?: string | null;
}

const STATUS_FROM_GRAPHQL: Record<string, NotificationStatus> = {
  PENDING: 'pending',
  SENT: 'sent',
  FAILED: 'failed',
  SUPPRESSED: 'suppressed',
};

function assertSelfOrStaff(context: NotificationsContext, accountId: string): void {
  const user = requireAuth(context);
  if (user.accountId === accountId || isStaff(user) || user.role === 'SERVICE') return;
  throw Errors.forbidden();
}

export const notificationResolvers = {
  Query: {
    notification: async (_parent: unknown, args: { id: string }, context: NotificationsContext) => {
      const notification = await context.loaders.notificationById.load(args.id);
      if (!notification) return null;
      assertSelfOrStaff(context, notification.recipientAccountId);
      return notification;
    },

    myNotifications: (
      _parent: unknown,
      args: PagedArgs & { unreadOnly?: boolean | null },
      context: NotificationsContext,
    ) => {
      const user = requireAuth(context);
      return context.services.notifications.listMine(user.accountId, args);
    },

    notifications: (
      _parent: unknown,
      args: PagedArgs & {
        filter?: {
          recipientAccountId?: string | null;
          status?: string | null;
          type?: string | null;
          unreadOnly?: boolean | null;
        } | null;
      },
      context: NotificationsContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN', 'SERVICE');
      return context.services.notifications.listAll({
        first: args.first,
        after: args.after,
        filter: {
          recipientAccountId: args.filter?.recipientAccountId ?? null,
          status: args.filter?.status ? (STATUS_FROM_GRAPHQL[args.filter.status] ?? null) : null,
          type: args.filter?.type ?? null,
          unreadOnly: args.filter?.unreadOnly ?? false,
        },
      });
    },

    notificationPreferences: (_parent: unknown, _args: unknown, context: NotificationsContext) => {
      const user = requireAuth(context);
      return context.services.notifications.getPreferences(user.accountId);
    },
  },

  Mutation: {
    markNotificationRead: (
      _parent: unknown,
      args: { id: string },
      context: NotificationsContext,
    ) => {
      const user = requireAuth(context);
      return context.services.notifications.markRead(user, args.id);
    },

    markAllNotificationsRead: (_parent: unknown, _args: unknown, context: NotificationsContext) => {
      const user = requireAuth(context);
      return context.services.notifications.markAllRead(user.accountId);
    },

    updateNotificationPreferences: (
      _parent: unknown,
      args: { input: UpdatePreferencesInput },
      context: NotificationsContext,
    ) => {
      const user = requireAuth(context);
      return context.services.notifications.updatePreferences(user.accountId, args.input);
    },
  },

  Notification: {
    status: (notification: NotificationRow) => notification.status.toUpperCase(),
    channel: (notification: NotificationRow) => notification.channel.toUpperCase(),
    __resolveReference: (reference: { id: string }, context: NotificationsContext) =>
      context.loaders.notificationById.load(reference.id),
  },

  Member: {
    notifications: (
      member: { id: string },
      args: PagedArgs & { unreadOnly?: boolean | null },
      context: NotificationsContext,
    ) => {
      assertSelfOrStaff(context, member.id);
      return context.services.notifications.listMine(member.id, args);
    },

    unreadNotificationCount: (
      member: { id: string },
      _args: unknown,
      context: NotificationsContext,
    ) => {
      assertSelfOrStaff(context, member.id);
      return context.services.notifications.unreadCount(member.id);
    },

    notificationPreferences: (
      member: { id: string },
      _args: unknown,
      context: NotificationsContext,
    ) => {
      assertSelfOrStaff(context, member.id);
      return context.services.notifications.getPreferences(member.id);
    },

    __resolveReference: (reference: { id: string }) => ({ id: reference.id }),
  },
};

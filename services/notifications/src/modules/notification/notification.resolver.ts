/**
 * Notification resolvers.
 */
import {
  pageArgs,
  requireAuth,
  requireSelfOrStaffOrService,
  requireStaffOrService,
} from '@lib/core';
import type { NotificationsContext } from '../../context.js';
import type { NotificationRow } from '../../db/schema.js';
import type { GqlResolvers } from '../../generated/graphql.js';
import {
  CHANNEL_TO_GRAPHQL,
  STATUS_FROM_GRAPHQL,
  STATUS_TO_GRAPHQL,
} from './notification.enums.js';
import type { MemberReference } from './notification.types.js';

export const notificationResolvers = {
  Query: {
    notification: async (_parent, args, context) => {
      const notification = await context.loaders.notificationById.load(args.id);
      if (!notification) return null;
      requireSelfOrStaffOrService(context, notification.recipientAccountId);
      return notification;
    },

    myNotifications: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.notifications.listMine(user.accountId, {
        ...pageArgs(args),
        unreadOnly: args.unreadOnly,
      });
    },

    notifications: (_parent, args, context) => {
      requireStaffOrService(context);
      return context.services.notifications.listAll({
        ...pageArgs(args),
        filter: {
          recipientAccountId: args.filter?.recipientAccountId ?? null,
          status: args.filter?.status ? STATUS_FROM_GRAPHQL[args.filter.status] : null,
          type: args.filter?.type ?? null,
          unreadOnly: args.filter?.unreadOnly ?? false,
        },
      });
    },

    notificationPreferences: (_parent, _args, context) => {
      const user = requireAuth(context);
      return context.services.notifications.getPreferences(user.accountId);
    },
  },

  Mutation: {
    markNotificationRead: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.notifications.markRead(user, args.id);
    },

    markAllNotificationsRead: (_parent, _args, context) => {
      const user = requireAuth(context);
      return context.services.notifications.markAllRead(user.accountId);
    },

    updateNotificationPreferences: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.notifications.updatePreferences(user.accountId, args.input);
    },
  },

  Notification: {
    status: (notification: NotificationRow) => STATUS_TO_GRAPHQL[notification.status],
    channel: (notification: NotificationRow) => CHANNEL_TO_GRAPHQL[notification.channel],
    __resolveReference: (reference: { id: string }, context: NotificationsContext) =>
      context.loaders.notificationById.load(reference.id),
  },

  Member: {
    notifications: (member: MemberReference, args, context) => {
      requireSelfOrStaffOrService(context, member.id);
      return context.services.notifications.listMine(member.id, {
        ...pageArgs(args),
        unreadOnly: args.unreadOnly,
      });
    },

    unreadNotificationCount: (member: MemberReference, _args, context) => {
      requireSelfOrStaffOrService(context, member.id);
      return context.services.notifications.unreadCount(member.id);
    },

    notificationPreferences: (member: MemberReference, _args, context) => {
      requireSelfOrStaffOrService(context, member.id);
      return context.services.notifications.getPreferences(member.id);
    },

    __resolveReference: (reference: { id: string }) => ({ id: reference.id }),
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Notification' | 'Member'>;

/**
 * Notification enum translation.
 *
 * The forward maps are exhaustive, and the inverse map is derived from the
 * forward one, so the two directions cannot drift.
 */
import type { NotificationChannel, NotificationStatus } from '../../db/schema.js';
import type { GqlNotificationChannel, GqlNotificationStatus } from '../../generated/graphql.js';
import { invertEnum } from '@lib/core';

export const STATUS_TO_GRAPHQL = {
  pending: 'PENDING',
  sent: 'SENT',
  failed: 'FAILED',
  suppressed: 'SUPPRESSED',
} satisfies Record<NotificationStatus, GqlNotificationStatus>;

export const STATUS_FROM_GRAPHQL = invertEnum(STATUS_TO_GRAPHQL) satisfies Record<
  GqlNotificationStatus,
  NotificationStatus
>;

export const CHANNEL_TO_GRAPHQL = {
  email: 'EMAIL',
  in_app: 'IN_APP',
} satisfies Record<NotificationChannel, GqlNotificationChannel>;

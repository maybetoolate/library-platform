/**
 * Notification enum translation.
 *
 * Both directions are exhaustive records, so adding a value to either enum
 * fails to compile until it is mapped.
 */
import type { NotificationChannel, NotificationStatus } from '../../db/schema.js';
import type { GqlNotificationChannel, GqlNotificationStatus } from '../../generated/graphql.js';

export const STATUS_FROM_GRAPHQL = {
  PENDING: 'pending',
  SENT: 'sent',
  FAILED: 'failed',
  SUPPRESSED: 'suppressed',
} satisfies Record<GqlNotificationStatus, NotificationStatus>;

export const STATUS_TO_GRAPHQL = {
  pending: 'PENDING',
  sent: 'SENT',
  failed: 'FAILED',
  suppressed: 'SUPPRESSED',
} satisfies Record<NotificationStatus, GqlNotificationStatus>;

export const CHANNEL_TO_GRAPHQL = {
  email: 'EMAIL',
  in_app: 'IN_APP',
} satisfies Record<NotificationChannel, GqlNotificationChannel>;

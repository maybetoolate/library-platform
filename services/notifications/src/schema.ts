/**
 * Notifications subgraph assembly.
 */
import { composeSubgraphSchema } from '@lib/core';
import { notificationResolvers } from './modules/notification/notification.resolver.js';
import { notificationsTypeDefs } from './modules/notification/notification.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [notificationsTypeDefs],
  resolvers: [notificationResolvers],
});

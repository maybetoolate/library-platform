/**
 * Notifications subgraph assembly.
 */
import { baseTypeDefs, composeSubgraphSchema, scalarResolvers } from '@lib/core';
import { notificationResolvers } from './modules/notification/notification.resolver.js';
import { notificationsTypeDefs } from './modules/notification/notification.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [baseTypeDefs, notificationsTypeDefs],
  resolvers: [scalarResolvers, notificationResolvers],
});

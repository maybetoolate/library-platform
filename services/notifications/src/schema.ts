/**
 * Notifications subgraph assembly.
 */
import { composeSubgraphSchema, scalarResolvers, scalarTypeDefs } from '@lib/core';
import { notificationResolvers } from './modules/notification/notification.resolver.js';
import { notificationsTypeDefs } from './modules/notification/notification.schema.js';

const baseTypeDefs = /* GraphQL */ `
  extend schema
    @link(
      url: "https://specs.apollo.dev/federation/v2.3"
      import: ["@key", "@external", "@shareable"]
    )

  type Query
  type Mutation
`;

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [baseTypeDefs, scalarTypeDefs, notificationsTypeDefs],
  resolvers: [scalarResolvers, notificationResolvers],
});

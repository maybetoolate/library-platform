/**
 * Circulation subgraph assembly.
 */
import { composeSubgraphSchema, scalarResolvers, scalarTypeDefs } from '@lib/core';
import { circulationResolvers } from './modules/circulation/circulation.resolver.js';
import { circulationTypeDefs } from './modules/circulation/circulation.schema.js';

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
  typeDefs: [baseTypeDefs, scalarTypeDefs, circulationTypeDefs],
  resolvers: [scalarResolvers, circulationResolvers],
});

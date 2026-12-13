/**
 * Circulation subgraph assembly.
 */
import { baseTypeDefs, composeSubgraphSchema, scalarResolvers } from '@lib/core';
import { circulationResolvers } from './modules/circulation/circulation.resolver.js';
import { circulationTypeDefs } from './modules/circulation/circulation.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [baseTypeDefs, circulationTypeDefs],
  resolvers: [scalarResolvers, circulationResolvers],
});

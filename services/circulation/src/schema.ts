/**
 * Circulation subgraph assembly.
 */
import { composeSubgraphSchema } from '@lib/core';
import { circulationResolvers } from './modules/circulation/circulation.resolver.js';
import { circulationTypeDefs } from './modules/circulation/circulation.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [circulationTypeDefs],
  resolvers: [circulationResolvers],
});

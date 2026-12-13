/**
 * Members subgraph assembly.
 */
import { baseTypeDefs, composeSubgraphSchema, scalarResolvers } from '@lib/core';
import { memberResolvers } from './modules/member/member.resolver.js';
import { membersTypeDefs } from './modules/member/member.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [baseTypeDefs, membersTypeDefs],
  resolvers: [scalarResolvers, memberResolvers],
});

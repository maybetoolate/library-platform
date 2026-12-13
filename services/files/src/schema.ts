/**
 * Files subgraph assembly.
 */
import { baseTypeDefs, composeSubgraphSchema, scalarResolvers } from '@lib/core';
import { fileResolvers } from './modules/file/file.resolver.js';
import { filesTypeDefs } from './modules/file/file.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [baseTypeDefs, filesTypeDefs],
  resolvers: [scalarResolvers, fileResolvers],
});

/**
 * Files subgraph assembly.
 */
import { composeSubgraphSchema } from '@lib/core';
import { fileResolvers } from './modules/file/file.resolver.js';
import { filesTypeDefs } from './modules/file/file.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [filesTypeDefs],
  resolvers: [fileResolvers],
});

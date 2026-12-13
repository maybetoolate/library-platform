/**
 * Files subgraph assembly.
 */
import { composeSubgraphSchema, scalarResolvers, scalarTypeDefs } from '@lib/core';
import { fileResolvers } from './modules/file/file.resolver.js';
import { filesTypeDefs } from './modules/file/file.schema.js';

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
  typeDefs: [baseTypeDefs, scalarTypeDefs, filesTypeDefs],
  resolvers: [scalarResolvers, fileResolvers],
});

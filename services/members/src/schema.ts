/**
 * Members subgraph assembly.
 */
import { composeSubgraphSchema, scalarResolvers, scalarTypeDefs } from '@lib/core';
import { memberResolvers } from './modules/member/member.resolver.js';
import { membersTypeDefs } from './modules/member/member.schema.js';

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
  typeDefs: [baseTypeDefs, scalarTypeDefs, membersTypeDefs],
  resolvers: [scalarResolvers, memberResolvers],
});

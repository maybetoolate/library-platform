/**
 * Schema composition helpers.
 *
 * Subgraphs are authored as several SDL fragments and resolver maps; these
 * helpers merge them into the single document expected by
 * `buildSubgraphSchema`.
 */
import { mergeResolvers, mergeTypeDefs } from '@graphql-tools/merge';
import type { DocumentNode } from 'graphql';
import { baseTypeDefs } from './base.js';
import { scalarResolvers } from './scalars.js';
import type { Resolvers } from './server.js';

export interface SubgraphSchemaParts {
  /** Service-specific SDL fragments; the shared base SDL is added automatically. */
  typeDefs: string[];
  /** Service-specific resolver maps; the shared scalar resolvers are added automatically. */
  resolvers: unknown[];
}

/**
 * Merges a subgraph's service-specific parts with the shared base SDL and
 * scalar implementations, so every subgraph composes them the same way.
 */
export function composeSubgraphSchema(parts: SubgraphSchemaParts): {
  typeDefs: DocumentNode;
  resolvers: Resolvers;
} {
  return {
    typeDefs: mergeTypeDefs([baseTypeDefs, ...parts.typeDefs]),
    // The merge utility accepts loosely typed resolver maps; the public
    // `Resolvers` type keeps the rest of the codebase honest.
    resolvers: mergeResolvers([
      scalarResolvers,
      ...parts.resolvers,
    ] as never) as unknown as Resolvers,
  };
}

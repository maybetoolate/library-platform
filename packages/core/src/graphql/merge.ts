/**
 * Schema composition helpers.
 *
 * Subgraphs are authored as several SDL fragments and resolver maps; these
 * helpers merge them into the single document expected by
 * `buildSubgraphSchema`.
 */
import { mergeResolvers, mergeTypeDefs } from '@graphql-tools/merge';
import type { DocumentNode } from 'graphql';
import type { Resolvers } from './server.js';

export interface SubgraphSchemaParts {
  typeDefs: string[];
  resolvers: unknown[];
}

export function composeSubgraphSchema(parts: SubgraphSchemaParts): {
  typeDefs: DocumentNode;
  resolvers: Resolvers;
} {
  return {
    typeDefs: mergeTypeDefs(parts.typeDefs),
    // The merge utility accepts loosely typed resolver maps; the public
    // `Resolvers` type keeps the rest of the codebase honest.
    resolvers: mergeResolvers(parts.resolvers as never) as unknown as Resolvers,
  };
}

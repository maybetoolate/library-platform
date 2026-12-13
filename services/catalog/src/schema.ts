/**
 * Catalog subgraph assembly.
 */
import { baseTypeDefs, composeSubgraphSchema, scalarResolvers } from '@lib/core';
import { bookResolvers } from './modules/book/book.resolver.js';
import { bookTypeDefs } from './modules/book/book.schema.js';
import { authorResolvers } from './modules/author/author.resolver.js';
import { authorTypeDefs } from './modules/author/author.schema.js';
import { publisherResolvers } from './modules/publisher/publisher.resolver.js';
import { publisherTypeDefs } from './modules/publisher/publisher.schema.js';
import { genreResolvers } from './modules/genre/genre.resolver.js';
import { genreTypeDefs } from './modules/genre/genre.schema.js';

export const { typeDefs, resolvers } = composeSubgraphSchema({
  typeDefs: [baseTypeDefs, bookTypeDefs, authorTypeDefs, publisherTypeDefs, genreTypeDefs],
  resolvers: [scalarResolvers, bookResolvers, authorResolvers, publisherResolvers, genreResolvers],
});

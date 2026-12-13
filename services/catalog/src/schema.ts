/**
 * Catalog subgraph assembly.
 */
import { composeSubgraphSchema, scalarResolvers, scalarTypeDefs } from '@lib/core';
import { bookResolvers } from './modules/book/book.resolver.js';
import { bookTypeDefs } from './modules/book/book.schema.js';
import { authorResolvers } from './modules/author/author.resolver.js';
import { authorTypeDefs } from './modules/author/author.schema.js';
import { publisherResolvers } from './modules/publisher/publisher.resolver.js';
import { publisherTypeDefs } from './modules/publisher/publisher.schema.js';
import { genreResolvers } from './modules/genre/genre.resolver.js';
import { genreTypeDefs } from './modules/genre/genre.schema.js';

/**
 * Federation directives are opted in once per subgraph. `type Query`/`Mutation`
 * are intentionally field-less here; modules extend them.
 */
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
  typeDefs: [
    baseTypeDefs,
    scalarTypeDefs,
    bookTypeDefs,
    authorTypeDefs,
    publisherTypeDefs,
    genreTypeDefs,
  ],
  resolvers: [scalarResolvers, bookResolvers, authorResolvers, publisherResolvers, genreResolvers],
});

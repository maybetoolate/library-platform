import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Generates TypeScript types for the public GraphQL API.
 *
 * `docs/api/schema.graphql` is the single committed contract, so the generated
 * types describe exactly what clients see. Catalog-specific mappers connect the
 * schema's object types to the service's Drizzle rows, which keeps resolver
 * signatures inferred instead of hand-written.
 */
const config: CodegenConfig = {
  schema: ['docs/api/schema.graphql', 'services/catalog/codegen-federation.graphql'],
  generates: {
    'services/catalog/src/generated/graphql.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        contextType: '../context.js#CatalogContext',
        typesPrefix: 'Gql',
        useTypeImports: true,
        enumsAsTypes: true,
        inputMaybeValue: 'T | undefined',
        federation: true,
        disableFederationDirectiveAndScalarInjection: true,
        scalars: {
          DateTime: { input: 'string', output: 'Date' },
          EmailAddress: { input: 'string', output: 'string' },
          JSON: { input: 'unknown', output: 'unknown' },
        },
        mappers: {
          Book: '../db/schema.js#BookRow',
          Author: '../db/schema.js#AuthorRow',
          Publisher: '../db/schema.js#PublisherRow',
          Genre: '../db/schema.js#GenreRow',
          BookAuthor: '../modules/book/book.repository.js#BookAuthorLink',
          FileAsset: '../modules/book/book.types.js#FileAssetReference',
        },
      },
    },
  },
};

export default config;

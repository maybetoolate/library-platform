import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Generates TypeScript types for the public GraphQL API.
 *
 * `docs/api/schema.graphql` is the single committed contract, so the generated
 * types describe exactly what clients see. Each subgraph adds a small overlay
 * with its federation `@key` metadata and maps schema object types to the
 * service's Drizzle rows, which keeps resolver signatures inferred instead of
 * hand-written.
 */
const sharedConfig = {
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
} as const;

function subgraph(input: {
  federation: string;
  contextType: string;
  mappers: Record<string, string>;
}) {
  return {
    schema: ['docs/api/schema.graphql', input.federation],
    plugins: ['typescript', 'typescript-resolvers'],
    config: {
      ...sharedConfig,
      contextType: input.contextType,
      mappers: input.mappers,
    },
  };
}

const config: CodegenConfig = {
  generates: {
    'services/catalog/src/generated/graphql.ts': subgraph({
      federation: 'services/catalog/codegen-federation.graphql',
      contextType: '../context.js#CatalogContext',
      mappers: {
        Book: '../db/schema.js#BookRow',
        Author: '../db/schema.js#AuthorRow',
        Publisher: '../db/schema.js#PublisherRow',
        Genre: '../db/schema.js#GenreRow',
        BookAuthor: '../modules/book/book.repository.js#BookAuthorLink',
        FileAsset: '../modules/book/book.types.js#FileAssetReference',
      },
    }),

    'services/files/src/generated/graphql.ts': subgraph({
      federation: 'services/files/codegen-federation.graphql',
      contextType: '../context.js#FilesContext',
      mappers: {
        FileAsset: '../db/schema.js#FileAssetRow',
      },
    }),

    'services/members/src/generated/graphql.ts': subgraph({
      federation: 'services/members/codegen-federation.graphql',
      contextType: '../context.js#MembersContext',
      mappers: {
        Account: '../db/schema.js#AccountRow',
        Member: '../db/schema.js#MemberRow',
      },
    }),

    'services/notifications/src/generated/graphql.ts': subgraph({
      federation: 'services/notifications/codegen-federation.graphql',
      contextType: '../context.js#NotificationsContext',
      mappers: {
        Notification: '../db/schema.js#NotificationRow',
        NotificationPreferences: '../service/notifications.service.js#NotificationPreferencesView',
        Member: '../modules/notification/notification.types.js#MemberReference',
      },
    }),

    'services/circulation/src/generated/graphql.ts': subgraph({
      federation: 'services/circulation/codegen-federation.graphql',
      contextType: '../context.js#CirculationContext',
      mappers: {
        Copy: '../db/schema.js#CopyRow',
        Loan: '../db/schema.js#LoanRow',
        Hold: '../db/schema.js#HoldRow',
        Fine: '../db/schema.js#FineRow',
        Book: '../modules/circulation/circulation.types.js#BookReference',
        Member: '../modules/circulation/circulation.types.js#MemberReference',
      },
    }),
  },
};

export default config;

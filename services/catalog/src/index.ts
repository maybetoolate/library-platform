/**
 * Catalog service entrypoint.
 *
 * Boot order: validate config -> connect dependencies -> migrate (optional) ->
 * serve GraphQL. Errors during boot are fatal; the process exits non-zero so the
 * orchestrator restarts it instead of serving a half-initialised state.
 */
import { fileURLToPath } from 'node:url';
import { createLogger, createRedis, JsonCache, startSubgraphServer } from '@lib/core';
import { runMigrationsIfEnabled } from '@lib/db';
import { env, tokenConfig } from './env.js';
import { database } from './db/client.js';
import { resolvers, typeDefs } from './schema.js';
import { createCatalogContextFactory } from './context.js';

const logger = createLogger({ name: 'catalog', level: env.LOG_LEVEL });
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

await runMigrationsIfEnabled({
  enabled: env.RUN_MIGRATIONS,
  db: database.db,
  migrationsFolder,
  logger,
});

const redis = createRedis(env.REDIS_URL, logger);
const cache = new JsonCache(redis, 'catalog');

await startSubgraphServer({
  name: 'catalog',
  port: env.port,
  typeDefs,
  resolvers,
  logger,
  operationLimits: {
    maxDepth: env.GRAPHQL_MAX_DEPTH,
    maxAliases: env.GRAPHQL_MAX_ALIASES,
    maxRootFields: env.GRAPHQL_MAX_ROOT_FIELDS,
  },
  buildContext: createCatalogContextFactory({
    cache,
    logger,
    tokenConfig,
    bookCacheTtlSeconds: env.BOOK_CACHE_TTL_SECONDS,
  }),
  healthChecks: {
    postgres: database.ping,
    redis: async () => {
      await redis.ping();
    },
  },
  onShutdown: [database.close, () => redis.quit()],
});

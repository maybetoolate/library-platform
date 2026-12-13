/**
 * Circulation service entrypoint.
 */
import { fileURLToPath } from 'node:url';
import {
  createLogger,
  createRedis,
  createServiceClient,
  JsonCache,
  signServiceToken,
  startSubgraphServer,
} from '@lib/core';
import { runMigrationsIfEnabled } from '@lib/db';
import { RabbitEventBus } from '@lib/messaging';
import { env, policy, tokenConfig } from './env.js';
import { database } from './db/client.js';
import { resolvers, typeDefs } from './schema.js';
import { createCirculationContextFactory } from './context.js';
import { CirculationRepository } from './repository/circulation.repository.js';
import { BookDirectory } from './clients/book-directory.js';
import { MemberDirectory } from './clients/member-directory.js';
import { CirculationEventPublisher } from './events/publisher.js';
import { createMemberEventsHandler, MEMBER_EVENTS_QUEUE } from './events/consumer.js';
import { CirculationService } from './service/circulation.service.js';
import { CirculationTasks } from './jobs/tasks.js';
import { startCirculationWorkers, type CirculationWorkers } from './jobs/workers.js';

const logger = createLogger({ name: 'circulation', level: env.LOG_LEVEL });
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

await runMigrationsIfEnabled({
  enabled: env.RUN_MIGRATIONS,
  db: database.db,
  migrationsFolder,
  logger,
});

const redis = createRedis(env.REDIS_URL, logger);
const repository = new CirculationRepository(database.db);

const eventBus = new RabbitEventBus({
  url: env.RABBITMQ_URL,
  producer: 'circulation',
  logger,
});
const events = new CirculationEventPublisher(eventBus, logger);

// Service tokens let circulation validate members synchronously when a
// projection is missing or stale. The token is short-lived and re-signed per call.
const tokenFactory = (): Promise<string> =>
  signServiceToken('circulation', tokenConfig, env.SERVICE_TOKEN_TTL);

const membersClient = createServiceClient({
  name: 'members',
  url: env.MEMBERS_SERVICE_URL,
  token: tokenFactory,
  logger,
});
const catalogClient = createServiceClient({
  name: 'catalog',
  url: env.CATALOG_SERVICE_URL,
  token: tokenFactory,
  logger,
});

const members = new MemberDirectory({
  client: membersClient,
  repository,
  logger,
  cacheTtlSeconds: env.MEMBER_SNAPSHOT_CACHE_TTL_SECONDS,
});
const books = new BookDirectory(
  catalogClient,
  new JsonCache(redis, 'circulation:book-titles'),
  env.BOOK_TITLE_CACHE_TTL_SECONDS,
  logger,
);

const circulation = new CirculationService({
  repository,
  members,
  books,
  events,
  policy,
  logger,
});

const services = { circulation };
const tasks = new CirculationTasks(circulation, logger);

// Consumers and workers are optional for serving reads. Report failures to
// /readyz rather than preventing the process from starting.
try {
  await eventBus.subscribe({
    queue: MEMBER_EVENTS_QUEUE,
    patterns: ['member.*'],
    handler: createMemberEventsHandler(members, logger),
  });
} catch (error) {
  logger.error({ err: error }, 'could not register member event consumer');
}

let workers: CirculationWorkers | null = null;
if (env.RUN_WORKERS) {
  try {
    workers = await startCirculationWorkers({
      redisUrl: env.REDIS_URL,
      tasks,
      logger,
    });
  } catch (error) {
    logger.error({ err: error }, 'could not start circulation workers');
  }
}

await startSubgraphServer({
  name: 'circulation',
  port: env.port,
  typeDefs,
  resolvers,
  logger,
  operationLimits: {
    maxDepth: env.GRAPHQL_MAX_DEPTH,
    maxAliases: env.GRAPHQL_MAX_ALIASES,
    maxRootFields: env.GRAPHQL_MAX_ROOT_FIELDS,
  },
  buildContext: createCirculationContextFactory({
    repository,
    services,
    logger,
    tokenConfig,
  }),
  healthChecks: {
    postgres: database.ping,
    redis: async () => {
      await redis.ping();
    },
    rabbitmq: () => eventBus.connect(),
  },
  onShutdown: [
    ...(workers ? [workers.close] : []),
    () => eventBus.close(),
    () => redis.quit(),
    database.close,
  ],
});

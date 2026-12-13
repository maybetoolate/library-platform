/**
 * Notifications service entrypoint.
 */
import { fileURLToPath } from 'node:url';
import { createLogger, createRedis, startSubgraphServer } from '@lib/core';
import { runMigrationsIfEnabled } from '@lib/db';
import { RabbitEventBus } from '@lib/messaging';
import { env, tokenConfig } from './env.js';
import { database } from './db/client.js';
import { resolvers, typeDefs } from './schema.js';
import { createNotificationsContextFactory } from './context.js';
import { NotificationsRepository } from './repository/notifications.repository.js';
import { NotificationsService } from './service/notifications.service.js';
import { createEmailTransport } from './lib/email-transport.js';
import {
  createNotificationEventHandler,
  NOTIFICATION_EVENTS_QUEUE,
  NOTIFICATION_EVENT_PATTERNS,
} from './events/consumer.js';
import { createDeliveryQueue, createDeliveryScheduler } from './jobs/queue.js';
import { startNotificationWorkers, type NotificationWorkers } from './jobs/workers.js';

const logger = createLogger({ name: 'notifications', level: env.LOG_LEVEL });
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

await runMigrationsIfEnabled({
  enabled: env.RUN_MIGRATIONS,
  db: database.db,
  migrationsFolder,
  logger,
});

const redis = createRedis(env.REDIS_URL, logger);
const repository = new NotificationsRepository(database.db);

const queue = createDeliveryQueue(env.REDIS_URL);
const transport = createEmailTransport({
  smtpUrl: env.SMTP_URL,
  from: env.MAIL_FROM,
  logger,
});

const notifications = new NotificationsService({
  repository,
  transport,
  scheduler: createDeliveryScheduler(queue),
  logger,
  retentionDays: env.NOTIFICATION_RETENTION_DAYS,
});
const services = { notifications };

const eventBus = new RabbitEventBus({
  url: env.RABBITMQ_URL,
  producer: 'notifications',
  logger,
});

try {
  await eventBus.subscribe({
    queue: NOTIFICATION_EVENTS_QUEUE,
    patterns: NOTIFICATION_EVENT_PATTERNS,
    handler: createNotificationEventHandler(notifications, logger),
  });
} catch (error) {
  logger.error({ err: error }, 'could not register notification event consumer');
}

let workers: NotificationWorkers | null = null;
if (env.RUN_WORKERS) {
  try {
    workers = await startNotificationWorkers({
      redisUrl: env.REDIS_URL,
      queue,
      service: notifications,
      logger,
      cleanupIntervalMs: 24 * 60 * 60 * 1_000,
    });
  } catch (error) {
    logger.error({ err: error }, 'could not start notification workers');
  }
}

await startSubgraphServer({
  name: 'notifications',
  port: env.port,
  typeDefs,
  resolvers,
  logger,
  operationLimits: {
    maxDepth: env.GRAPHQL_MAX_DEPTH,
    maxAliases: env.GRAPHQL_MAX_ALIASES,
    maxRootFields: env.GRAPHQL_MAX_ROOT_FIELDS,
  },
  buildContext: createNotificationsContextFactory({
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
    () => queue.close(),
    () => transport.close(),
    () => eventBus.close(),
    () => redis.quit(),
    database.close,
  ],
});

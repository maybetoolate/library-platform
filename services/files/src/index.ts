/**
 * Files service entrypoint.
 */
import { fileURLToPath } from 'node:url';
import { createLogger, createRedis, startSubgraphServer } from '@lib/core';
import { runMigrationsIfEnabled } from '@lib/db';
import { RabbitEventBus } from '@lib/messaging';
import { ObjectStorage } from '@lib/storage';
import { env, storageConfig, tokenConfig, uploadLimits } from './env.js';
import { database } from './db/client.js';
import { resolvers, typeDefs } from './schema.js';
import { createFilesContextFactory } from './context.js';
import { FilesRepository } from './repository/files.repository.js';
import { FilesEventPublisher } from './events/publisher.js';
import { FilesService } from './service/files.service.js';
import { FilesTasks } from './jobs/tasks.js';
import { startFilesWorkers, type FilesWorkers } from './jobs/workers.js';
import { ClamAvScanner } from './domain/malware.js';

const logger = createLogger({ name: 'files', level: env.LOG_LEVEL });
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

await runMigrationsIfEnabled({
  enabled: env.RUN_MIGRATIONS,
  db: database.db,
  migrationsFolder,
  logger,
});

const redis = createRedis(env.REDIS_URL, logger);
const storage = new ObjectStorage(storageConfig);

// Creating the bucket is idempotent and cheap. A missing bucket at boot is not
// fatal: /readyz reports it so an orchestrator can restart once Garage is up.
storage.ensureBucket().catch((error: unknown) => {
  logger.error({ err: error }, 'could not ensure the storage bucket exists');
});

const repository = new FilesRepository(database.db);
const eventBus = new RabbitEventBus({
  url: env.RABBITMQ_URL,
  producer: 'files',
  logger,
});
const events = new FilesEventPublisher(eventBus, logger);

const scanner = env.CLAMAV_HOST
  ? new ClamAvScanner({
      host: env.CLAMAV_HOST,
      port: env.CLAMAV_PORT,
      timeoutMs: env.CLAMAV_TIMEOUT_MS,
    })
  : null;
if (!scanner) {
  logger.warn('CLAMAV_HOST is not set; uploads will not be malware scanned');
}

const files = new FilesService({
  repository,
  storage,
  events,
  limits: uploadLimits,
  uploadUrlTtlSeconds: env.UPLOAD_URL_TTL_SECONDS,
  downloadUrlTtlSeconds: env.DOWNLOAD_URL_TTL_SECONDS,
  scanner,
  logger,
});
const services = { files };
const tasks = new FilesTasks(files, logger);

eventBus.connect().catch((error: unknown) => {
  logger.error({ err: error }, 'initial rabbitmq connection failed');
});

let workers: FilesWorkers | null = null;
if (env.RUN_WORKERS) {
  try {
    workers = await startFilesWorkers({
      redisUrl: env.REDIS_URL,
      tasks,
      logger,
      gcIntervalMinutes: env.UPLOAD_GC_INTERVAL_MINUTES,
    });
  } catch (error) {
    logger.error({ err: error }, 'could not start files workers');
  }
}

await startSubgraphServer({
  name: 'files',
  port: env.port,
  typeDefs,
  resolvers,
  logger,
  operationLimits: {
    maxDepth: env.GRAPHQL_MAX_DEPTH,
    maxAliases: env.GRAPHQL_MAX_ALIASES,
    maxRootFields: env.GRAPHQL_MAX_ROOT_FIELDS,
  },
  buildContext: createFilesContextFactory({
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
    storage: () => storage.ensureBucket(),
  },
  onShutdown: [
    ...(workers ? [workers.close] : []),
    () => eventBus.close(),
    () => redis.quit(),
    database.close,
  ],
});

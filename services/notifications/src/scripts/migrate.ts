/**
 * Standalone migration runner for notifications.
 */
import { createLogger } from '@lib/core';
import { resolveMigrationsFolder, runMigrations } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

const logger = createLogger({ name: 'notifications:migrate', level: env.LOG_LEVEL });
const migrationsFolder = resolveMigrationsFolder(import.meta.url);

try {
  await runMigrations(database.db, migrationsFolder);
  logger.info('notifications migrations applied');
} finally {
  await database.close();
}

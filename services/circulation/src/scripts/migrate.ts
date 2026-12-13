/**
 * Standalone migration runner for deployments where migrations are not applied
 * at boot (`RUN_MIGRATIONS=false`).
 */
import { createLogger } from '@lib/core';
import { resolveMigrationsFolder, runMigrations } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

const logger = createLogger({ name: 'circulation:migrate', level: env.LOG_LEVEL });
const migrationsFolder = resolveMigrationsFolder(import.meta.url);

try {
  await runMigrations(database.db, migrationsFolder);
  logger.info('circulation migrations applied');
} finally {
  await database.close();
}

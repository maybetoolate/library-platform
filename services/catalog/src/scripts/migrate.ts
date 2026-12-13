/**
 * Standalone migration command (`pnpm db:migrate`).
 *
 * Useful in CI/CD where migrations run as a job before the new service version
 * is rolled out (recommended over boot-time migrations in production).
 */
import { createLogger, loadDotenv } from '@lib/core';
import { resolveMigrationsFolder, runMigrations } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

loadDotenv();
const logger = createLogger({ name: 'catalog:migrate', level: env.LOG_LEVEL });
const migrationsFolder = resolveMigrationsFolder(import.meta.url);

try {
  await runMigrations(database.db, migrationsFolder);
  logger.info('catalog migrations applied');
} finally {
  await database.close();
}

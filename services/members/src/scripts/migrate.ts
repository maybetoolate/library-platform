/**
 * Standalone migration command (`pnpm db:migrate`).
 */
import { createLogger } from '@lib/core';
import { resolveMigrationsFolder, runMigrations } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

const logger = createLogger({ name: 'members:migrate', level: env.LOG_LEVEL });
const migrationsFolder = resolveMigrationsFolder(import.meta.url);

try {
  await runMigrations(database.db, migrationsFolder);
  logger.info('members migrations applied');
} finally {
  await database.close();
}

/**
 * Standalone migration command (`pnpm db:migrate`).
 *
 * Useful in CI/CD where migrations run as a job before the new service version
 * is rolled out (recommended over boot-time migrations in production).
 */
import { runMigrationsCommand } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

await runMigrationsCommand({
  service: 'catalog',
  importMetaUrl: import.meta.url,
  logLevel: env.LOG_LEVEL,
  database,
});

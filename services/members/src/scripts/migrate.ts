/**
 * Standalone migration command (`pnpm db:migrate`).
 */
import { runMigrationsCommand } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

await runMigrationsCommand({
  service: 'members',
  importMetaUrl: import.meta.url,
  logLevel: env.LOG_LEVEL,
  database,
});

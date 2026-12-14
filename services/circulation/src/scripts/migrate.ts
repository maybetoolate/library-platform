/**
 * Standalone migration runner for deployments where migrations are not applied
 * at boot (`RUN_MIGRATIONS=false`).
 */
import { runMigrationsCommand } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

await runMigrationsCommand({
  service: 'circulation',
  importMetaUrl: import.meta.url,
  logLevel: env.LOG_LEVEL,
  database,
});

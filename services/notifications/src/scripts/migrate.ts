/**
 * Standalone migration runner for notifications.
 */
import { runMigrationsCommand } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

await runMigrationsCommand({
  service: 'notifications',
  importMetaUrl: import.meta.url,
  logLevel: env.LOG_LEVEL,
  database,
});

/**
 * Standalone migration runner for the files service.
 */
import { runMigrationsCommand } from '@lib/db';
import { env } from '../env.js';
import { database } from '../db/client.js';

await runMigrationsCommand({
  service: 'files',
  importMetaUrl: import.meta.url,
  logLevel: env.LOG_LEVEL,
  database,
});

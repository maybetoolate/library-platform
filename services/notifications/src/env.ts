/**
 * Notifications service configuration.
 */
import { baseEnvSchema, booleanEnv, loadDotenv, loadEnv, tokenConfigFromEnv } from '@lib/core';
import { z } from 'zod';

loadDotenv();

const envSchema = baseEnvSchema.extend({
  NOTIFICATIONS_PORT: z.coerce.number().int().positive().default(4005),
  NOTIFICATIONS_DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  RABBITMQ_URL: z.string().min(1),
  RUN_MIGRATIONS: booleanEnv.default(true),
  RUN_WORKERS: booleanEnv.default(true),

  /** Empty means "log emails instead of sending" (development). */
  SMTP_URL: z.string().default(''),
  MAIL_FROM: z.string().default('Library <no-reply@library.local>'),
  NOTIFICATION_RETENTION_DAYS: z.coerce.number().int().min(1).max(3_650).default(90),
});

const parsed = loadEnv(envSchema);

export const env = {
  ...parsed,
  port: parsed.NOTIFICATIONS_PORT,
  databaseUrl: parsed.NOTIFICATIONS_DATABASE_URL,
};

export const tokenConfig = tokenConfigFromEnv(parsed);

/**
 * Notifications service configuration.
 */
import {
  baseEnvSchema,
  eventBusEnvSchema,
  loadDotenv,
  loadEnv,
  serviceEnvSchema,
  tokenConfigFromEnv,
  workerEnvSchema,
} from '@lib/core';
import { z } from 'zod';

loadDotenv();

const envSchema = baseEnvSchema.extend({
  ...serviceEnvSchema.shape,
  ...eventBusEnvSchema.shape,
  ...workerEnvSchema.shape,
  NOTIFICATIONS_PORT: z.coerce.number().int().positive().default(4005),
  NOTIFICATIONS_DATABASE_URL: z.string().min(1),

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

/**
 * Circulation service configuration.
 */
import { baseEnvSchema, booleanEnv, loadDotenv, loadEnv, tokenConfigFromEnv } from '@lib/core';
import { z } from 'zod';

loadDotenv();

const envSchema = baseEnvSchema.extend({
  CIRCULATION_PORT: z.coerce.number().int().positive().default(4003),
  CIRCULATION_DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  RABBITMQ_URL: z.string().min(1),
  MEMBERS_SERVICE_URL: z.string().min(1),
  CATALOG_SERVICE_URL: z.string().min(1),
  RUN_MIGRATIONS: booleanEnv.default(true),
  RUN_WORKERS: booleanEnv.default(true),
  SERVICE_TOKEN_TTL: z.string().default('60s'),

  /** Business policy. */
  LOAN_PERIOD_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  MAX_RENEWALS: z.coerce.number().int().min(0).max(10).default(2),
  DAILY_FINE_CENTS: z.coerce.number().int().min(0).default(25),
  FINE_BLOCK_THRESHOLD_CENTS: z.coerce.number().int().min(0).default(500),
  HOLD_READY_TTL_HOURS: z.coerce
    .number()
    .int()
    .min(1)
    .max(24 * 14)
    .default(48),
  DUE_SOON_DAYS: z.coerce.number().int().min(1).max(30).default(3),
  MEMBER_SNAPSHOT_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(30),
  BOOK_TITLE_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(300),
});

const parsed = loadEnv(envSchema);

export const env = {
  ...parsed,
  port: parsed.CIRCULATION_PORT,
  databaseUrl: parsed.CIRCULATION_DATABASE_URL,
};

export const tokenConfig = tokenConfigFromEnv(parsed);

export const policy = {
  loanPeriodDays: parsed.LOAN_PERIOD_DAYS,
  maxRenewals: parsed.MAX_RENEWALS,
  dailyFineCents: parsed.DAILY_FINE_CENTS,
  fineBlockThresholdCents: parsed.FINE_BLOCK_THRESHOLD_CENTS,
  holdReadyTtlHours: parsed.HOLD_READY_TTL_HOURS,
  dueSoonDays: parsed.DUE_SOON_DAYS,
};

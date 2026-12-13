/**
 * Catalog service configuration.
 */
import { loadDotenv, baseEnvSchema, booleanEnv, loadEnv, tokenConfigFromEnv } from '@lib/core';
import { z } from 'zod';

loadDotenv();

const envSchema = baseEnvSchema.extend({
  CATALOG_PORT: z.coerce.number().int().positive().default(4001),
  CATALOG_DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  RUN_MIGRATIONS: booleanEnv.default(true),
  /** Seconds a book row may stay cached in Redis. */
  BOOK_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(120),
});

const parsed = loadEnv(envSchema);

export const env = {
  ...parsed,
  port: parsed.CATALOG_PORT,
  databaseUrl: parsed.CATALOG_DATABASE_URL,
};

export const tokenConfig = tokenConfigFromEnv(parsed);

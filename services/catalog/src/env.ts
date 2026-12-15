/**
 * Catalog service configuration.
 */
import {
  loadDotenv,
  baseEnvSchema,
  serviceEnvSchema,
  loadEnv,
  serviceEnv,
  tokenConfigFromEnv,
} from '@lib/core';
import { z } from 'zod';

loadDotenv();

const envSchema = baseEnvSchema.extend({
  ...serviceEnvSchema.shape,
  CATALOG_PORT: z.coerce.number().int().positive().default(4001),
  CATALOG_DATABASE_URL: z.string().min(1),
  /** Seconds a book row may stay cached in Redis. */
  BOOK_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(120),
});

const parsed = loadEnv(envSchema);

export const env = serviceEnv(parsed, 'CATALOG_PORT', 'CATALOG_DATABASE_URL');

export const tokenConfig = tokenConfigFromEnv(parsed);

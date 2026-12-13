/**
 * Members service configuration.
 */
import { baseEnvSchema, booleanEnv, loadDotenv, loadEnv, tokenConfigFromEnv } from '@lib/core';
import { z } from 'zod';

loadDotenv();

const envSchema = baseEnvSchema.extend({
  MEMBERS_PORT: z.coerce.number().int().positive().default(4002),
  MEMBERS_DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  RABBITMQ_URL: z.string().min(1),
  RUN_MIGRATIONS: booleanEnv.default(true),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  /** Failed logins allowed per account inside the window before a temporary lock. */
  LOGIN_MAX_FAILURES: z.coerce.number().int().min(1).max(100).default(5),
  LOGIN_WINDOW_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  /** Lifetime of an emailed verification link. */
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  /** Public web app base URL used to build verification links. */
  PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  /** Cloudflare Turnstile secret; when set, registration requires a token. */
  TURNSTILE_SECRET: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  TURNSTILE_VERIFY_URL: z
    .string()
    .url()
    .default('https://challenges.cloudflare.com/turnstile/v0/siteverify'),
  ADMIN_EMAIL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().email().optional(),
  ),
  ADMIN_PASSWORD: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(10).optional(),
  ),
  ADMIN_DISPLAY_NAME: z.string().min(1).default('Library Admin'),
  /**
   * Development convenience. Bootstrap of the first administrator is disabled
   * outside development unless this is explicitly enabled.
   */
  ALLOW_ADMIN_BOOTSTRAP: booleanEnv.default(false),
});

const parsed = loadEnv(envSchema);

// The members service is the only token issuer: without its private key it can
// verify tokens but cannot log anyone in.
if (!parsed.JWT_PRIVATE_KEY) {
  console.error(
    'Invalid environment configuration:\n  - JWT_PRIVATE_KEY: required by the members service\n',
  );
  process.exit(1);
}

export const env = {
  ...parsed,
  port: parsed.MEMBERS_PORT,
  databaseUrl: parsed.MEMBERS_DATABASE_URL,
};

export const tokenConfig = tokenConfigFromEnv(parsed);

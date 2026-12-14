/**
 * Files service configuration.
 */
import {
  baseEnvSchema,
  booleanEnv,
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
  FILES_PORT: z.coerce.number().int().positive().default(4004),
  FILES_DATABASE_URL: z.string().min(1),

  S3_ENDPOINT: z.string().url(),
  S3_PUBLIC_ENDPOINT: z.string().url(),
  S3_REGION: z.string().default('garage'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: booleanEnv.default(true),

  UPLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  DOWNLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  MAX_UPLOAD_BYTES: z.coerce.number().int().min(1_024).default(26_214_400),
  MAX_AVATAR_BYTES: z.coerce.number().int().min(1_024).default(2_097_152),
  MAX_COVER_BYTES: z.coerce.number().int().min(1_024).default(5_242_880),
  UPLOAD_GC_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1_440).default(30),

  /**
   * ClamAV endpoint. When unset, uploads are not scanned; production should
   * always set it (the compose stack runs clamd in the full profile).
   */
  CLAMAV_HOST: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().min(1).optional(),
  ),
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65_535).default(3310),
  CLAMAV_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
});

const parsed = loadEnv(envSchema);

if (parsed.NODE_ENV === 'production' && !parsed.CLAMAV_HOST) {
  throw new Error('CLAMAV_HOST is required in production; refusing to serve unscanned uploads');
}

if (parsed.NODE_ENV === 'production') {
  const publicHost = new URL(parsed.S3_PUBLIC_ENDPOINT).hostname;
  if (publicHost === 'localhost' || publicHost === '127.0.0.1' || publicHost === '::1') {
    // Presigned URLs are handed to browsers; a loopback endpoint makes every
    // upload fail outside the host. Warn loudly instead of silently breaking.
    console.warn(
      `S3_PUBLIC_ENDPOINT points at ${publicHost} in production; presigned URLs must use a host clients can reach`,
    );
  }
}

export const env = {
  ...parsed,
  port: parsed.FILES_PORT,
  databaseUrl: parsed.FILES_DATABASE_URL,
};

export const tokenConfig = tokenConfigFromEnv(parsed);

export const storageConfig = {
  endpoint: parsed.S3_ENDPOINT,
  publicEndpoint: parsed.S3_PUBLIC_ENDPOINT,
  region: parsed.S3_REGION,
  bucket: parsed.S3_BUCKET,
  accessKeyId: parsed.S3_ACCESS_KEY_ID,
  secretAccessKey: parsed.S3_SECRET_ACCESS_KEY,
  forcePathStyle: parsed.S3_FORCE_PATH_STYLE,
};

export const uploadLimits = {
  maxUploadBytes: parsed.MAX_UPLOAD_BYTES,
  maxAvatarBytes: parsed.MAX_AVATAR_BYTES,
  maxCoverBytes: parsed.MAX_COVER_BYTES,
};

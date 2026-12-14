/**
 * Members service entrypoint.
 */
import { fileURLToPath } from 'node:url';
import {
  createLogger,
  createRedis,
  DAY_MS,
  HOUR_MS,
  operationLimitsFromEnv,
  SECOND_MS,
  startSubgraphServer,
} from '@lib/core';
import { runMigrationsIfEnabled } from '@lib/db';
import { RabbitEventBus } from '@lib/messaging';
import { env, tokenConfig } from './env.js';
import { database } from './db/client.js';
import { resolvers, typeDefs } from './schema.js';
import { createMembersContextFactory } from './context.js';
import { MembersRepository } from './repository/members.repository.js';
import { RefreshTokenStore } from './auth/refresh-token.store.js';
import { VerificationTokenStore } from './auth/verification-token.store.js';
import { LoginThrottle } from './auth/login-throttle.js';
import { TurnstileVerifier, allowAllCaptcha } from './auth/captcha.js';
import { AuthService } from './auth/auth.service.js';
import { MemberService } from './modules/member/member.service.js';
import { MembersEventPublisher } from './events.js';
import { bootstrapAdministrator } from './bootstrap.js';

const logger = createLogger({ name: 'members', level: env.LOG_LEVEL });

if (!env.TURNSTILE_SECRET && env.NODE_ENV === 'production') {
  logger.warn('TURNSTILE_SECRET is not set; registration has no CAPTCHA challenge');
}
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

await runMigrationsIfEnabled({
  enabled: env.RUN_MIGRATIONS,
  db: database.db,
  migrationsFolder,
  logger,
});

const redis = createRedis(env.REDIS_URL, logger);
const repository = new MembersRepository(database.db);

const eventBus = new RabbitEventBus({
  url: env.RABBITMQ_URL,
  producer: 'members',
  logger,
});
const events = new MembersEventPublisher(eventBus, logger);

const services = {
  auth: new AuthService({
    repository,
    events,
    tokens: new RefreshTokenStore(redis, (env.REFRESH_TOKEN_TTL_DAYS * DAY_MS) / SECOND_MS),
    tokenConfig,
    accessTokenTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
    throttle: new LoginThrottle(redis, {
      maxFailures: env.LOGIN_MAX_FAILURES,
      windowSeconds: env.LOGIN_WINDOW_SECONDS,
    }),
    verificationTokens: new VerificationTokenStore(
      redis,
      (env.EMAIL_VERIFICATION_TTL_HOURS * HOUR_MS) / SECOND_MS,
    ),
    verificationTokensTtlHours: env.EMAIL_VERIFICATION_TTL_HOURS,
    captcha: env.TURNSTILE_SECRET
      ? new TurnstileVerifier(env.TURNSTILE_SECRET, logger, env.TURNSTILE_VERIFY_URL)
      : allowAllCaptcha,
    publicAppUrl: env.PUBLIC_APP_URL,
  }),
  member: new MemberService(repository, events),
};

await bootstrapAdministrator({
  repository,
  email: env.ADMIN_EMAIL,
  password: env.ADMIN_PASSWORD,
  displayName: env.ADMIN_DISPLAY_NAME,
  logger,
  allowInProduction: env.ALLOW_ADMIN_BOOTSTRAP,
});

// The event bus is required for readiness but not for serving reads; connect in
// the background and let /readyz report the outage if RabbitMQ is down.
eventBus.connect().catch((error: unknown) => {
  logger.error({ err: error }, 'initial rabbitmq connection failed');
});

await startSubgraphServer({
  name: 'members',
  port: env.port,
  typeDefs,
  resolvers,
  logger,
  operationLimits: operationLimitsFromEnv(env),
  buildContext: createMembersContextFactory({
    repository,
    services,
    logger,
    tokenConfig,
  }),
  healthChecks: {
    postgres: database.ping,
    redis: async () => {
      await redis.ping();
    },
    rabbitmq: () => eventBus.connect(),
  },
  onShutdown: [database.close, () => redis.quit(), () => eventBus.close()],
});

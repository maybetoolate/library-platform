/**
 * @lib/core — shared building blocks for every service.
 *
 * Keep this package free of domain knowledge. It owns cross-cutting concerns:
 * configuration, logging, errors, authentication, pagination, GraphQL server
 * bootstrap, health checks and lifecycle handling.
 */
export * from './env.js';
export * from './collections.js';
export * from './duration.js';
export * from './logger.js';
export * from './errors.js';
export * from './redis.js';
export * from './metrics.js';
export * from './lifecycle.js';
export * from './auth/jwt.js';
export * from './auth/password.js';
export * from './auth/guards.js';
export * from './auth/context.js';
export * from './graphql/base.js';
export * from './graphql/loaders.js';
export * from './graphql/scalars.js';
export * from './graphql/pagination.js';
export * from './graphql/plugins.js';
export * from './graphql/server.js';
export * from './graphql/merge.js';
export * from './graphql/limits.js';
export * from './clients/service-client.js';
export * from './http/health.js';
export * from './validation.js';

/**
 * Standard Apollo subgraph HTTP server.
 *
 * Keeps every subgraph consistent: JSON body limits, request ids, health
 * endpoints, structured error mapping, operation logging and graceful shutdown.
 */
import { ApolloServer } from '@apollo/server';
import type { ApolloServerPlugin } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express5';
import { buildSubgraphSchema } from '@apollo/subgraph';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { DocumentNode } from 'graphql';
import type { Logger } from '../logger.js';
import { resolveRequestId, type BaseContext, type RequestLike } from '../auth/context.js';
import { installGracefulShutdown } from '../lifecycle.js';
import { registerHealthRoutes, type HealthCheck } from '../http/health.js';
import { formatGraphQLError, operationLoggingPlugin } from './plugins.js';
import { createOperationLimitsRule, type OperationLimits } from './limits.js';
import { graphqlMetricsPlugin, metricsMiddleware, registerMetricsRoute } from '../metrics.js';

/** Resolver map shape accepted by `buildSubgraphSchema`. */
export type Resolvers = Record<string, Record<string, unknown>>;

export interface SubgraphServerOptions<C extends BaseContext> {
  name: string;
  port: number;
  typeDefs: DocumentNode;
  resolvers: Resolvers;
  logger: Logger;
  buildContext: (request: RequestLike) => Promise<C>;
  healthChecks?: Record<string, HealthCheck>;
  plugins?: ApolloServerPlugin<C>[];
  /** Enables GraphQL introspection; defaults to enabled outside production. */
  introspection?: boolean;
  /** Operation shape limits; defaults are conservative and can be tuned per service. */
  operationLimits?: OperationLimits;
  /** Extra cleanup hooks (database pools, queues, brokers). */
  onShutdown?: Array<() => Promise<unknown> | unknown>;
}

export interface RunningSubgraphServer {
  app: Express;
  /** Stops the HTTP server and Apollo without running process shutdown hooks. */
  close: () => Promise<void>;
}

const BODY_PARSER_FAILURES: Record<string, { status: number; message: string; code: string }> = {
  'entity.too.large': {
    status: 413,
    message: 'Request body is too large',
    code: 'BAD_USER_INPUT',
  },
  'entity.parse.failed': {
    status: 400,
    message: 'Malformed JSON request body',
    code: 'BAD_REQUEST',
  },
};

export async function startSubgraphServer<C extends BaseContext>(
  options: SubgraphServerOptions<C>,
): Promise<RunningSubgraphServer> {
  const app = express();
  app.disable('x-powered-by');

  registerHealthRoutes(app, {
    service: options.name,
    checks: options.healthChecks ?? {},
  });
  registerMetricsRoute(app);
  app.use(metricsMiddleware(options.name));

  // Assign the request id before Apollo builds the context. Reuse the same
  // validator as the context builder so untrusted headers cannot poison logs.
  app.use((request, response, next) => {
    const requestId = resolveRequestId({
      headers: request.headers as Record<string, string | string[] | undefined>,
    });
    request.headers['x-request-id'] = requestId;
    response.setHeader('x-request-id', requestId);
    next();
  });

  // Aligned with nginx and the Apollo Router (2 MB). A body-parser failure is
  // translated into the GraphQL error envelope instead of Express HTML.
  app.use(express.json({ limit: '2mb' }));

  app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    const bodyError = error as { type?: string; status?: number };
    const failure = bodyError.type ? BODY_PARSER_FAILURES[bodyError.type] : undefined;
    if (failure) {
      response.status(failure.status).json({
        errors: [{ message: failure.message, extensions: { code: failure.code } }],
      });
      return;
    }
    next(error);
  });

  const apollo = new ApolloServer<C>({
    schema: buildSubgraphSchema([
      {
        typeDefs: options.typeDefs,
        resolvers: options.resolvers as never,
      },
    ]),
    introspection: options.introspection ?? process.env.NODE_ENV !== 'production',
    validationRules: [createOperationLimitsRule(options.operationLimits)],
    formatError: formatGraphQLError(options.logger),
    plugins: [
      operationLoggingPlugin<C>(),
      graphqlMetricsPlugin<C>(options.name),
      ...(options.plugins ?? []),
    ],
  });

  await apollo.start();

  app.use(
    '/graphql',
    expressMiddleware(apollo, {
      context: async ({ req }) =>
        options.buildContext({
          headers: req.headers as Record<string, string | string[] | undefined>,
        }),
    }),
  );

  const httpServer = app.listen(options.port, '0.0.0.0', () => {
    options.logger.info({ port: options.port }, `${options.name} subgraph listening`);
  });

  const close = async (): Promise<void> => {
    await new Promise<void>((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
    await apollo.stop();
  };

  installGracefulShutdown({
    logger: options.logger,
    tasks: [close, ...(options.onShutdown ?? [])],
  });

  return { app, close };
}

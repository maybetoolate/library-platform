/**
 * Prometheus metrics for every subgraph.
 *
 * Metrics are exposed on the service port at `/metrics`, which is only
 * reachable on the private backend network (nginx proxies just `/graphql` and
 * `/readyz`). Labels are deliberately low-cardinality: HTTP routes are
 * normalized and GraphQL operation names are never used, because a client can
 * invent unbounded names.
 */
import type { Express, NextFunction, Request, Response } from 'express';
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import type { ApolloServerPlugin, BaseContext } from '@apollo/server';

export const metricsRegistry = new Registry();
collectDefaultMetrics({ register: metricsRegistry, prefix: 'library_' });

const httpDuration = new Histogram({
  name: 'library_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['service', 'method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

const graphqlOperations = new Counter({
  name: 'library_graphql_operations_total',
  help: 'GraphQL operations by type and outcome',
  labelNames: ['service', 'type', 'outcome'],
  registers: [metricsRegistry],
});

const graphqlDuration = new Histogram({
  name: 'library_graphql_operation_duration_seconds',
  help: 'GraphQL operation duration in seconds',
  labelNames: ['service', 'type'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

/** Keeps label cardinality bounded regardless of client-supplied paths. */
export function normalizeRoute(path: string): string {
  if (path === '/graphql') return '/graphql';
  if (path === '/healthz') return '/healthz';
  if (path === '/readyz') return '/readyz';
  if (path === '/metrics') return '/metrics';
  return 'other';
}

/** Express middleware recording request latency and status. */
export function metricsMiddleware(service: string) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const startedAt = process.hrtime.bigint();
    response.on('finish', () => {
      const seconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
      httpDuration.observe(
        {
          service,
          method: request.method,
          route: normalizeRoute(request.path),
          status: String(response.statusCode),
        },
        seconds,
      );
    });
    next();
  };
}

/** Apollo plugin recording operation counts and latency without operation names. */
export function graphqlMetricsPlugin<C extends BaseContext>(
  service: string,
): ApolloServerPlugin<C> {
  return {
    async requestDidStart({ request }) {
      const startedAt = process.hrtime.bigint();
      const type = request.operationName ? 'operation' : 'anonymous';
      return {
        async willSendResponse({ errors }) {
          const outcome = errors && errors.length > 0 ? 'error' : 'ok';
          graphqlOperations.inc({ service, type, outcome });
          graphqlDuration.observe(
            { service, type },
            Number(process.hrtime.bigint() - startedAt) / 1_000_000_000,
          );
        },
      };
    },
  };
}

/** Exposes the registry for Prometheus scrapes. */
export function registerMetricsRoute(app: Express): void {
  app.get('/metrics', async (_request: Request, response: Response) => {
    response.setHeader('content-type', metricsRegistry.contentType);
    response.send(await metricsRegistry.metrics());
  });
}

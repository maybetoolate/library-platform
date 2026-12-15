/**
 * Health and readiness endpoints.
 *
 * `/healthz` answers liveness (the process is running). `/readyz` probes every
 * declared dependency and returns 503 when any probe fails, which is what
 * orchestrators should use before routing traffic.
 */
import type { Express, RequestHandler } from 'express';

export type HealthCheck = () => Promise<unknown> | unknown;

/** Readiness probe for a dependency that exposes a `ping` method. */
export function pingCheck(target: { ping: () => Promise<unknown> }): HealthCheck {
  return () => target.ping();
}

/**
 * Readiness probes for the PostgreSQL and Redis clients every service owns,
 * plus any service-specific probes (broker, object storage).
 *
 * The two universal dependency names stay consistent while each service names
 * only the extra dependencies it actually has.
 */
export function serviceHealthChecks<
  TExtra extends Record<string, HealthCheck> = Record<never, HealthCheck>,
>(
  database: { ping: () => Promise<unknown> },
  redis: { ping: () => Promise<unknown> },
  extra?: TExtra,
): { postgres: HealthCheck; redis: HealthCheck } & TExtra {
  return { postgres: pingCheck(database), redis: pingCheck(redis), ...extra } as {
    postgres: HealthCheck;
    redis: HealthCheck;
  } & TExtra;
}

export interface HealthRoutesOptions {
  service: string;
  checks: Record<string, HealthCheck>;
  timeoutMs?: number;
}

function withTimeout(check: HealthCheck, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs);
    Promise.resolve()
      .then(check)
      .then(
        () => {
          clearTimeout(timer);
          resolve();
        },
        (error) => {
          clearTimeout(timer);
          reject(error);
        },
      );
  });
}

export function registerHealthRoutes(app: Express, options: HealthRoutesOptions): void {
  const timeoutMs = options.timeoutMs ?? 3_000;

  const liveness: RequestHandler = (_request, response) => {
    response.json({
      status: 'ok',
      service: options.service,
      uptimeSeconds: Math.floor(process.uptime()),
    });
  };

  const readiness: RequestHandler = async (_request, response) => {
    const names = Object.keys(options.checks);
    const results = await Promise.allSettled(
      names.map((name) => withTimeout(options.checks[name] ?? (() => undefined), timeoutMs)),
    );

    const checks: Record<string, 'ok' | string> = {};
    let healthy = true;

    results.forEach((result, index) => {
      const name = names[index] ?? 'unknown';
      if (result.status === 'fulfilled') {
        checks[name] = 'ok';
      } else {
        healthy = false;
        checks[name] = result.reason instanceof Error ? result.reason.message : 'failed';
      }
    });

    response.status(healthy ? 200 : 503).json({
      status: healthy ? 'ready' : 'not_ready',
      service: options.service,
      checks,
    });
  };

  app.get('/healthz', liveness);
  app.get('/readyz', readiness);
}

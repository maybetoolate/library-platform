/**
 * Minimal typed GraphQL client for trusted service-to-service calls.
 *
 * Used sparingly: synchronous calls are reserved for validation that cannot be
 * eventually consistent (for example, refreshing a missing member snapshot in
 * the circulation service). Failures surface as `DEPENDENCY_UNAVAILABLE` so the
 * calling resolver can decide whether to degrade or reject the request.
 */
import { AppError, ErrorCodes, Errors } from '../errors.js';
import type { Logger } from '../logger.js';

export interface ServiceClientOptions {
  /** Human readable dependency name, used in errors and logs. */
  name: string;
  /** Internal GraphQL endpoint, e.g. `http://members:4002/graphql`. */
  url: string;
  /** Returns a short-lived service token. */
  token: () => Promise<string>;
  logger: Logger;
  timeoutMs?: number;
  maxAttempts?: number;
}

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
}

export interface ServiceClient {
  query<T>(query: string, variables?: Record<string, unknown>): Promise<T>;
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Domain codes whose messages are safe to relay from a trusted service. */
const SAFE_CODES = new Set<string>([
  ErrorCodes.UNAUTHENTICATED,
  ErrorCodes.FORBIDDEN,
  ErrorCodes.BAD_USER_INPUT,
  ErrorCodes.NOT_FOUND,
  ErrorCodes.CONFLICT,
  ErrorCodes.RATE_LIMITED,
]);

export function createServiceClient(options: ServiceClientOptions): ServiceClient {
  const timeoutMs = options.timeoutMs ?? 5_000;
  const maxAttempts = options.maxAttempts ?? 3;

  return {
    async query<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
      let lastError: unknown;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const token = await options.token();
          const response = await fetch(options.url, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ query, variables }),
            signal: AbortSignal.timeout(timeoutMs),
          });

          if (!response.ok) {
            // Retry server-side failures; a 4xx is a permanent client/config
            // problem and retrying only adds latency.
            if (response.status >= 500) {
              throw new Error(`Dependency returned HTTP ${response.status}`);
            }
            throw Errors.dependency(
              options.name,
              new Error(`Dependency returned HTTP ${response.status}`),
            );
          }

          const body = (await response.json()) as GraphQLResponse<T>;

          if (body.errors && body.errors.length > 0) {
            const first = body.errors[0];
            if (!first) throw new Error('Unknown GraphQL error');
            const code = first.extensions?.code;
            if (typeof code === 'string' && SAFE_CODES.has(code)) {
              throw new AppError(code, first.message);
            }
            // Do not relay arbitrary remote text (stack traces, SQL errors).
            throw Errors.dependency(options.name, new Error(first.message));
          }

          if (body.data === undefined || body.data === null) {
            throw new Error('Dependency returned no data');
          }

          return body.data;
        } catch (error) {
          if (error instanceof AppError) throw error;
          lastError = error;
          options.logger.warn(
            { err: error, dependency: options.name, attempt, maxAttempts },
            'service call failed',
          );
          if (attempt < maxAttempts) await delay(150 * attempt);
        }
      }

      throw Errors.dependency(options.name, lastError);
    },
  };
}

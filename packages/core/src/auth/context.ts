/**
 * Per-request GraphQL context construction shared by all subgraphs.
 */
import { randomUUID } from 'node:crypto';
import type { Logger } from '../logger.js';
import { Errors } from '../errors.js';
import { readBearerToken, verifyAccessToken, type AuthUser, type TokenConfig } from './jwt.js';

export interface RequestLike {
  headers: Record<string, string | string[] | undefined>;
}

export interface BaseContext {
  auth: AuthUser | null;
  requestId: string;
  logger: Logger;
}

/** Reads the first value of a possibly repeated request header. */
function headerValue(request: RequestLike, name: string): string | undefined {
  const header = request.headers[name];
  return Array.isArray(header) ? header[0] : header;
}

/** Accepts only reasonably shaped request ids from untrusted callers. */
export function resolveRequestId(request: RequestLike): string {
  const value = headerValue(request, 'x-request-id');
  if (value && /^[A-Za-z0-9._:-]{8,128}$/.test(value)) return value;
  return randomUUID();
}

/**
 * Builds the base context by verifying the bearer token, if present.
 *
 * A malformed or expired token is an authentication error rather than an
 * anonymous request: silently downgrading would hide client bugs.
 */
export function createContextBuilder(deps: { logger: Logger; tokenConfig: TokenConfig }) {
  return async (request: RequestLike): Promise<BaseContext> => {
    const requestId = resolveRequestId(request);
    const logger = deps.logger.child({ requestId });
    const token = readBearerToken(headerValue(request, 'authorization'));
    let auth: AuthUser | null = null;

    if (token) {
      try {
        auth = await verifyAccessToken(token, deps.tokenConfig);
      } catch (error) {
        logger.debug({ err: error }, 'rejected bearer token');
        throw Errors.unauthenticated('Invalid or expired access token');
      }
    }

    return { auth, requestId, logger };
  };
}

export interface ServiceContextOptions<TLoaders, TServices> {
  logger: Logger;
  tokenConfig: TokenConfig;
  /** Process-wide service objects; safe to reuse across requests. */
  services: TServices;
  /** Per-request DataLoaders. Called once for every request. */
  createLoaders: () => TLoaders;
}

/**
 * Builds a subgraph context factory.
 *
 * Auth verification and the request-scoped logger are identical everywhere;
 * each service only contributes its service objects and per-request loaders.
 */
export function createServiceContextFactory<TLoaders, TServices>(
  deps: ServiceContextOptions<TLoaders, TServices>,
): (request: RequestLike) => Promise<BaseContext & { loaders: TLoaders; services: TServices }> {
  const buildBaseContext = createContextBuilder({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
  });

  return async (request) => {
    const base = await buildBaseContext(request);
    return { ...base, loaders: deps.createLoaders(), services: deps.services };
  };
}

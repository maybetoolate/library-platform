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

/** Accepts only reasonably shaped request ids from untrusted callers. */
export function resolveRequestId(request: RequestLike): string {
  const header = request.headers['x-request-id'];
  const value = Array.isArray(header) ? header[0] : header;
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
    const header = request.headers.authorization;
    const authorization = Array.isArray(header) ? header[0] : header;

    const token = readBearerToken(authorization);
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

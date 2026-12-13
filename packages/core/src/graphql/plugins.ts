/**
 * Apollo Server plugins and error formatting.
 */
import { GraphQLError, type GraphQLFormattedError } from 'graphql';
import type { ApolloServerPlugin } from '@apollo/server';
import { AppError, ErrorCodes } from '../errors.js';
import type { Logger } from '../logger.js';

interface LoggingContext {
  requestId: string;
  logger: Logger;
}

/** Logs one line per GraphQL operation with latency and error codes. */
export function operationLoggingPlugin<C extends LoggingContext>(): ApolloServerPlugin<C> {
  return {
    async requestDidStart() {
      const startedAt = performance.now();
      return {
        async willSendResponse({ contextValue, operationName, errors, response }) {
          const codes = (errors ?? []).map(
            (error) => (error.extensions?.code as string | undefined) ?? 'UNKNOWN',
          );
          contextValue.logger.info(
            {
              operationName: operationName ?? 'anonymous',
              durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
              errorCodes: codes,
              errorCount: codes.length,
              httpStatus: response.http.status,
            },
            'graphql operation',
          );
        },
      };
    },
  };
}

/**
 * GraphQL error codes whose messages are safe to return to clients.
 *
 * Everything else is masked, including GraphQLError instances constructed by
 * resolvers or libraries that accidentally embed internal detail.
 */
const PASS_THROUGH_CODES = new Set<string>([
  ErrorCodes.UNAUTHENTICATED,
  ErrorCodes.FORBIDDEN,
  ErrorCodes.BAD_USER_INPUT,
  ErrorCodes.NOT_FOUND,
  ErrorCodes.CONFLICT,
  ErrorCodes.RATE_LIMITED,
  ErrorCodes.DEPENDENCY_UNAVAILABLE,
  'GRAPHQL_VALIDATION_FAILED',
  'GRAPHQL_PARSE_FAILED',
  'BAD_REQUEST',
  'PERSISTED_QUERY_NOT_FOUND',
  'PERSISTED_QUERY_NOT_SUPPORTED',
  'OPERATION_RESOLUTION_FAILURE',
  'INVALID_GRAPHQL_REQUEST',
]);

/**
 * Maps AppError instances to GraphQL extensions and masks unexpected errors.
 *
 * Apollo's own validation and parsing errors already carry codes and safe
 * messages, so they pass through untouched.
 */
export function formatGraphQLError(logger: Logger) {
  return (formatted: GraphQLFormattedError, error: unknown): GraphQLFormattedError => {
    const original = error instanceof GraphQLError ? (error.originalError ?? error) : error;

    if (original instanceof AppError) {
      // `details` may contain internal state, so only expose it together with
      // an explicitly exposed message.
      const details = original.expose && original.details ? { details: original.details } : {};
      return {
        ...formatted,
        message: original.expose ? original.message : 'Internal server error',
        extensions: {
          ...formatted.extensions,
          code: original.code,
          ...details,
        },
      };
    }

    if (error instanceof GraphQLError) {
      const code = error.extensions?.code;
      if (typeof code === 'string' && PASS_THROUGH_CODES.has(code)) {
        return formatted;
      }
    }

    logger.error({ err: error }, 'unhandled GraphQL error');
    return {
      message: 'Internal server error',
      locations: formatted.locations,
      path: formatted.path,
      extensions: { code: ErrorCodes.INTERNAL_SERVER_ERROR },
    };
  };
}

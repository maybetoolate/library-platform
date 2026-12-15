/**
 * Error model shared by every service.
 *
 * Domain code throws `AppError` instances. The GraphQL error formatter turns
 * them into machine-readable `extensions.code` values while unexpected errors
 * are masked and logged.
 */

/** Well-known error codes; services may add domain-specific codes as strings. */
export const ErrorCodes = {
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  BAD_USER_INPUT: 'BAD_USER_INPUT',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  DEPENDENCY_UNAVAILABLE: 'DEPENDENCY_UNAVAILABLE',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes] | (string & {});

/**
 * Domain codes whose messages may be returned to clients unchanged.
 *
 * Each one describes the caller's own request — authentication, validation, a
 * missing resource, a conflict or throttling — so relaying it cannot leak
 * internal detail. `DEPENDENCY_UNAVAILABLE` is deliberately excluded: it names
 * an internal system, so only the transport that observed the dependency
 * failure decides whether to forward it.
 */
export const CLIENT_SAFE_ERROR_CODES = [
  ErrorCodes.UNAUTHENTICATED,
  ErrorCodes.FORBIDDEN,
  ErrorCodes.BAD_USER_INPUT,
  ErrorCodes.NOT_FOUND,
  ErrorCodes.CONFLICT,
  ErrorCodes.RATE_LIMITED,
] as const;

export interface AppErrorOptions {
  /** Optional structured details exposed to clients. Never put secrets here. */
  details?: Record<string, unknown>;
  /** Underlying error, logged but never returned to clients. */
  cause?: unknown;
}

/**
 * An expected, client-visible error.
 *
 * `expose` controls whether the message is safe to return over GraphQL. All
 * `AppError`s are exposed by default; wrap internal failures instead of
 * constructing AppErrors with sensitive text.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly details?: Record<string, unknown>;
  readonly expose: boolean;

  constructor(
    code: ErrorCode,
    message: string,
    options: AppErrorOptions & { httpStatus?: number; expose?: boolean } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = options.httpStatus ?? defaultHttpStatus(code);
    this.details = options.details;
    this.expose = options.expose ?? true;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

function defaultHttpStatus(code: ErrorCode): number {
  switch (code) {
    case ErrorCodes.UNAUTHENTICATED:
      return 401;
    case ErrorCodes.FORBIDDEN:
      return 403;
    case ErrorCodes.NOT_FOUND:
      return 404;
    case ErrorCodes.CONFLICT:
      return 409;
    case ErrorCodes.RATE_LIMITED:
      return 429;
    case ErrorCodes.BAD_USER_INPUT:
      return 400;
    case ErrorCodes.DEPENDENCY_UNAVAILABLE:
      return 503;
    default:
      return 500;
  }
}

/** Small factory helpers keep resolvers readable. */
export const Errors = {
  unauthenticated(message = 'Authentication is required'): AppError {
    return new AppError(ErrorCodes.UNAUTHENTICATED, message);
  },
  forbidden(message = 'You are not allowed to perform this action'): AppError {
    return new AppError(ErrorCodes.FORBIDDEN, message);
  },
  badInput(message: string, details?: Record<string, unknown>): AppError {
    return new AppError(ErrorCodes.BAD_USER_INPUT, message, { details });
  },
  notFound(resource: string, id?: string): AppError {
    return new AppError(
      ErrorCodes.NOT_FOUND,
      id ? `${resource} '${id}' was not found` : `${resource} was not found`,
    );
  },
  conflict(message: string, details?: Record<string, unknown>): AppError {
    return new AppError(ErrorCodes.CONFLICT, message, { details });
  },
  rateLimited(
    message = 'Too many requests; try again later',
    details?: Record<string, unknown>,
  ): AppError {
    return new AppError(ErrorCodes.RATE_LIMITED, message, { details });
  },
  internal(message = 'Internal server error', cause?: unknown): AppError {
    return new AppError(ErrorCodes.INTERNAL_SERVER_ERROR, message, { cause, expose: false });
  },
  dependency(name: string, cause?: unknown): AppError {
    return new AppError(
      ErrorCodes.DEPENDENCY_UNAVAILABLE,
      `The ${name} service is temporarily unavailable`,
      { cause },
    );
  },
};

/**
 * Runs an async operation, translating thrown failures through `translate`.
 *
 * Use-cases keep the operation; mapping framework/database errors stays in one
 * place. The translator may return the original error or replace it.
 */
export async function withMappedErrors<T>(
  operation: () => Promise<T>,
  translate: (error: unknown) => unknown,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw translate(error);
  }
}

/**
 * Returns a loaded value or throws `NOT_FOUND`.
 *
 * Use-cases call this where a missing row is an error, so the guard clause and
 * its message stay identical across services.
 */
export function requireFound<T>(value: T | null | undefined, resource: string, id?: string): T {
  if (value === null || value === undefined) throw Errors.notFound(resource, id);
  return value;
}

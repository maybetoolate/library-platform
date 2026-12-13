/**
 * Structured logging.
 *
 * Logs are JSON in every environment (container friendly); in development a
 * pretty printer is applied. Sensitive headers and token-shaped fields are
 * redacted before they reach any transport.
 */
import pino, { type Logger, type LoggerOptions } from 'pino';
import pinoPretty from 'pino-pretty';

export type { Logger };

export interface CreateLoggerOptions {
  name: string;
  level?: string;
  /** Force pretty output. Defaults to `NODE_ENV !== 'production'`. */
  pretty?: boolean;
}

export function createLogger(options: CreateLoggerOptions): Logger {
  const pretty = options.pretty ?? process.env.NODE_ENV !== 'production';

  const config: LoggerOptions = {
    name: options.name,
    level: options.level ?? process.env.LOG_LEVEL ?? 'info',
    base: { service: options.name, pid: process.pid },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'authorization',
        '*.password',
        '*.passwordHash',
        '*.token',
        '*.accessToken',
        '*.refreshToken',
        '*.secret',
      ],
      censor: '[REDACTED]',
    },
  };

  if (pretty) {
    // Use pino-pretty as a bundled stream instead of a `transport` target:
    // transport targets are resolved from node_modules at runtime, which is not
    // available in the pruned production image (the module is bundled).
    return pino(
      config,
      pinoPretty({
        colorize: true,
        translateTime: 'SYS:HH:MM:ss.l',
        ignore: 'pid,hostname,service',
      }),
    );
  }

  return pino(config);
}

/** Creates a child logger bound to a request id. */
export function requestLogger(logger: Logger, requestId: string): Logger {
  return logger.child({ requestId });
}

/**
 * Process lifecycle management: graceful shutdown and last-resort logging.
 */
import type { Logger } from './logger.js';

export interface GracefulShutdownOptions {
  logger: Logger;
  /** Cleanup tasks run in parallel; failures are logged but do not block exit. */
  tasks: Array<() => Promise<unknown> | unknown>;
  timeoutMs?: number;
}

/**
 * Installs SIGINT/SIGTERM handlers. The process stops accepting work, runs all
 * cleanup tasks (HTTP server, Apollo, queues, brokers, database pools) and exits.
 * A hard timeout guarantees the container is never stuck on shutdown.
 */
export function installGracefulShutdown(options: GracefulShutdownOptions): void {
  const timeoutMs = options.timeoutMs ?? 15_000;
  let shuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    options.logger.info({ signal }, 'shutting down');

    const timer = setTimeout(() => {
      options.logger.error({ timeoutMs }, 'graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, timeoutMs);
    timer.unref();

    await Promise.allSettled(
      options.tasks.map(async (task) => {
        try {
          await task();
        } catch (error) {
          options.logger.error({ err: error }, 'shutdown task failed');
        }
      }),
    );

    clearTimeout(timer);
    options.logger.info('shutdown complete');
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    options.logger.error({ err: reason }, 'unhandled promise rejection');
  });

  process.on('uncaughtException', (error) => {
    options.logger.fatal({ err: error }, 'uncaught exception');
    process.exit(1);
  });
}

/**
 * Scheduled circulation tasks.
 *
 * These run as BullMQ repeatable jobs rather than cron: execution is owned by
 * this service, retried automatically, and safe to run on multiple replicas
 * because every state transition is conditional and idempotent.
 */
import type { Logger } from '@lib/core';
import type { CirculationService } from '../service/circulation.service.js';

export const CIRCULATION_QUEUE = 'circulation';

export const TASK_DUE_SOON = 'loan-due-soon-scan';
export const TASK_OVERDUE = 'loan-overdue-scan';
export const TASK_HOLD_EXPIRY = 'hold-expiry-scan';

export class CirculationTasks {
  constructor(
    private readonly service: CirculationService,
    private readonly logger: Logger,
  ) {}

  async run(name: string): Promise<void> {
    switch (name) {
      case TASK_DUE_SOON: {
        const notified = await this.service.runDueSoonScan();
        this.logger.info({ notified }, 'due-soon scan complete');
        return;
      }
      case TASK_OVERDUE: {
        const notified = await this.service.runOverdueScan();
        this.logger.info({ notified }, 'overdue scan complete');
        return;
      }
      case TASK_HOLD_EXPIRY: {
        const expired = await this.service.runHoldExpiryScan();
        this.logger.info({ expired }, 'hold expiry scan complete');
        return;
      }
      default:
        this.logger.warn({ task: name }, 'unknown circulation task');
    }
  }
}

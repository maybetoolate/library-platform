/**
 * File domain events.
 *
 * `file.ready` lets other services react to a completed upload (for example,
 * notifications could warn about failed attachment scans). Publication is best
 * effort because the upload itself already succeeded.
 */
import type { Logger } from '@lib/core';
import { BestEffortPublisher, type EventBus } from '@lib/messaging';
import type { FileAssetRow } from '../db/schema.js';

export class FilesEventPublisher extends BestEffortPublisher {
  constructor(bus: EventBus, logger: Logger) {
    super(bus, logger, 'file');
  }

  async fileReady(file: FileAssetRow): Promise<void> {
    await this.publish('file.ready', {
      fileId: file.id,
      ownerAccountId: file.ownerAccountId,
      purpose: file.purpose,
    });
  }

  async uploadExpired(fileId: string): Promise<void> {
    await this.publish('file.upload_expired', { fileId });
  }
}

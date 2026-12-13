/**
 * File domain events.
 *
 * `file.ready` lets other services react to a completed upload (for example,
 * notifications could warn about failed attachment scans). Publication is best
 * effort because the upload itself already succeeded.
 */
import type { Logger } from '@lib/core';
import type { DomainEventMap, EventBus, EventName } from '@lib/messaging';
import type { FileAssetRow } from '../db/schema.js';

export class FilesEventPublisher {
  constructor(
    private readonly bus: EventBus,
    private readonly logger: Logger,
  ) {}

  private async publish<K extends EventName>(name: K, payload: DomainEventMap[K]): Promise<void> {
    try {
      await this.bus.publish(name, payload);
    } catch (error) {
      this.logger.error({ err: error, event: name }, 'failed to publish file event');
    }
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

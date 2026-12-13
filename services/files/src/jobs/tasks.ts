/**
 * Scheduled files maintenance.
 */
import type { Logger } from '@lib/core';
import type { FilesService } from '../service/files.service.js';

export const FILES_QUEUE = 'files';
export const TASK_UPLOAD_GC = 'upload-gc';

export class FilesTasks {
  constructor(
    private readonly service: FilesService,
    private readonly logger: Logger,
  ) {}

  async run(name: string): Promise<void> {
    switch (name) {
      case TASK_UPLOAD_GC: {
        const cleaned = await this.service.runUploadGc();
        this.logger.info({ cleaned }, 'upload garbage collection complete');
        return;
      }
      default:
        this.logger.warn({ task: name }, 'unknown files task');
    }
  }
}

/**
 * File use-cases: upload tickets, completion, downloads and garbage collection.
 *
 * The object store is never exposed directly. Clients receive short-lived
 * presigned URLs scoped to a single key, and metadata is only marked `ready`
 * after the service has verified the object exists.
 */
import {
  buildConnection,
  Errors,
  isStaff,
  keysetBoundary,
  normalizeFirst,
  parseInput,
  type AuthUser,
  type Logger,
} from '@lib/core';
import type { ObjectStorage } from '@lib/storage';
import { z } from 'zod';
import {
  buildObjectKey,
  isAllowedContentType,
  isContentConsistent,
  maxBytesForPurpose,
  normalizeFileName,
  validateUpload,
  type FilePurpose,
  type UploadLimits,
} from '../domain/upload-policy.js';
import { mapDatabaseError } from '../lib/db-errors.js';
import type { FileAssetRow, NewFileAssetRow } from '../db/schema.js';
import type { FilesRepository, ListFilesFilter } from '../repository/files.repository.js';
import type { FilesEventPublisher } from '../events/publisher.js';
import type { ScanResult } from '../domain/malware.js';

/** Minimal scanner contract so tests can inject a fake. */
export interface MalwareScannerLike {
  scan(stream: NodeJS.ReadableStream): Promise<ScanResult>;
}

const requestUploadSchema = z.object({
  purpose: z.enum(['BOOK_COVER', 'EBOOK', 'AVATAR', 'ATTACHMENT']),
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive(),
});

export type RequestUploadInput = z.infer<typeof requestUploadSchema>;

const PURPOSE_MAP: Record<RequestUploadInput['purpose'], FilePurpose> = {
  BOOK_COVER: 'book_cover',
  EBOOK: 'ebook',
  AVATAR: 'avatar',
  ATTACHMENT: 'attachment',
};

export interface UploadTicket {
  file: FileAssetRow;
  uploadUrl: string;
  expiresAt: Date;
  contentType: string;
}

export interface PagedArgs {
  first?: number | null;
  after?: string | null;
}

export interface FilesServiceDeps {
  repository: FilesRepository;
  storage: ObjectStorage;
  events: FilesEventPublisher;
  limits: UploadLimits;
  uploadUrlTtlSeconds: number;
  downloadUrlTtlSeconds: number;
  /** When null, scanning is disabled (development only). */
  scanner: MalwareScannerLike | null;
  logger: Logger;
}

const MIN_DOWNLOAD_TTL = 60;
const MAX_DOWNLOAD_TTL = 3_600;

export class FilesService {
  private readonly repository: FilesRepository;
  private readonly storage: ObjectStorage;
  private readonly events: FilesEventPublisher;
  private readonly limits: UploadLimits;
  private readonly uploadUrlTtlSeconds: number;
  private readonly downloadUrlTtlSeconds: number;
  private readonly scanner: MalwareScannerLike | null;
  private readonly logger: Logger;

  constructor(deps: FilesServiceDeps) {
    this.repository = deps.repository;
    this.storage = deps.storage;
    this.events = deps.events;
    this.limits = deps.limits;
    this.uploadUrlTtlSeconds = deps.uploadUrlTtlSeconds;
    this.downloadUrlTtlSeconds = deps.downloadUrlTtlSeconds;
    this.scanner = deps.scanner;
    this.logger = deps.logger;
  }

  async findFile(id: string): Promise<FileAssetRow | null> {
    return this.repository.findById(id);
  }

  async listMyFiles(ownerAccountId: string, args: PagedArgs & { purpose?: FilePurpose | null }) {
    return this.listFiles({ ...args, filter: { ownerAccountId, purpose: args.purpose ?? null } });
  }

  async listFiles(args: PagedArgs & { filter?: ListFilesFilter | null }) {
    const first = normalizeFirst(args.first);
    const boundary = keysetBoundary(args.after);
    const filter: ListFilesFilter = {
      ownerAccountId: args.filter?.ownerAccountId ?? null,
      purpose: args.filter?.purpose ?? null,
      status: args.filter?.status ?? null,
    };

    const { rows, totalCount } = await this.repository.list({ first, boundary, filter });
    return buildConnection({ rows, requested: first, totalCount });
  }

  /** Creates a pending file row and returns a presigned PUT URL. */
  async requestUpload(ownerAccountId: string, input: RequestUploadInput): Promise<UploadTicket> {
    const data = parseInput(requestUploadSchema, input);
    const purpose = PURPOSE_MAP[data.purpose];
    const validated = validateUpload(
      {
        purpose,
        fileName: data.fileName,
        contentType: data.contentType,
        sizeBytes: data.sizeBytes,
      },
      this.limits,
    );

    const objectKey = buildObjectKey({
      purpose,
      ownerAccountId,
      fileName: validated.fileName,
      contentType: validated.contentType,
    });
    const expiresAt = new Date(Date.now() + this.uploadUrlTtlSeconds * 1_000);

    const values: NewFileAssetRow = {
      ownerAccountId,
      purpose,
      status: 'pending',
      originalName: validated.fileName,
      objectKey,
      contentType: validated.contentType,
      sizeBytes: data.sizeBytes,
      expiresAt,
    };

    let file: FileAssetRow;
    try {
      file = await this.repository.create(values);
    } catch (error) {
      throw mapDatabaseError(error);
    }

    try {
      const uploadUrl = await this.storage.presignPut({
        key: objectKey,
        contentType: validated.contentType,
        expiresInSeconds: this.uploadUrlTtlSeconds,
        // Bind the signed URL to the declared size so a larger body is rejected.
        contentLength: data.sizeBytes,
        // Uploads are private and immutable once stored.
        cacheControl: 'private, max-age=0, no-store',
      });
      return { file, uploadUrl, expiresAt, contentType: validated.contentType };
    } catch (error) {
      // Do not leave an unusable ticket behind if signing fails.
      await this.repository.update(file.id, { status: 'deleted', deletedAt: new Date() });
      throw error;
    }
  }

  /**
   * Verifies the object exists and matches the declared limits, then promotes
   * the file to `ready`.
   */
  async completeUpload(actor: AuthUser, fileId: string): Promise<FileAssetRow> {
    const file = await this.repository.findById(fileId);
    if (!file) throw Errors.notFound('File', fileId);
    this.assertOwnerOrStaff(actor, file.ownerAccountId);

    if (file.status === 'ready') return file;
    if (file.status === 'deleted') throw Errors.conflict('This file was deleted');
    if (file.expiresAt && file.expiresAt.getTime() < Date.now()) {
      throw Errors.conflict('The upload window has expired; request a new upload ticket');
    }

    const metadata = await this.storage.head(file.objectKey);
    if (!metadata) {
      throw Errors.badInput('No uploaded object was found for this ticket');
    }

    const maxBytes = maxBytesForPurpose(file.purpose, this.limits);
    if (metadata.sizeBytes > maxBytes) {
      // Delete the oversized object immediately instead of waiting for GC.
      await this.storage.delete(file.objectKey).catch((error: unknown) => {
        this.logger.warn({ err: error, fileId }, 'failed to delete oversized upload');
      });
      throw Errors.badInput(
        `Uploaded object is too large for ${file.purpose} (max ${maxBytes} bytes)`,
      );
    }

    // Do not trust the store-reported type blindly: a client could sign a
    // ticket for an image and upload something that must never be served.
    const storedContentType = metadata.contentType?.split(';')[0]?.trim().toLowerCase();
    if (storedContentType && !isAllowedContentType(file.purpose, storedContentType)) {
      await this.storage.delete(file.objectKey).catch((error: unknown) => {
        this.logger.warn({ err: error, fileId }, 'failed to delete upload with invalid type');
      });
      throw Errors.badInput(
        `Uploaded object type '${storedContentType}' is not allowed for ${file.purpose}`,
      );
    }

    // The declared type is only a claim; confirm the bytes match it. This
    // stops executables or arbitrary binaries disguised as images/documents.
    const prefix = await this.storage.readPrefix(file.objectKey, 64);
    const expectedType = storedContentType ?? file.contentType;
    if (!isContentConsistent(expectedType, prefix)) {
      await this.storage.delete(file.objectKey).catch((error: unknown) => {
        this.logger.warn({ err: error, fileId }, 'failed to delete upload with mismatched content');
      });
      throw Errors.badInput('Uploaded content does not match the declared content type');
    }

    // Scan after the cheap structural checks so obviously invalid uploads do
    // not consume scanner capacity. Scanning fails closed: a scanner error
    // aborts completion rather than promoting unscanned content.
    if (this.scanner) {
      const stream = await this.storage.openReadStream(file.objectKey);
      let result: ScanResult;
      try {
        result = await this.scanner.scan(stream);
      } catch (error) {
        this.logger.error({ err: error, fileId }, 'malware scan failed; keeping file pending');
        throw Errors.dependency('malware scanner', error);
      } finally {
        stream.destroy();
      }

      if (!result.clean) {
        await this.storage.delete(file.objectKey).catch((error: unknown) => {
          this.logger.warn({ err: error, fileId }, 'failed to delete infected upload');
        });
        await this.repository.update(fileId, {
          status: 'deleted',
          deletedAt: new Date(),
          expiresAt: null,
        });
        this.logger.warn(
          { fileId, signature: result.signature },
          'upload rejected by malware scan',
        );
        throw Errors.badInput('Uploaded content was rejected by the malware scanner');
      }
    }

    const updated = await this.repository.update(fileId, {
      status: 'ready',
      actualSizeBytes: metadata.sizeBytes,
      contentType: storedContentType ?? file.contentType,
      uploadedAt: new Date(),
      expiresAt: null,
    });
    if (!updated) throw Errors.conflict('This upload can no longer be completed');

    await this.events.fileReady(updated);
    return updated;
  }

  async deleteFile(actor: AuthUser, fileId: string): Promise<boolean> {
    const file = await this.repository.findById(fileId);
    if (!file) throw Errors.notFound('File', fileId);
    this.assertOwnerOrStaff(actor, file.ownerAccountId);

    if (file.status === 'deleted') return true;

    await this.storage.delete(file.objectKey).catch((error: unknown) => {
      // Metadata deletion still proceeds; a stray object is cheaper than a
      // dangling database row that clients can keep presigning.
      this.logger.warn({ err: error, fileId }, 'failed to delete stored object');
    });

    await this.repository.update(fileId, {
      status: 'deleted',
      deletedAt: new Date(),
      expiresAt: null,
    });
    return true;
  }

  /**
   * Issues a download URL. Covers and avatars are public metadata (anyone who
   * can see the book can see its cover); everything else is owner/staff only.
   */
  async getDownloadUrl(
    actor: AuthUser | null,
    fileId: string,
    expiresInSeconds?: number | null,
  ): Promise<string> {
    const file = await this.repository.findById(fileId);
    if (!file) throw Errors.notFound('File', fileId);
    if (file.status !== 'ready') throw Errors.conflict('This file is not available yet');

    if (!this.canRead(actor, file)) throw Errors.forbidden();

    const ttl = Math.min(
      Math.max(expiresInSeconds ?? this.downloadUrlTtlSeconds, MIN_DOWNLOAD_TTL),
      MAX_DOWNLOAD_TTL,
    );

    const inline = file.purpose === 'book_cover' || file.purpose === 'avatar';
    const fileName = normalizeFileName(file.originalName);

    return this.storage.presignGet({
      key: file.objectKey,
      expiresInSeconds: ttl,
      responseContentType: file.contentType,
      responseContentDisposition: `${inline ? 'inline' : 'attachment'}; filename="${fileName.replaceAll('"', '')}"`,
    });
  }

  /** Deletes expired pending uploads and returns how many rows were cleaned. */
  async runUploadGc(now = new Date(), limit = 100): Promise<number> {
    const expired = await this.repository.findExpiredPending(now, limit);
    let cleaned = 0;

    for (const file of expired) {
      await this.storage.delete(file.objectKey).catch((error: unknown) => {
        this.logger.warn({ err: error, fileId: file.id }, 'failed to delete expired upload');
      });
      await this.repository.update(file.id, {
        status: 'deleted',
        deletedAt: now,
        expiresAt: null,
      });
      await this.events.uploadExpired(file.id);
      cleaned += 1;
    }

    return cleaned;
  }

  private canRead(actor: AuthUser | null, file: FileAssetRow): boolean {
    if (file.purpose === 'book_cover' || file.purpose === 'avatar') return true;
    if (!actor) return false;
    return actor.accountId === file.ownerAccountId || isStaff(actor) || actor.role === 'SERVICE';
  }

  private assertOwnerOrStaff(actor: AuthUser, ownerAccountId: string): void {
    if (actor.accountId === ownerAccountId) return;
    if (isStaff(actor) || actor.role === 'SERVICE') return;
    throw Errors.forbidden();
  }
}

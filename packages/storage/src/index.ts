/**
 * S3-compatible object storage client (Garage).
 *
 * Two clients are intentional:
 *   - `internal` talks to the in-cluster endpoint for HeadObject/Delete.
 *   - `signer` signs URLs against the client-facing endpoint, because the
 *     signature covers the Host header. Using one client would produce URLs
 *     that only resolve inside the Docker network.
 *
 * Objects stay private; clients receive short-lived presigned URLs. Book covers
 * are readable by anyone who can see the book, while e-books use shorter TTLs.
 */
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Readable } from 'node:stream';
import { Errors } from '@lib/core';

export interface StorageConfig {
  endpoint: string;
  publicEndpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

export interface PresignPutInput {
  key: string;
  contentType: string;
  expiresInSeconds: number;
  cacheControl?: string;
  metadata?: Record<string, string>;
  /**
   * Exact object size declared when the upload ticket was created. Including
   * it in the signature makes S3 reject a body whose Content-Length differs,
   * so a client cannot upload more than the ticket allows.
   */
  contentLength?: number;
}

export interface PresignGetInput {
  key: string;
  expiresInSeconds: number;
  responseContentDisposition?: string;
  responseContentType?: string;
}

export interface ObjectMetadata {
  sizeBytes: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
}

export class ObjectStorage {
  private readonly internal: S3Client;
  private readonly signer: S3Client;

  constructor(private readonly config: StorageConfig) {
    const base = {
      region: config.region,
      forcePathStyle: config.forcePathStyle ?? true,
      // AWS SDK v3 >=3.729 adds a checksum of the empty body to presigned
      // PutObject URLs, which every real upload then fails to match. Disable
      // optional checksums; the signature still binds Content-Length.
      requestChecksumCalculation: 'WHEN_REQUIRED' as const,
      responseChecksumValidation: 'WHEN_REQUIRED' as const,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    };

    this.internal = new S3Client({ ...base, endpoint: config.endpoint });
    this.signer = new S3Client({ ...base, endpoint: config.publicEndpoint });
  }

  get bucket(): string {
    return this.config.bucket;
  }

  /** Creates the bucket when missing. Safe to call on every boot. */
  async ensureBucket(): Promise<void> {
    try {
      await this.internal.send(new HeadBucketCommand({ Bucket: this.config.bucket }));
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
      if (status !== 404) throw error;
      await this.internal.send(new CreateBucketCommand({ Bucket: this.config.bucket }));
    }
  }

  async presignPut(input: PresignPutInput): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.config.bucket,
      Key: input.key,
      ContentType: input.contentType,
      CacheControl: input.cacheControl,
      Metadata: input.metadata,
      ContentLength: input.contentLength,
    });
    return getSignedUrl(this.signer, command, { expiresIn: input.expiresInSeconds });
  }

  async presignGet(input: PresignGetInput): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: input.key,
      ResponseContentDisposition: input.responseContentDisposition,
      ResponseContentType: input.responseContentType,
    });
    return getSignedUrl(this.signer, command, { expiresIn: input.expiresInSeconds });
  }

  /** Returns object metadata, or `null` when the object does not exist. */
  async head(key: string): Promise<ObjectMetadata | null> {
    try {
      const result = await this.internal.send(
        new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );
      return {
        sizeBytes: result.ContentLength ?? 0,
        contentType: result.ContentType,
        etag: result.ETag?.replaceAll('"', ''),
        lastModified: result.LastModified,
      };
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
      if (status === 404) return null;
      throw Errors.dependency('object storage', error);
    }
  }

  /**
   * Reads the first bytes of an object. Used to verify magic numbers after a
   * direct upload, without downloading the whole file.
   */
  async readPrefix(key: string, length = 64): Promise<Buffer> {
    try {
      const result = await this.internal.send(
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          Range: `bytes=0-${Math.max(length - 1, 0)}`,
        }),
      );
      const body = result.Body as { transformToByteArray?: () => Promise<Uint8Array> } | undefined;
      if (!body?.transformToByteArray) return Buffer.alloc(0);
      return Buffer.from(await body.transformToByteArray());
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
      if (status === 404) throw Errors.notFound('Stored object', key);
      throw Errors.dependency('object storage', error);
    }
  }

  /** Returns a readable stream for scanning an object. */
  async openReadStream(key: string): Promise<Readable> {
    try {
      const result = await this.internal.send(
        new GetObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );
      if (!result.Body) throw new Error('Object body was empty');
      return result.Body as Readable;
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
      if (status === 404) throw Errors.notFound('Stored object', key);
      throw Errors.dependency('object storage', error);
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.internal.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }));
    } catch (error) {
      // Deleting an already deleted object is not an error.
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
      if (status !== 404) throw Errors.dependency('object storage', error);
    }
  }
}

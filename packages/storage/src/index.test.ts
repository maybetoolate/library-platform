import { describe, expect, it } from 'vitest';
import { ObjectStorage } from './index.js';

function storage() {
  return new ObjectStorage({
    endpoint: 'http://garage:3900',
    publicEndpoint: 'http://localhost:3900',
    region: 'garage',
    bucket: 'library-assets',
    accessKeyId: 'test-key',
    secretAccessKey: 'test-secret',
    forcePathStyle: true,
  });
}

describe('ObjectStorage presigning', () => {
  it('signs against the public endpoint, not the internal one', async () => {
    const url = new URL(
      await storage().presignPut({
        key: 'avatar/account/file.png',
        contentType: 'image/png',
        expiresInSeconds: 900,
        contentLength: 42,
      }),
    );

    expect(url.host).toBe('localhost:3900');
    expect(url.pathname).toBe('/library-assets/avatar/account/file.png');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;host');
  });

  it('does not add an empty-body checksum to upload URLs', async () => {
    const url = new URL(
      await storage().presignPut({
        key: 'avatar/account/file.png',
        contentType: 'image/png',
        expiresInSeconds: 900,
        contentLength: 42,
      }),
    );

    expect(url.searchParams.has('x-amz-checksum-crc32')).toBe(false);
    expect(url.searchParams.has('x-amz-sdk-checksum-algorithm')).toBe(false);
  });

  it('signs download URLs with the response overrides', async () => {
    const url = new URL(
      await storage().presignGet({
        key: 'ebook/account/book.epub',
        expiresInSeconds: 300,
        responseContentType: 'application/epub+zip',
        responseContentDisposition: 'attachment; filename="book.epub"',
      }),
    );

    expect(url.searchParams.get('response-content-type')).toBe('application/epub+zip');
    expect(url.searchParams.get('response-content-disposition')).toContain('book.epub');
  });
});

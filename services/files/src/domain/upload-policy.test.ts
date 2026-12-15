import { describe, expect, it } from 'vitest';
import {
  buildObjectKey,
  extensionFor,
  isAllowedContentType,
  isContentConsistent,
  isPublicPurpose,
  maxBytesForPurpose,
  sniffContentType,
  normalizeContentType,
  normalizeFileName,
  validateUpload,
} from './upload-policy.js';

const limits = { maxUploadBytes: 10_000, maxAvatarBytes: 2_000, maxCoverBytes: 3_000 };

describe('upload policy', () => {
  it('applies the purpose-specific size limit', () => {
    expect(maxBytesForPurpose('avatar', limits)).toBe(2_000);
    expect(maxBytesForPurpose('book_cover', limits)).toBe(3_000);
    expect(maxBytesForPurpose('ebook', limits)).toBe(10_000);
    expect(maxBytesForPurpose('attachment', limits)).toBe(10_000);
  });

  it('only allows images for covers and avatars', () => {
    expect(isAllowedContentType('book_cover', 'image/png')).toBe(true);
    expect(isAllowedContentType('book_cover', 'application/pdf')).toBe(false);
    expect(isAllowedContentType('avatar', 'image/jpeg; charset=binary')).toBe(true);
    expect(isAllowedContentType('ebook', 'application/epub+zip')).toBe(true);
  });

  it('treats covers and avatars as public downloads', () => {
    expect(isPublicPurpose('book_cover')).toBe(true);
    expect(isPublicPurpose('avatar')).toBe(true);
    expect(isPublicPurpose('ebook')).toBe(false);
    expect(isPublicPurpose('attachment')).toBe(false);
  });

  it('normalizes MIME types by dropping parameters and case', () => {
    expect(normalizeContentType(' Image/PNG ')).toBe('image/png');
    expect(normalizeContentType('image/jpeg; charset=binary')).toBe('image/jpeg');
    expect(normalizeContentType('text/plain;charset=UTF-8;format=flowed')).toBe('text/plain');
  });

  it('normalizes filenames against path traversal', () => {
    expect(normalizeFileName('../../etc/passwd')).toBe('passwd');
    expect(normalizeFileName('C:\\temp\\My Book.PDF')).toBe('My Book.PDF');
    expect(normalizeFileName('   ')).toBe('file');
    expect(normalizeFileName('.hidden')).toBe('hidden');
  });

  it('derives extensions from MIME type, then the filename', () => {
    expect(extensionFor('image/png', 'cover.bin')).toBe('.png');
    expect(extensionFor('application/x-custom', 'report.tar.gz')).toBe('.gz');
    expect(extensionFor('application/x-custom', 'no-extension')).toBe('');
  });

  it('builds opaque, owner-scoped keys', () => {
    const key = buildObjectKey({
      purpose: 'book_cover',
      ownerAccountId: 'user-1',
      fileName: '../../evil.png',
      contentType: 'image/png',
      id: 'fixed-id',
    });
    expect(key).toBe('book_cover/user-1/fixed-id.png');
    expect(key).not.toContain('..');
  });

  it('rejects disallowed types, oversized files and bad sizes', () => {
    expect(() =>
      validateUpload(
        {
          purpose: 'book_cover',
          fileName: 'x.exe',
          contentType: 'application/x-msdownload',
          sizeBytes: 10,
        },
        limits,
      ),
    ).toThrowError(/not allowed/);

    expect(() =>
      validateUpload(
        { purpose: 'avatar', fileName: 'x.png', contentType: 'image/png', sizeBytes: 2_001 },
        limits,
      ),
    ).toThrowError(/too large/);

    expect(() =>
      validateUpload(
        { purpose: 'avatar', fileName: 'x.png', contentType: 'image/png', sizeBytes: 0 },
        limits,
      ),
    ).toThrowError(/positive integer/);
  });

  it('returns normalized metadata for a valid upload', () => {
    const result = validateUpload(
      { purpose: 'avatar', fileName: '../Me.PNG', contentType: 'image/png', sizeBytes: 100 },
      limits,
    );
    expect(result).toEqual({ fileName: 'Me.PNG', contentType: 'image/png', maxBytes: 2_000 });
  });

  it('sniffs common signatures from the first bytes', () => {
    expect(sniffContentType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffContentType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'image/png',
    );
    expect(sniffContentType(Buffer.from('%PDF-1.7'))).toBe('application/pdf');
    expect(sniffContentType(Buffer.from('PK\u0003\u0004'))).toBe('application/zip');
    expect(sniffContentType(Buffer.from('hello world'))).toBe('text/plain');
    expect(sniffContentType(Buffer.from([0x00, 0x01, 0x02]))).toBeNull();
  });

  it('rejects content that disagrees with the declared type', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(isContentConsistent('image/png', png)).toBe(true);
    expect(isContentConsistent('image/jpeg', png)).toBe(false);
    expect(isContentConsistent('application/epub+zip', Buffer.from('PK\u0003\u0004'))).toBe(true);
    expect(isContentConsistent('text/csv', Buffer.from('a,b,c'))).toBe(true);
    expect(isContentConsistent('image/png', Buffer.from('#!/bin/sh\necho pwned'))).toBe(false);
    expect(isContentConsistent('application/octet-stream', Buffer.from([0x00]))).toBe(true);
  });
});

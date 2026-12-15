/**
 * Upload policy.
 *
 * Pure helpers decide which content types and sizes a purpose accepts and how
 * an object key is derived. Keeping this out of the service makes the security
 * rules (path traversal, executable uploads, oversized files) unit-testable.
 */
import { randomUUID } from 'node:crypto';
import { Errors } from '@lib/core';

export const FILE_PURPOSES = ['book_cover', 'ebook', 'avatar', 'attachment'] as const;

export type FilePurpose = (typeof FILE_PURPOSES)[number];

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;

const ALLOWED_CONTENT_TYPES: Record<FilePurpose, readonly string[]> = {
  book_cover: IMAGE_TYPES,
  avatar: IMAGE_TYPES,
  ebook: ['application/pdf', 'application/epub+zip'],
  attachment: [
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/zip',
    'application/octet-stream',
    ...IMAGE_TYPES,
  ],
};

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'application/pdf': '.pdf',
  'application/epub+zip': '.epub',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/zip': '.zip',
  'application/octet-stream': '.bin',
};

export interface UploadLimits {
  maxUploadBytes: number;
  maxAvatarBytes: number;
  maxCoverBytes: number;
}

const PUBLIC_PURPOSES = new Set<FilePurpose>(['book_cover', 'avatar']);

/**
 * Covers and avatars are public metadata: anyone who can see the book or
 * member profile may fetch them. Other purposes stay owner/staff scoped.
 */
export function isPublicPurpose(purpose: FilePurpose): boolean {
  return PUBLIC_PURPOSES.has(purpose);
}

/** Lower-cases a MIME type and strips parameters such as `; charset=utf-8`. */
export function normalizeContentType(value: string): string {
  return (value.split(';')[0] ?? '').trim().toLowerCase();
}

export function maxBytesForPurpose(purpose: FilePurpose, limits: UploadLimits): number {
  switch (purpose) {
    case 'avatar':
      return limits.maxAvatarBytes;
    case 'book_cover':
      return limits.maxCoverBytes;
    default:
      return limits.maxUploadBytes;
  }
}

export function isAllowedContentType(purpose: FilePurpose, contentType: string): boolean {
  const normalized = normalizeContentType(contentType);
  return ALLOWED_CONTENT_TYPES[purpose].includes(normalized);
}

/**
 * Reduces a client-supplied filename to its basename and strips characters that
 * are unsafe in object stores or headers. The result is metadata only; the
 * object key never uses it verbatim.
 */
export function normalizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const withoutControls = Array.from(base)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127;
    })
    .join('');
  const cleaned = withoutControls
    .replace(/[^A-Za-z0-9._ -]/g, '_')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 255);
  return cleaned.length > 0 ? cleaned : 'file';
}

/** Extension derived from the MIME type, falling back to the filename. */
export function extensionFor(contentType: string, fileName: string): string {
  const normalized = normalizeContentType(contentType);
  const fromType = EXTENSIONS[normalized];
  if (fromType) return fromType;

  const match = /\.([A-Za-z0-9]{1,10})$/.exec(fileName);
  return match?.[1] ? `.${match[1].toLowerCase()}` : '';
}

export interface ObjectKeyInput {
  purpose: FilePurpose;
  ownerAccountId: string;
  fileName: string;
  contentType: string;
  /** Injectable for deterministic tests. */
  id?: string;
}

/** `purpose/owner/uuid.ext` — owner-scoped, opaque and traversal-free. */
export function buildObjectKey(input: ObjectKeyInput): string {
  const id = input.id ?? randomUUID();
  const extension = extensionFor(input.contentType, input.fileName);
  return `${input.purpose}/${input.ownerAccountId}/${id}${extension}`;
}

export interface UploadValidationInput {
  purpose: FilePurpose;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface ValidatedUpload {
  fileName: string;
  contentType: string;
  maxBytes: number;
}

/** Validates an upload ticket request, throwing client-safe errors. */
export function validateUpload(
  input: UploadValidationInput,
  limits: UploadLimits,
): ValidatedUpload {
  if (!FILE_PURPOSES.includes(input.purpose)) {
    throw Errors.badInput(`Unsupported file purpose '${input.purpose}'`);
  }

  const contentType = normalizeContentType(input.contentType);
  if (!isAllowedContentType(input.purpose, contentType)) {
    throw Errors.badInput(`Content type '${contentType}' is not allowed for ${input.purpose}`);
  }

  const maxBytes = maxBytesForPurpose(input.purpose, limits);
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 1) {
    throw Errors.badInput('`sizeBytes` must be a positive integer');
  }
  if (input.sizeBytes > maxBytes) {
    throw Errors.badInput(
      `File is too large for ${input.purpose} (max ${maxBytes} bytes, got ${input.sizeBytes})`,
    );
  }

  return { fileName: normalizeFileName(input.fileName), contentType, maxBytes };
}

/**
 * Detects a content type from the first bytes of an object.
 *
 * Clients control the `Content-Type` of a presigned PUT, so the declared type
 * is only a hint. Magic numbers catch the common case of arbitrary bytes
 * disguised as an image or document. Text formats have no signature, so the
 * caller falls back to a printable-UTF-8 heuristic.
 */
export function sniffContentType(prefix: Buffer): string | null {
  if (prefix.length >= 3 && prefix[0] === 0xff && prefix[1] === 0xd8 && prefix[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    prefix.length >= 8 &&
    prefix[0] === 0x89 &&
    prefix[1] === 0x50 &&
    prefix[2] === 0x4e &&
    prefix[3] === 0x47 &&
    prefix[4] === 0x0d &&
    prefix[5] === 0x0a &&
    prefix[6] === 0x1a &&
    prefix[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    prefix.length >= 12 &&
    prefix.toString('ascii', 0, 4) === 'RIFF' &&
    prefix.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (
    prefix.length >= 12 &&
    prefix.toString('ascii', 4, 8) === 'ftyp' &&
    ['avif', 'avis'].includes(prefix.toString('ascii', 8, 12))
  ) {
    return 'image/avif';
  }
  if (prefix.length >= 5 && prefix.toString('ascii', 0, 5) === '%PDF-') {
    return 'application/pdf';
  }
  if (
    prefix.length >= 4 &&
    prefix[0] === 0x50 &&
    prefix[1] === 0x4b &&
    ((prefix[2] === 0x03 && prefix[3] === 0x04) ||
      (prefix[2] === 0x05 && prefix[3] === 0x06) ||
      (prefix[2] === 0x07 && prefix[3] === 0x08))
  ) {
    return 'application/zip';
  }
  if (prefix.length > 0 && isProbablyText(prefix)) return 'text/plain';
  return null;
}

function isProbablyText(prefix: Buffer): boolean {
  if (prefix.includes(0)) return false;
  const text = prefix.toString('utf8');
  return !text.includes('\uFFFD');
}

/**
 * Compares a declared MIME type with the bytes actually uploaded.
 *
 * EPUB and generic ZIP share a signature; plain text and CSV do not have one.
 * `application/octet-stream` is intentionally opaque.
 */
export function isContentConsistent(declared: string, prefix: Buffer): boolean {
  const normalized = normalizeContentType(declared);
  if (normalized === 'application/octet-stream') return true;

  const detected = sniffContentType(prefix);
  if (detected === null) return false;

  switch (normalized) {
    case 'application/epub+zip':
    case 'application/zip':
      return detected === 'application/zip';
    case 'text/plain':
    case 'text/csv':
      return detected === 'text/plain';
    default:
      return detected === normalized;
  }
}

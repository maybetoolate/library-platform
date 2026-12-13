/**
 * File enum translation.
 *
 * Both directions are exhaustive records, so adding a value to either enum
 * fails to compile until it is mapped.
 */
import type { FilePurpose, FileStatus } from '../../db/schema.js';
import type { GqlFilePurpose, GqlFileStatus } from '../../generated/graphql.js';

export const PURPOSE_FROM_GRAPHQL = {
  BOOK_COVER: 'book_cover',
  EBOOK: 'ebook',
  AVATAR: 'avatar',
  ATTACHMENT: 'attachment',
} satisfies Record<GqlFilePurpose, FilePurpose>;

export const PURPOSE_TO_GRAPHQL = {
  book_cover: 'BOOK_COVER',
  ebook: 'EBOOK',
  avatar: 'AVATAR',
  attachment: 'ATTACHMENT',
} satisfies Record<FilePurpose, GqlFilePurpose>;

export const STATUS_FROM_GRAPHQL = {
  PENDING: 'pending',
  READY: 'ready',
  DELETED: 'deleted',
} satisfies Record<GqlFileStatus, FileStatus>;

export const STATUS_TO_GRAPHQL = {
  pending: 'PENDING',
  ready: 'READY',
  deleted: 'DELETED',
} satisfies Record<FileStatus, GqlFileStatus>;

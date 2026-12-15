/**
 * File enum translation.
 *
 * The forward maps are exhaustive, and the inverse maps are derived from them,
 * so the two directions cannot drift.
 */
import type { FilePurpose, FileStatus } from '../../db/schema.js';
import type { GqlFilePurpose, GqlFileStatus } from '../../generated/graphql.js';
import { invertEnum } from '@lib/core';

export const PURPOSE_TO_GRAPHQL = {
  book_cover: 'BOOK_COVER',
  ebook: 'EBOOK',
  avatar: 'AVATAR',
  attachment: 'ATTACHMENT',
} satisfies Record<FilePurpose, GqlFilePurpose>;

export const PURPOSE_FROM_GRAPHQL = invertEnum(PURPOSE_TO_GRAPHQL) satisfies Record<
  GqlFilePurpose,
  FilePurpose
>;

export const STATUS_TO_GRAPHQL = {
  pending: 'PENDING',
  ready: 'READY',
  deleted: 'DELETED',
} satisfies Record<FileStatus, GqlFileStatus>;

export const STATUS_FROM_GRAPHQL = invertEnum(STATUS_TO_GRAPHQL) satisfies Record<
  GqlFileStatus,
  FileStatus
>;

/**
 * File resolvers.
 */
import { Errors, isStaff, requireAuth, requireRole, requireVerified } from '@lib/core';
import type { FilesContext } from '../../context.js';
import type { FileAssetRow, FilePurpose, FileStatus } from '../../db/schema.js';
import type { RequestUploadInput } from '../../service/files.service.js';

interface PagedArgs {
  first?: number | null;
  after?: string | null;
}

const PURPOSE_FROM_GRAPHQL: Record<string, FilePurpose> = {
  BOOK_COVER: 'book_cover',
  EBOOK: 'ebook',
  AVATAR: 'avatar',
  ATTACHMENT: 'attachment',
};

const STATUS_FROM_GRAPHQL: Record<string, FileStatus> = {
  PENDING: 'pending',
  READY: 'ready',
  DELETED: 'deleted',
};

export const fileResolvers = {
  Query: {
    file: async (_parent: unknown, args: { id: string }, context: FilesContext) => {
      const user = requireAuth(context);
      const file = await context.loaders.fileById.load(args.id);
      if (!file) return null;
      // Metadata is tenant-scoped too: without this check any authenticated
      // user could enumerate other members' uploads by id.
      if (file.ownerAccountId !== user.accountId && !isStaff(user)) {
        throw Errors.forbidden();
      }
      return file;
    },

    myFiles: (
      _parent: unknown,
      args: PagedArgs & { purpose?: string | null },
      context: FilesContext,
    ) => {
      const user = requireAuth(context);
      return context.services.files.listMyFiles(user.accountId, {
        first: args.first,
        after: args.after,
        purpose: args.purpose ? (PURPOSE_FROM_GRAPHQL[args.purpose] ?? null) : null,
      });
    },

    files: (
      _parent: unknown,
      args: PagedArgs & {
        filter?: {
          ownerAccountId?: string | null;
          purpose?: string | null;
          status?: string | null;
        } | null;
      },
      context: FilesContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN', 'SERVICE');
      return context.services.files.listFiles({
        first: args.first,
        after: args.after,
        filter: {
          ownerAccountId: args.filter?.ownerAccountId ?? null,
          purpose: args.filter?.purpose
            ? (PURPOSE_FROM_GRAPHQL[args.filter.purpose] ?? null)
            : null,
          status: args.filter?.status ? (STATUS_FROM_GRAPHQL[args.filter.status] ?? null) : null,
        },
      });
    },
  },

  Mutation: {
    requestUpload: (
      _parent: unknown,
      args: { input: RequestUploadInput },
      context: FilesContext,
    ) => {
      const user = requireVerified(context);
      return context.services.files.requestUpload(user.accountId, args.input);
    },

    completeUpload: (_parent: unknown, args: { fileId: string }, context: FilesContext) => {
      const user = requireAuth(context);
      return context.services.files.completeUpload(user, args.fileId);
    },

    deleteFile: (_parent: unknown, args: { fileId: string }, context: FilesContext) => {
      const user = requireAuth(context);
      return context.services.files.deleteFile(user, args.fileId);
    },
  },

  FileAsset: {
    purpose: (file: FileAssetRow) => file.purpose.toUpperCase(),
    status: (file: FileAssetRow) => file.status.toUpperCase(),
    sizeBytes: (file: FileAssetRow) => file.actualSizeBytes ?? file.sizeBytes,
    declaredSizeBytes: (file: FileAssetRow) => file.sizeBytes,
    url: (file: FileAssetRow, _args: unknown, context: FilesContext) =>
      context.services.files.getDownloadUrl(context.auth, file.id),
    downloadUrl: (
      file: FileAssetRow,
      args: { expiresInSeconds?: number | null },
      context: FilesContext,
    ) => context.services.files.getDownloadUrl(context.auth, file.id, args.expiresInSeconds),
    __resolveReference: (reference: { id: string }, context: FilesContext) =>
      context.loaders.fileById.load(reference.id),
  },
};

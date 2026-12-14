/**
 * File resolvers.
 */
import { Errors, isStaff, requireAuth, requireStaffOrService, requireVerified } from '@lib/core';
import type { FilesContext } from '../../context.js';
import type { FileAssetRow } from '../../db/schema.js';
import type { GqlResolvers } from '../../generated/graphql.js';
import {
  PURPOSE_FROM_GRAPHQL,
  PURPOSE_TO_GRAPHQL,
  STATUS_FROM_GRAPHQL,
  STATUS_TO_GRAPHQL,
} from './file.enums.js';

export const fileResolvers = {
  Query: {
    file: async (_parent, args, context) => {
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

    myFiles: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.files.listMyFiles(user.accountId, {
        first: args.first,
        after: args.after,
        purpose: args.purpose ? PURPOSE_FROM_GRAPHQL[args.purpose] : null,
      });
    },

    files: (_parent, args, context) => {
      requireStaffOrService(context);
      return context.services.files.listFiles({
        first: args.first,
        after: args.after,
        filter: {
          ownerAccountId: args.filter?.ownerAccountId ?? null,
          purpose: args.filter?.purpose ? PURPOSE_FROM_GRAPHQL[args.filter.purpose] : null,
          status: args.filter?.status ? STATUS_FROM_GRAPHQL[args.filter.status] : null,
        },
      });
    },
  },

  Mutation: {
    requestUpload: (_parent, args, context) => {
      const user = requireVerified(context);
      return context.services.files.requestUpload(user.accountId, {
        ...args.input,
        purpose: PURPOSE_FROM_GRAPHQL[args.input.purpose],
      });
    },

    completeUpload: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.files.completeUpload(user, args.fileId);
    },

    deleteFile: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.files.deleteFile(user, args.fileId);
    },
  },

  FileAsset: {
    purpose: (file: FileAssetRow) => PURPOSE_TO_GRAPHQL[file.purpose],
    status: (file: FileAssetRow) => STATUS_TO_GRAPHQL[file.status],
    sizeBytes: (file: FileAssetRow) => file.actualSizeBytes ?? file.sizeBytes,
    declaredSizeBytes: (file: FileAssetRow) => file.sizeBytes,
    url: (file: FileAssetRow, _args: unknown, context: FilesContext) =>
      context.services.files.getDownloadUrl(context.auth, file.id),
    downloadUrl: (file: FileAssetRow, args, context: FilesContext) =>
      context.services.files.getDownloadUrl(context.auth, file.id, args.expiresInSeconds),
    __resolveReference: (reference: { id: string }, context: FilesContext) =>
      context.loaders.fileById.load(reference.id),
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'FileAsset'>;

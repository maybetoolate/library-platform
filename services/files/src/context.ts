/**
 * Per-request files context.
 */
import type DataLoader from 'dataloader';
import {
  createByIdLoader,
  createServiceContextFactory,
  type BaseContext,
  type Logger,
  type TokenConfig,
} from '@lib/core';
import type { FileAssetRow } from './db/schema.js';
import type { FilesRepository } from './repository/files.repository.js';
import type { FilesService } from './service/files.service.js';

export interface FilesLoaders {
  fileById: DataLoader<string, FileAssetRow | null>;
}

export interface FilesServices {
  files: FilesService;
}

export interface FilesContext extends BaseContext {
  loaders: FilesLoaders;
  services: FilesServices;
}

export interface FilesContextDeps {
  repository: FilesRepository;
  services: FilesServices;
  logger: Logger;
  tokenConfig: TokenConfig;
}

export function createFilesContextFactory(deps: FilesContextDeps) {
  return createServiceContextFactory({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
    services: deps.services,
    createLoaders: () => ({
      fileById: createByIdLoader((ids) => deps.repository.findByIds(ids)),
    }),
  });
}

/**
 * Per-request files context.
 */
import type DataLoader from 'dataloader';
import {
  createByIdLoader,
  createContextBuilder,
  type BaseContext,
  type Logger,
  type RequestLike,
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

function createLoaders(repository: FilesRepository): FilesLoaders {
  return { fileById: createByIdLoader((ids) => repository.findByIds(ids)) };
}

export function createFilesContextFactory(deps: FilesContextDeps) {
  const buildBaseContext = createContextBuilder({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
  });

  return async (request: RequestLike): Promise<FilesContext> => {
    const base = await buildBaseContext(request);
    return {
      ...base,
      services: deps.services,
      loaders: createLoaders(deps.repository),
    };
  };
}

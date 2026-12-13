/**
 * Per-request files context.
 */
import DataLoader from 'dataloader';
import {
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
  const fileById = new DataLoader<string, FileAssetRow | null>(async (ids) => {
    const rows = await repository.findByIds([...new Set(ids)]);
    const map = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => map.get(id) ?? null);
  });

  return { fileById };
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

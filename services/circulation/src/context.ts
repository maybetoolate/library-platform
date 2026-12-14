/**
 * Per-request circulation context.
 *
 * Repositories and services are process-wide; loaders are always created per
 * request so their batch caches cannot leak between users.
 */
import type DataLoader from 'dataloader';
import {
  createByIdLoader,
  createGroupedLoader,
  createMapLoader,
  createServiceContextFactory,
  type BaseContext,
  type Logger,
  type TokenConfig,
} from '@lib/core';
import {
  emptyBookStats,
  emptyMemberStats,
  type BookStats,
  type CirculationRepository,
  type MemberStats,
} from './repository/circulation.repository.js';
import type { CopyRow, LoanRow } from './db/schema.js';
import type { CirculationService } from './service/circulation.service.js';

export interface CirculationLoaders {
  copyById: DataLoader<string, CopyRow | null>;
  copiesByBookId: DataLoader<string, CopyRow[]>;
  loanById: DataLoader<string, LoanRow | null>;
  bookStats: DataLoader<string, BookStats>;
  memberStats: DataLoader<string, MemberStats>;
}

export interface CirculationServices {
  circulation: CirculationService;
}

export interface CirculationContext extends BaseContext {
  loaders: CirculationLoaders;
  services: CirculationServices;
}

export interface CirculationContextDeps {
  repository: CirculationRepository;
  services: CirculationServices;
  logger: Logger;
  tokenConfig: TokenConfig;
}

function createLoaders(repository: CirculationRepository): CirculationLoaders {
  const copyById = createByIdLoader((ids) => repository.findCopiesByIds(ids));
  const copiesByBookId = createGroupedLoader((bookIds) => repository.copiesByBookIds(bookIds));
  const loanById = createByIdLoader((ids) => repository.findLoansByIds(ids));

  const bookStats = createMapLoader((bookIds) => repository.statsForBooks(bookIds), emptyBookStats);
  const memberStats = createMapLoader(
    (memberIds) => repository.statsForMembers(memberIds),
    emptyMemberStats,
  );

  return { copyById, copiesByBookId, loanById, bookStats, memberStats };
}

export function createCirculationContextFactory(deps: CirculationContextDeps) {
  return createServiceContextFactory({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
    services: deps.services,
    createLoaders: () => createLoaders(deps.repository),
  });
}

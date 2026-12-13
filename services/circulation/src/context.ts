/**
 * Per-request circulation context.
 *
 * Repositories and services are process-wide; loaders are always created per
 * request so their batch caches cannot leak between users.
 */
import DataLoader from 'dataloader';
import {
  createByIdLoader,
  createContextBuilder,
  createGroupedLoader,
  type BaseContext,
  type Logger,
  type RequestLike,
  type TokenConfig,
} from '@lib/core';
import type {
  BookStats,
  CirculationRepository,
  MemberStats,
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

  const bookStats = new DataLoader<string, BookStats>(async (bookIds) => {
    const unique = [...new Set(bookIds)];
    const stats = await repository.statsForBooks(unique);
    return bookIds.map(
      (bookId) =>
        stats.get(bookId) ?? {
          totalCopies: 0,
          availableCopies: 0,
          onLoanCopies: 0,
          activeHolds: 0,
        },
    );
  });

  const memberStats = new DataLoader<string, MemberStats>(async (memberIds) => {
    const unique = [...new Set(memberIds)];
    const stats = await repository.statsForMembers(unique);
    return memberIds.map(
      (memberId) => stats.get(memberId) ?? { activeLoans: 0, activeHolds: 0, unpaidFineCents: 0 },
    );
  });

  return { copyById, copiesByBookId, loanById, bookStats, memberStats };
}

export function createCirculationContextFactory(deps: CirculationContextDeps) {
  const buildBaseContext = createContextBuilder({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
  });

  return async (request: RequestLike): Promise<CirculationContext> => {
    const base = await buildBaseContext(request);
    return {
      ...base,
      services: deps.services,
      loaders: createLoaders(deps.repository),
    };
  };
}

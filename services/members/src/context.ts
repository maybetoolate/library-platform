/**
 * Per-request members context.
 */
import type DataLoader from 'dataloader';
import {
  createByIdLoader,
  createServiceContextFactory,
  type BaseContext,
  type Logger,
  type TokenConfig,
} from '@lib/core';
import type { AccountRow, MemberRow } from './db/schema.js';
import type { MembersRepository } from './repository/members.repository.js';
import type { AuthService } from './auth/auth.service.js';
import type { MemberService } from './modules/member/member.service.js';

export interface MembersLoaders {
  accountById: DataLoader<string, AccountRow | null>;
  memberById: DataLoader<string, MemberRow | null>;
}

export interface MembersServices {
  auth: AuthService;
  member: MemberService;
}

export interface MembersContext extends BaseContext {
  loaders: MembersLoaders;
  services: MembersServices;
}

export interface MembersContextDeps {
  repository: MembersRepository;
  services: MembersServices;
  logger: Logger;
  tokenConfig: TokenConfig;
}

export function createMembersContextFactory(deps: MembersContextDeps) {
  return createServiceContextFactory({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
    services: deps.services,
    createLoaders: () => ({
      accountById: createByIdLoader((ids) => deps.repository.findAccountsByIds(ids)),
      memberById: createByIdLoader((ids) => deps.repository.findMembersByIds(ids)),
    }),
  });
}

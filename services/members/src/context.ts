/**
 * Per-request members context.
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

function createLoaders(repository: MembersRepository): MembersLoaders {
  return {
    accountById: createByIdLoader((ids) => repository.findAccountsByIds(ids)),
    memberById: createByIdLoader((ids) => repository.findMembersByIds(ids)),
  };
}

export function createMembersContextFactory(deps: MembersContextDeps) {
  const buildBaseContext = createContextBuilder({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
  });

  return async (request: RequestLike): Promise<MembersContext> => {
    const base = await buildBaseContext(request);
    return {
      ...base,
      services: deps.services,
      loaders: createLoaders(deps.repository),
    };
  };
}

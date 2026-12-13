/**
 * Per-request members context.
 */
import {
  createContextBuilder,
  type BaseContext,
  type Logger,
  type RequestLike,
  type TokenConfig,
} from '@lib/core';
import DataLoader from 'dataloader';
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
  const accountById = new DataLoader<string, AccountRow | null>(async (ids) => {
    const rows = await repository.findAccountsByIds([...new Set(ids)]);
    const map = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => map.get(id) ?? null);
  });

  const memberById = new DataLoader<string, MemberRow | null>(async (ids) => {
    const rows = await repository.findMembersByIds([...new Set(ids)]);
    const map = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => map.get(id) ?? null);
  });

  return { accountById, memberById };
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

/**
 * Member and authentication resolvers.
 */
import {
  pageArgs,
  requireAuth,
  requireFound,
  requireNotService,
  requireRole,
  requireSelfOrStaff,
  requireSelfOrStaffOrService,
  requireStaff,
} from '@lib/core';
import type { MembersContext } from '../../context.js';
import type { AccountRow, MemberRow } from '../../db/schema.js';
import { addressFromRow } from '../../domain/address.js';
import type { GqlResolvers } from '../../generated/graphql.js';
import {
  ROLE_TO_GRAPHQL,
  STATUS_FROM_GRAPHQL,
  STATUS_TO_GRAPHQL,
  TIER_FROM_GRAPHQL,
  TIER_TO_GRAPHQL,
} from './member.enums.js';

export const memberResolvers = {
  Query: {
    me: (_parent, _args, context) => {
      const user = requireAuth(context);
      return context.services.member.findAccount(user.accountId);
    },

    account: (_parent, args, context) => {
      requireSelfOrStaff(context, args.id);
      return context.services.member.findAccount(args.id);
    },

    member: (_parent, args, context) => {
      // Trusted services need the circulation projection (`member`), not
      // arbitrary account lookups or contact details.
      requireSelfOrStaffOrService(context, args.id);
      return context.services.member.findMember(args.id);
    },

    members: (_parent, args, context) => {
      requireStaff(context);
      return context.services.member.list({
        ...pageArgs(args),
        search: args.search,
        status: args.status ? STATUS_FROM_GRAPHQL[args.status] : null,
      });
    },
  },

  Mutation: {
    registerMember: (_parent, args, context) =>
      context.services.auth.register({
        ...args.input,
        tier: args.input.tier == null ? args.input.tier : TIER_FROM_GRAPHQL[args.input.tier],
      }),

    login: (_parent, args, context) =>
      context.services.auth.login(args.input.email, args.input.password),

    refreshSession: (_parent, args, context) => context.services.auth.refresh(args.refreshToken),

    logout: (_parent, args, context) => context.services.auth.logout(args.refreshToken),

    verifyEmail: (_parent, args, context) => context.services.auth.verifyEmail(args.token.trim()),

    resendEmailVerification: (_parent, _args, context) => {
      const user = requireAuth(context);
      return context.services.auth.resendVerification(user.accountId);
    },

    closeMyAccount: (_parent, _args, context) => {
      const user = requireAuth(context);
      return context.services.member.eraseAccount(user.accountId);
    },

    eraseAccount: (_parent, args, context) => {
      requireRole(context, 'ADMIN');
      return context.services.member.eraseAccount(args.accountId);
    },

    updateProfile: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.member.updateProfile(user.accountId, args.input);
    },

    setAccountStatus: (_parent, args, context) => {
      const user = requireStaff(context);
      return context.services.member.setAccountStatus(user, {
        ...args,
        status: STATUS_FROM_GRAPHQL[args.status],
      });
    },

    setMemberLimits: (_parent, args, context) => {
      requireRole(context, 'ADMIN');
      return context.services.member.setLimits(args);
    },
  },

  Account: {
    role: (account: AccountRow) => ROLE_TO_GRAPHQL[account.role],
    status: (account: AccountRow) => STATUS_TO_GRAPHQL[account.status],
    member: (account: AccountRow, _args, context) => context.loaders.memberById.load(account.id),
    __resolveReference: (reference: { id: string }, context: MembersContext) =>
      context.loaders.accountById.load(reference.id),
  },

  Member: {
    tier: (member: MemberRow) => TIER_TO_GRAPHQL[member.tier],
    account: async (member: MemberRow, _args, context) => {
      // Every member profile is backed by an account row (FK), so a miss means
      // the data is corrupt rather than a valid null result.
      return requireFound(await context.loaders.accountById.load(member.id), 'Account', member.id);
    },
    phone: (member: MemberRow, _args, context) => {
      requireNotService(context);
      return member.phone;
    },
    address: (member: MemberRow, _args, context) => {
      requireNotService(context);
      return addressFromRow(member);
    },
    __resolveReference: (reference: { id: string }, context: MembersContext) =>
      context.loaders.memberById.load(reference.id),
  },

  AuthPayload: {
    account: (payload: { account: AccountRow }) => payload.account,
  },
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Account' | 'Member' | 'AuthPayload'>;

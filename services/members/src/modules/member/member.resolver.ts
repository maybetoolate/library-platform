/**
 * Member and authentication resolvers.
 */
import { requireAuth, requireRole, isStaff, Errors } from '@lib/core';
import type { MembersContext } from '../../context.js';
import type { AccountRow, MemberRow } from '../../db/schema.js';
import type { RegisterMemberInput } from '../../auth/auth.service.js';
import type {
  SetAccountStatusInput,
  SetMemberLimitsInput,
  UpdateProfileInput,
} from './member.service.js';

function assertCanReadAccount(
  context: MembersContext,
  accountId: string,
  options: { allowService: boolean },
): void {
  const user = requireAuth(context);
  if (user.accountId === accountId) return;
  if (isStaff(user)) return;
  // Trusted services need the circulation projection (`member`), not arbitrary
  // account lookups or contact details.
  if (user.role === 'SERVICE' && options.allowService) return;
  throw Errors.forbidden();
}

/** Contact details are never exposed to service tokens. */
function assertNotService(context: MembersContext): void {
  const user = requireAuth(context);
  if (user.role === 'SERVICE') {
    throw Errors.forbidden('This field is not available to service accounts');
  }
}

export const memberResolvers = {
  Query: {
    me: (_parent: unknown, _args: unknown, context: MembersContext) => {
      const user = requireAuth(context);
      return context.services.member.findAccount(user.accountId);
    },

    account: (_parent: unknown, args: { id: string }, context: MembersContext) => {
      assertCanReadAccount(context, args.id, { allowService: false });
      return context.services.member.findAccount(args.id);
    },

    member: (_parent: unknown, args: { id: string }, context: MembersContext) => {
      assertCanReadAccount(context, args.id, { allowService: true });
      return context.services.member.findMember(args.id);
    },

    members: (
      _parent: unknown,
      args: {
        first?: number | null;
        after?: string | null;
        search?: string | null;
        status?: string | null;
      },
      context: MembersContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.member.list(args);
    },
  },

  Mutation: {
    registerMember: (
      _parent: unknown,
      args: { input: RegisterMemberInput },
      context: MembersContext,
    ) => context.services.auth.register(args.input),

    login: (
      _parent: unknown,
      args: { input: { email: string; password: string } },
      context: MembersContext,
    ) => context.services.auth.login(args.input.email, args.input.password),

    refreshSession: (_parent: unknown, args: { refreshToken: string }, context: MembersContext) =>
      context.services.auth.refresh(args.refreshToken),

    logout: (_parent: unknown, args: { refreshToken: string }, context: MembersContext) =>
      context.services.auth.logout(args.refreshToken),

    verifyEmail: (_parent: unknown, args: { token: string }, context: MembersContext) =>
      context.services.auth.verifyEmail(args.token.trim()),

    resendEmailVerification: (_parent: unknown, _args: unknown, context: MembersContext) => {
      const user = requireAuth(context);
      return context.services.auth.resendVerification(user.accountId);
    },

    closeMyAccount: (_parent: unknown, _args: unknown, context: MembersContext) => {
      const user = requireAuth(context);
      return context.services.member.eraseAccount(user.accountId);
    },

    eraseAccount: (_parent: unknown, args: { accountId: string }, context: MembersContext) => {
      requireRole(context, 'ADMIN');
      return context.services.member.eraseAccount(args.accountId);
    },

    updateProfile: (
      _parent: unknown,
      args: { input: UpdateProfileInput },
      context: MembersContext,
    ) => {
      const user = requireAuth(context);
      return context.services.member.updateProfile(user.accountId, args.input);
    },

    setAccountStatus: (_parent: unknown, args: SetAccountStatusInput, context: MembersContext) => {
      const user = requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.member.setAccountStatus(user, args);
    },

    setMemberLimits: (_parent: unknown, args: SetMemberLimitsInput, context: MembersContext) => {
      requireRole(context, 'ADMIN');
      return context.services.member.setLimits(args);
    },
  },

  Account: {
    role: (account: AccountRow) => account.role.toUpperCase(),
    status: (account: AccountRow) => account.status.toUpperCase(),
    member: (account: AccountRow, _args: unknown, context: MembersContext) =>
      context.loaders.memberById.load(account.id),
    __resolveReference: (reference: { id: string }, context: MembersContext) =>
      context.loaders.accountById.load(reference.id),
  },

  Member: {
    tier: (member: MemberRow) => member.tier.toUpperCase(),
    account: (member: MemberRow, _args: unknown, context: MembersContext) =>
      context.loaders.accountById.load(member.id),
    phone: (member: MemberRow, _args: unknown, context: MembersContext) => {
      assertNotService(context);
      return member.phone;
    },
    address: (member: MemberRow, _args: unknown, context: MembersContext) => {
      assertNotService(context);
      return member.addressLine1
        ? {
            line1: member.addressLine1,
            line2: member.addressLine2,
            city: member.city,
            region: member.region,
            postalCode: member.postalCode,
            country: member.country,
          }
        : null;
    },
    __resolveReference: (reference: { id: string }, context: MembersContext) =>
      context.loaders.memberById.load(reference.id),
  },

  AuthPayload: {
    account: (payload: { account: AccountRow }) => payload.account,
  },
};

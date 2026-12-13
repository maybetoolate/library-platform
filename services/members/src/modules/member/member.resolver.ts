/**
 * Member and authentication resolvers.
 */
import { requireAuth, requireRole, requireStaff, isStaff, Errors } from '@lib/core';
import type { MembersContext } from '../../context.js';
import type {
  AccountRole,
  AccountRow,
  AccountStatus,
  MemberRow,
  MembershipTier,
} from '../../db/schema.js';
import type {
  GqlAccountRole,
  GqlAccountStatus,
  GqlMembershipTier,
  GqlResolvers,
} from '../../generated/graphql.js';

const ROLE_TO_GRAPHQL = {
  member: 'MEMBER',
  librarian: 'LIBRARIAN',
  admin: 'ADMIN',
} satisfies Record<AccountRole, GqlAccountRole>;

const STATUS_TO_GRAPHQL = {
  active: 'ACTIVE',
  suspended: 'SUSPENDED',
  closed: 'CLOSED',
} satisfies Record<AccountStatus, GqlAccountStatus>;

const TIER_TO_GRAPHQL = {
  basic: 'BASIC',
  student: 'STUDENT',
  premium: 'PREMIUM',
} satisfies Record<MembershipTier, GqlMembershipTier>;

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
    me: (_parent, _args, context) => {
      const user = requireAuth(context);
      return context.services.member.findAccount(user.accountId);
    },

    account: (_parent, args, context) => {
      assertCanReadAccount(context, args.id, { allowService: false });
      return context.services.member.findAccount(args.id);
    },

    member: (_parent, args, context) => {
      assertCanReadAccount(context, args.id, { allowService: true });
      return context.services.member.findMember(args.id);
    },

    members: (_parent, args, context) => {
      requireStaff(context);
      return context.services.member.list(args);
    },
  },

  Mutation: {
    registerMember: (_parent, args, context) => context.services.auth.register(args.input),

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
      return context.services.member.setAccountStatus(user, args);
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
      const account = await context.loaders.accountById.load(member.id);
      if (!account) throw Errors.notFound('Account', member.id);
      return account;
    },
    phone: (member: MemberRow, _args, context) => {
      assertNotService(context);
      return member.phone;
    },
    address: (member: MemberRow, _args, context) => {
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
} satisfies Pick<GqlResolvers, 'Query' | 'Mutation' | 'Account' | 'Member' | 'AuthPayload'>;

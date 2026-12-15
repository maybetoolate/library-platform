/**
 * Member enum translation.
 *
 * The GraphQL API uses upper-case enum values while PostgreSQL uses lower-case
 * ones. The maps are exhaustive, so a new database enum value fails to compile
 * until it is handled.
 */
import type { AccountRole, AccountStatus, MembershipTier } from '../../db/schema.js';
import type {
  GqlAccountRole,
  GqlAccountStatus,
  GqlMembershipTier,
} from '../../generated/graphql.js';
import { enumKeys } from '@lib/core';
import { ACCOUNT_ROLE_TO_JWT } from '../../domain/roles.js';

export const ROLE_TO_GRAPHQL: Record<AccountRole, GqlAccountRole> = ACCOUNT_ROLE_TO_JWT;

export const STATUS_TO_GRAPHQL = {
  active: 'ACTIVE',
  suspended: 'SUSPENDED',
  closed: 'CLOSED',
} satisfies Record<AccountStatus, GqlAccountStatus>;

export const STATUS_FROM_GRAPHQL = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CLOSED: 'closed',
} satisfies Record<GqlAccountStatus, AccountStatus>;

export const TIER_TO_GRAPHQL = {
  basic: 'BASIC',
  student: 'STUDENT',
  premium: 'PREMIUM',
} satisfies Record<MembershipTier, GqlMembershipTier>;

export const TIER_FROM_GRAPHQL = {
  BASIC: 'basic',
  STUDENT: 'student',
  PREMIUM: 'premium',
} satisfies Record<GqlMembershipTier, MembershipTier>;

/** GraphQL names used by input validation. */
export const GRAPHQL_ACCOUNT_STATUSES = enumKeys(STATUS_FROM_GRAPHQL);
export const GRAPHQL_MEMBERSHIP_TIERS = enumKeys(TIER_FROM_GRAPHQL);

/** Domain names used by service-level validation. */
export const ACCOUNT_STATUSES = enumKeys(STATUS_TO_GRAPHQL);

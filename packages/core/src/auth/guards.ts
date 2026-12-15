/**
 * Resolver-level authorisation helpers.
 *
 * Guards are ordinary functions rather than schema directives so that the rules
 * stay close to the business logic, are easy to unit test and work regardless of
 * how the schema is composed.
 */
import type { AuthUser, Role } from './jwt.js';
import { Errors } from '../errors.js';

/** Minimal shape required by all guards; subgraph contexts extend it. */
export interface AuthContextLike {
  auth: AuthUser | null;
}

/** Roles that may administer the platform. */
export const ADMIN_ROLES = ['ADMIN'] as const;

/** Staff roles, in the order used by `requireStaff()`. */
export const STAFF_ROLES = ['LIBRARIAN', 'ADMIN'] as const;

/** Staff plus inter-service callers. */
export const STAFF_OR_SERVICE_ROLES = [...STAFF_ROLES, 'SERVICE'] as const;

/** Requires any authenticated principal. */
export function requireAuth(context: AuthContextLike): AuthUser {
  if (!context.auth) throw Errors.unauthenticated();
  return context.auth;
}

/** Requires one of the given roles. */
export function requireRole(context: AuthContextLike, ...roles: Role[]): AuthUser {
  const user = requireAuth(context);
  if (!roles.includes(user.role)) throw Errors.forbidden();
  return user;
}

/**
 * Requires that the current principal is the given account or has one of the
 * privileged roles. Used by "my profile" style resolvers.
 */
export function requireSelfOrRole(
  context: AuthContextLike,
  accountId: string,
  ...roles: Role[]
): AuthUser {
  const user = requireAuth(context);
  if (user.accountId !== accountId && !roles.includes(user.role)) {
    throw Errors.forbidden();
  }
  return user;
}

/**
 * Requires a verified email address. Staff and service identities bypass the
 * check; unverified members can still read their profile and complete
 * verification, but cannot create loans, holds or uploads.
 */
export function requireVerified(context: AuthContextLike): AuthUser {
  const user = requireAuth(context);
  if (user.role === 'MEMBER' && !user.emailVerified) {
    throw Errors.forbidden('Verify your email address to continue');
  }
  return user;
}

/** True when the principal is staff (librarian or admin). */
export function isStaff(user: AuthUser): boolean {
  return user.role === 'LIBRARIAN' || user.role === 'ADMIN';
}

/** True when the principal is staff or an inter-service caller. */
export function isStaffOrService(user: AuthUser): boolean {
  return isStaff(user) || user.role === 'SERVICE';
}

/**
 * True when the principal owns the account, or is staff or a service caller.
 *
 * This is the read/write rule for account-scoped data exposed across subgraphs.
 */
export function isSelfOrStaffOrService(user: AuthUser, accountId: string): boolean {
  return user.accountId === accountId || isStaffOrService(user);
}

/** Requires an administrator, for privileged account operations. */
export function requireAdmin(context: AuthContextLike): AuthUser {
  return requireRole(context, ...ADMIN_ROLES);
}

/** Requires a staff principal (librarian or admin). */
export function requireStaff(context: AuthContextLike): AuthUser {
  return requireRole(context, ...STAFF_ROLES);
}

/** Requires a staff principal or an inter-service caller. */
export function requireStaffOrService(context: AuthContextLike): AuthUser {
  return requireRole(context, ...STAFF_OR_SERVICE_ROLES);
}

/**
 * Requires a human principal.
 *
 * Service tokens are trusted for machine-facing fields but must never read
 * personal contact data such as phone numbers or postal addresses.
 */
export function requireNotService(context: AuthContextLike): AuthUser {
  const user = requireAuth(context);
  if (user.role === 'SERVICE') {
    throw Errors.forbidden('This field is not available to service accounts');
  }
  return user;
}

/**
 * Requires that the principal is the given account or staff.
 *
 * Used for account-owned data that service tokens must not read, such as
 * profile details.
 */
export function requireSelfOrStaff(context: AuthContextLike, accountId: string): AuthUser {
  return requireSelfOrRole(context, accountId, ...STAFF_ROLES);
}

/**
 * Requires that the principal is the given account, staff or an inter-service
 * caller.
 *
 * Used by federation fields owned by another subgraph, such as a member's
 * loans, holds, fines and notifications.
 */
export function requireSelfOrStaffOrService(context: AuthContextLike, accountId: string): AuthUser {
  return requireSelfOrRole(context, accountId, ...STAFF_OR_SERVICE_ROLES);
}

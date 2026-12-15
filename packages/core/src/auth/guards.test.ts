import { describe, expect, it } from 'vitest';
import {
  ADMIN_ROLES,
  isStaff,
  isStaffOrService,
  isSelfOrStaffOrService,
  requireAdmin,
  requireAuth,
  requireNotService,
  requireRole,
  requireSelfOrRole,
  requireSelfOrStaff,
  requireSelfOrStaffOrService,
  requireStaff,
  requireStaffOrService,
  requireVerified,
  STAFF_OR_SERVICE_ROLES,
  STAFF_ROLES,
} from './guards.js';
import type { AuthUser } from './jwt.js';

const member: AuthUser = {
  accountId: 'member-1',
  email: 'member@example.com',
  role: 'MEMBER',
  emailVerified: false,
};
const verifiedMember: AuthUser = { ...member, emailVerified: true };
const librarian: AuthUser = {
  accountId: 'staff-1',
  email: 'staff@example.com',
  role: 'LIBRARIAN',
  emailVerified: true,
};
const admin: AuthUser = { ...librarian, accountId: 'admin-1', role: 'ADMIN' };
const service: AuthUser = {
  accountId: 'service:circulation',
  email: 'circulation@internal',
  role: 'SERVICE',
  emailVerified: true,
};

describe('auth guards', () => {
  it('requires a principal', () => {
    expect(() => requireAuth({ auth: null })).toThrow(/Authentication is required/i);
    expect(requireAuth({ auth: member })).toBe(member);
  });

  it('limits roles', () => {
    expect(requireRole({ auth: librarian }, 'LIBRARIAN', 'ADMIN')).toBe(librarian);
    expect(() => requireRole({ auth: member }, 'ADMIN')).toThrow(/not allowed/i);
  });

  it('blocks unverified members from obligations but not staff or services', () => {
    expect(() => requireVerified({ auth: member })).toThrow(/Verify your email/i);
    expect(requireVerified({ auth: verifiedMember })).toBe(verifiedMember);
    expect(requireVerified({ auth: librarian })).toBe(librarian);
    expect(requireVerified({ auth: service })).toBe(service);
  });

  it('allows self access or a privileged role', () => {
    expect(requireSelfOrRole({ auth: member }, 'member-1')).toBe(member);
    expect(requireSelfOrRole({ auth: librarian }, 'member-1', 'LIBRARIAN')).toBe(librarian);
    expect(() => requireSelfOrRole({ auth: member }, 'member-2')).toThrow(/not allowed/i);
  });

  it('allows self or staff, but not service callers, for account details', () => {
    expect(requireSelfOrStaff({ auth: member }, 'member-1')).toBe(member);
    expect(requireSelfOrStaff({ auth: librarian }, 'member-1')).toBe(librarian);
    expect(() => requireSelfOrStaff({ auth: service }, 'member-1')).toThrow(/not allowed/i);
    expect(() => requireSelfOrStaff({ auth: member }, 'member-2')).toThrow(/not allowed/i);
  });

  it('allows self, staff or service callers for cross-subgraph fields', () => {
    expect(requireSelfOrStaffOrService({ auth: member }, 'member-1')).toBe(member);
    expect(requireSelfOrStaffOrService({ auth: librarian }, 'member-1')).toBe(librarian);
    expect(requireSelfOrStaffOrService({ auth: service }, 'member-1')).toBe(service);
    expect(() => requireSelfOrStaffOrService({ auth: member }, 'member-2')).toThrow(/not allowed/i);
  });

  it('recognizes staff', () => {
    expect(isStaff(librarian)).toBe(true);
    expect(isStaff(member)).toBe(false);
    expect(isStaff(service)).toBe(false);
  });

  it('recognizes staff or service callers', () => {
    expect(isStaffOrService(librarian)).toBe(true);
    expect(isStaffOrService(service)).toBe(true);
    expect(isStaffOrService(member)).toBe(false);
  });

  it('recognizes the owner of account-scoped data', () => {
    expect(isSelfOrStaffOrService(member, 'member-1')).toBe(true);
    expect(isSelfOrStaffOrService(librarian, 'member-1')).toBe(true);
    expect(isSelfOrStaffOrService(service, 'member-1')).toBe(true);
    expect(isSelfOrStaffOrService(member, 'member-2')).toBe(false);
  });

  it('exposes the role groups used by resolvers', () => {
    expect(ADMIN_ROLES).toEqual(['ADMIN']);
    expect(STAFF_ROLES).toEqual(['LIBRARIAN', 'ADMIN']);
    expect(STAFF_OR_SERVICE_ROLES).toEqual(['LIBRARIAN', 'ADMIN', 'SERVICE']);
  });

  it('requires an administrator', () => {
    expect(requireAdmin({ auth: admin })).toBe(admin);
    expect(() => requireAdmin({ auth: librarian })).toThrow(/not allowed/i);
    expect(() => requireAdmin({ auth: member })).toThrow(/not allowed/i);
  });

  it('requires staff', () => {
    expect(requireStaff({ auth: librarian })).toBe(librarian);
    expect(() => requireStaff({ auth: member })).toThrow(/not allowed/i);
  });

  it('requires a human principal for personal fields', () => {
    expect(requireNotService({ auth: member })).toBe(member);
    expect(requireNotService({ auth: librarian })).toBe(librarian);
    expect(() => requireNotService({ auth: service })).toThrow(/service accounts/i);
  });

  it('requires staff or a service caller', () => {
    expect(requireStaffOrService({ auth: librarian })).toBe(librarian);
    expect(requireStaffOrService({ auth: service })).toBe(service);
    expect(() => requireStaffOrService({ auth: member })).toThrow(/not allowed/i);
  });
});

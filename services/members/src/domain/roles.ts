/**
 * Account role translation.
 *
 * Database roles are the lower-case form of the JWT and GraphQL roles. Service
 * identities authenticate without an account row, so they are not part of this
 * map; only `SERVICE` tokens carry that role.
 */
import type { Role } from '@lib/core';
import type { AccountRole } from '../db/schema.js';

export const ACCOUNT_ROLE_TO_JWT = {
  member: 'MEMBER',
  librarian: 'LIBRARIAN',
  admin: 'ADMIN',
} satisfies Record<AccountRole, Role>;

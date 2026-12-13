/**
 * Member profile and administration use-cases.
 */
import {
  buildConnection,
  Errors,
  keysetBoundary,
  normalizeFirst,
  parseInput,
  type AuthUser,
} from '@lib/core';
import { z } from 'zod';
import type {
  AccountRow,
  AccountStatus,
  MemberRow,
  MembershipTier,
  NewMemberRow,
} from '../../db/schema.js';
import type { MembersRepository } from '../../repository/members.repository.js';
import type { MembersEventPublisher } from '../../events.js';
import { addressInputSchema } from '../../domain/address.js';

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(200).optional(),
  phone: z.string().trim().max(32).nullish(),
  address: addressInputSchema.nullish(),
});

const setStatusSchema = z.object({
  accountId: z.string().uuid(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'CLOSED']),
  reason: z.string().trim().max(500).optional(),
});

const setLimitsSchema = z.object({
  memberId: z.string().uuid(),
  maxActiveLoans: z.number().int().min(0).max(100),
  maxHolds: z.number().int().min(0).max(100),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type SetAccountStatusInput = z.infer<typeof setStatusSchema>;
export type SetMemberLimitsInput = z.infer<typeof setLimitsSchema>;

export class MemberService {
  constructor(
    private readonly repository: MembersRepository,
    private readonly events: MembersEventPublisher,
  ) {}

  async findAccount(id: string): Promise<AccountRow | null> {
    return this.repository.findAccountById(id);
  }

  async findMember(id: string): Promise<MemberRow | null> {
    return this.repository.findMemberById(id);
  }

  async list(args: {
    first?: number | null;
    after?: string | null;
    search?: string | null;
    status?: string | null;
  }) {
    const first = normalizeFirst(args.first);
    const { rows, totalCount } = await this.repository.listMembers({
      first,
      boundary: keysetBoundary(args.after),
      search: args.search,
      status: args.status ? (args.status.toLowerCase() as AccountStatus) : null,
    });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async updateProfile(accountId: string, input: UpdateProfileInput): Promise<AccountRow> {
    const data = parseInput(updateProfileSchema, input);

    const account = await this.repository.updateAccount(accountId, {
      ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
    });
    if (!account) throw Errors.notFound('Account', accountId);

    const member = await this.repository.findMemberById(accountId);
    if (!member) {
      if (data.address !== undefined) {
        throw Errors.badInput('Only library members have a postal address');
      }
      return account;
    }

    const values: Partial<NewMemberRow> = {};
    if (data.phone !== undefined) values.phone = data.phone ?? null;
    if (data.address !== undefined) {
      values.addressLine1 = data.address?.line1 ?? null;
      values.addressLine2 = data.address?.line2 ?? null;
      values.city = data.address?.city ?? null;
      values.region = data.address?.region ?? null;
      values.postalCode = data.address?.postalCode ?? null;
      values.country = data.address?.country ?? null;
    }

    const updated =
      Object.keys(values).length > 0
        ? ((await this.repository.updateMember(accountId, values)) ?? member)
        : member;

    await this.events.memberUpdated(account, updated);
    return account;
  }

  async setAccountStatus(actor: AuthUser, input: SetAccountStatusInput): Promise<AccountRow> {
    const data = parseInput(setStatusSchema, input);
    const target = await this.repository.findAccountById(data.accountId);
    if (!target) throw Errors.notFound('Account', data.accountId);

    // Only administrators may change another administrator's status.
    if (target.role === 'admin' && actor.role !== 'ADMIN') {
      throw Errors.forbidden('Only administrators can modify administrator accounts');
    }

    const account = await this.repository.updateAccount(data.accountId, {
      status: data.status.toLowerCase() as AccountStatus,
    });
    if (!account) throw Errors.notFound('Account', data.accountId);

    await this.events.statusChanged(account.id, account.status, data.reason);
    return account;
  }

  /**
   * Irreversibly anonymizes an account. Self-service erasure and an
   * administrator-initiated erasure share this path; the resolver decides who
   * may call it. The last administrator cannot be erased, which would lock
   * everyone out of staff functions.
   */
  async eraseAccount(accountId: string): Promise<boolean> {
    const target = await this.repository.findAccountById(accountId);
    if (!target) throw Errors.notFound('Account', accountId);
    if (target.status === 'closed' && target.email.endsWith('@anonymized.invalid')) return true;

    if (target.role === 'admin' && (await this.repository.countAdmins()) <= 1) {
      throw Errors.conflict('Cannot erase the last administrator account');
    }

    const erased = await this.repository.anonymizeAccount(accountId);
    if (!erased) throw Errors.notFound('Account', accountId);

    await this.events.statusChanged(accountId, 'closed', 'account erased');
    await this.events.memberErased(accountId);
    return true;
  }

  async setLimits(input: SetMemberLimitsInput): Promise<MemberRow> {
    const data = parseInput(setLimitsSchema, input);
    const member = await this.repository.updateMember(data.memberId, {
      maxActiveLoans: data.maxActiveLoans,
      maxHolds: data.maxHolds,
    });
    if (!member) throw Errors.notFound('Member', data.memberId);

    const account = await this.repository.findAccountById(member.id);
    if (account) await this.events.memberUpdated(account, member);
    return member;
  }

  /** Used by the mapper layer to keep enum conversion in one place. */
  static tierToGraphQL(tier: MembershipTier): string {
    return tier.toUpperCase();
  }
}

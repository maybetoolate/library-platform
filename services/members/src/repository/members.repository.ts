/**
 * Account and member persistence.
 */
import { randomBytes } from 'node:crypto';
import { and, count, eq, ilike, inArray, or, type SQL } from 'drizzle-orm';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../db/client.js';
import {
  accounts,
  members,
  type AccountRow,
  type AccountStatus,
  type MemberRow,
  type MembershipTier,
  type NewAccountRow,
  type NewMemberRow,
} from '../db/schema.js';
import { limitsForTier } from '../domain/tiers.js';
import { generateMembershipNumber } from '../domain/membership-number.js';

export interface AddressData {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

export interface CreateMemberAccountInput {
  email: string;
  passwordHash: string;
  displayName: string;
  tier: MembershipTier;
  phone?: string | null;
  address?: AddressData | null;
}

export interface ListMembersParams {
  first: number;
  boundary: { createdAt: Date; id: string } | null;
  search?: string | null;
  status?: AccountStatus | null;
}

export class MembersRepository {
  constructor(private readonly db: Db) {}

  async findAccountById(id: string): Promise<AccountRow | null> {
    const [row] = await this.db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
    return row ?? null;
  }

  async findAccountsByIds(ids: string[]): Promise<AccountRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(accounts).where(inArray(accounts.id, ids));
  }

  async findAccountByEmail(email: string): Promise<AccountRow | null> {
    const [row] = await this.db.select().from(accounts).where(eq(accounts.email, email)).limit(1);
    return row ?? null;
  }

  async findMemberById(id: string): Promise<MemberRow | null> {
    const [row] = await this.db.select().from(members).where(eq(members.id, id)).limit(1);
    return row ?? null;
  }

  async findMembersByIds(ids: string[]): Promise<MemberRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(members).where(inArray(members.id, ids));
  }

  async createMemberAccount(
    input: CreateMemberAccountInput,
  ): Promise<{ account: AccountRow; member: MemberRow }> {
    const limits = limitsForTier(input.tier);

    // Membership numbers are random; retry the whole transaction on the
    // (very unlikely) unique violation instead of pre-checking.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.db.transaction(async (tx) => {
          const [account] = await tx
            .insert(accounts)
            .values({
              email: input.email,
              passwordHash: input.passwordHash,
              displayName: input.displayName,
              role: 'member',
            })
            .returning();
          if (!account) throw new Error('Account insert returned no row');

          const [member] = await tx
            .insert(members)
            .values({
              id: account.id,
              membershipNumber: generateMembershipNumber(),
              tier: input.tier,
              phone: input.phone ?? null,
              addressLine1: input.address?.line1 ?? null,
              addressLine2: input.address?.line2 ?? null,
              city: input.address?.city ?? null,
              region: input.address?.region ?? null,
              postalCode: input.address?.postalCode ?? null,
              country: input.address?.country ?? null,
              maxActiveLoans: limits.maxActiveLoans,
              maxHolds: limits.maxHolds,
            })
            .returning();
          if (!member) throw new Error('Member insert returned no row');

          return { account, member };
        });
      } catch (error) {
        const pgError = error as { code?: string; constraint?: string };
        const retryable =
          pgError.code === '23505' && pgError.constraint === 'members_membership_number_unique';
        if (!retryable || attempt === 3) throw error;
      }
    }

    throw new Error('Unreachable');
  }

  async createStaffAccount(values: NewAccountRow): Promise<AccountRow> {
    const [row] = await this.db.insert(accounts).values(values).returning();
    if (!row) throw new Error('Account insert returned no row');
    return row;
  }

  async updateAccount(id: string, values: Partial<NewAccountRow>): Promise<AccountRow | null> {
    const [row] = await this.db.update(accounts).set(values).where(eq(accounts.id, id)).returning();
    return row ?? null;
  }

  async updateMember(id: string, values: Partial<NewMemberRow>): Promise<MemberRow | null> {
    const [row] = await this.db.update(members).set(values).where(eq(members.id, id)).returning();
    return row ?? null;
  }

  async touchLastLogin(id: string): Promise<void> {
    await this.db.update(accounts).set({ lastLoginAt: new Date() }).where(eq(accounts.id, id));
  }

  async markEmailVerified(id: string): Promise<AccountRow | null> {
    return this.updateAccount(id, { emailVerified: true });
  }

  /**
   * Irreversibly replaces personal data while keeping the account row (and its
   * id) for referential integrity with circulation history. The email is moved
   * to the reserved `.invalid` TLD, the password is replaced with random bytes
   * and all profile contact data is cleared.
   */
  async anonymizeAccount(id: string): Promise<AccountRow | null> {
    return this.db.transaction(async (tx) => {
      const [account] = await tx
        .update(accounts)
        .set({
          email: `deleted+${id}@anonymized.invalid`,
          displayName: 'Deleted member',
          passwordHash: `erased$${randomBytes(32).toString('hex')}`,
          status: 'closed',
          emailVerified: false,
          lastLoginAt: null,
        })
        .where(eq(accounts.id, id))
        .returning();

      if (!account) return null;

      await tx
        .update(members)
        .set({
          phone: null,
          addressLine1: null,
          addressLine2: null,
          city: null,
          region: null,
          postalCode: null,
          country: null,
          membershipNumber: `DELETED-${id.slice(0, 8)}`,
        })
        .where(eq(members.id, id));

      return account;
    });
  }

  async countAdmins(): Promise<number> {
    const result = await this.db
      .select({ value: count() })
      .from(accounts)
      .where(eq(accounts.role, 'admin'));
    return Number(result[0]?.value ?? 0);
  }

  async listMembers(params: ListMembersParams): Promise<{ rows: MemberRow[]; totalCount: number }> {
    const filters: SQL[] = [];

    if (params.status) {
      filters.push(eq(accounts.status, params.status));
    }
    if (params.search?.trim()) {
      const term = `%${params.search.trim()}%`;
      const searchCondition = or(
        ilike(accounts.email, term),
        ilike(accounts.displayName, term),
        ilike(members.membershipNumber, term),
      );
      if (searchCondition) filters.push(searchCondition);
    }

    const where = filters.length > 0 ? and(...filters) : undefined;
    const baseQuery = this.db
      .select({ member: members })
      .from(members)
      .innerJoin(accounts, eq(accounts.id, members.id));

    const totalResult = await this.db
      .select({ value: count() })
      .from(members)
      .innerJoin(accounts, eq(accounts.id, members.id))
      .where(where);

    const keyset = keysetPredicate(members.createdAt, members.id, params.boundary);
    const rows = await baseQuery
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(members.createdAt, members.id))
      .limit(params.first + 1)
      .then((result) => result.map((row) => row.member));

    return { rows, totalCount: Number(totalResult[0]?.value ?? 0) };
  }
}

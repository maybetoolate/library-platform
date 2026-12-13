/**
 * Circulation persistence.
 *
 * Every SQL statement for copies, loans, holds, fines and the local member
 * projection lives here. Mutating use-cases that must be atomic (borrowing a
 * copy, checking one in and assigning it to the next hold) run inside a single
 * transaction so an inconsistent loan/copy state can never be committed.
 */
import {
  and,
  asc,
  count,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
  sum,
  type SQL,
} from 'drizzle-orm';
import { groupBy, firstOrNull } from '@lib/core';
import { keysetOrder, keysetPredicate } from '@lib/db';
import type { Db } from '../db/client.js';
import {
  copies,
  fines,
  holds,
  loans,
  memberSnapshots,
  type CopyRow,
  type CopyStatus,
  type FineReason,
  type FineRow,
  type HoldRow,
  type HoldStatus,
  type LoanRow,
  type LoanStatus,
  type MemberSnapshotRow,
  type NewCopyRow,
  type NewFineRow,
  type NewHoldRow,
  type NewLoanRow,
  type NewMemberSnapshotRow,
} from '../db/schema.js';

export interface KeysetBoundary {
  createdAt: Date;
  id: string;
}

export interface ListCopiesFilter {
  bookId?: string | null;
  status?: CopyStatus | null;
  search?: string | null;
}

export interface ListLoansFilter {
  memberId?: string | null;
  bookId?: string | null;
  status?: LoanStatus | null;
  copyId?: string | null;
}

export interface ListHoldsFilter {
  memberId?: string | null;
  bookId?: string | null;
  status?: HoldStatus | null;
}

export interface ListFinesFilter {
  memberId?: string | null;
  status?: 'unpaid' | 'paid' | 'waived' | null;
  loanId?: string | null;
}

export interface PagedParams<TFilter> {
  first: number;
  boundary: KeysetBoundary | null;
  filter: TFilter;
}

export interface BookStats {
  totalCopies: number;
  availableCopies: number;
  onLoanCopies: number;
  activeHolds: number;
}

export interface MemberStats {
  activeLoans: number;
  activeHolds: number;
  unpaidFineCents: number;
}

export interface CreateLoanInput {
  values: NewLoanRow;
  /** Copy state the borrower is allowed to claim. */
  expectedCopyStatus: Extract<CopyStatus, 'available' | 'reserved'>;
  /** Maximum number of simultaneously open loans for the member. */
  maxActiveLoans: number;
  /** Ready hold being fulfilled by this loan, if any. */
  fulfillHoldId?: string | null;
  /** Reserved copy to release when the hold is fulfilled from another copy. */
  releaseCopyId?: string | null;
  /** Expiry applied when the released copy is offered to the next hold. */
  holdExpiresAt: Date;
}

export type CreateLoanOutcome =
  | { outcome: 'created'; loan: LoanRow; copy: CopyRow }
  | { outcome: 'copy_unavailable' }
  | { outcome: 'limit_reached' };

export type CreateHoldOutcome =
  | { outcome: 'created'; hold: HoldRow }
  | { outcome: 'limit_reached' };

export interface ReturnLoanInput {
  loanId: string;
  returnedAt: Date;
  fineCents: number;
  fineReason: FineReason;
  /** When the next pending hold should expire after being marked ready. */
  holdExpiresAt: Date;
}

export interface ReturnLoanResult {
  loan: LoanRow;
  copy: CopyRow;
  fine: FineRow | null;
  readyHold: HoldRow | null;
}

export interface ExpiredHoldResult {
  expired: HoldRow;
  readyHold: HoldRow | null;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export class CirculationRepository {
  constructor(private readonly db: Db) {}

  // ---------------------------------------------------------------------------
  // Copies
  // ---------------------------------------------------------------------------

  async findCopyById(id: string): Promise<CopyRow | null> {
    return firstOrNull(this.db.select().from(copies).where(eq(copies.id, id)).limit(1));
  }

  async findCopiesByIds(ids: string[]): Promise<CopyRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(copies).where(inArray(copies.id, ids));
  }

  async findCopyByBarcode(barcode: string): Promise<CopyRow | null> {
    return firstOrNull(this.db.select().from(copies).where(eq(copies.barcode, barcode)).limit(1));
  }

  async listCopies(params: PagedParams<ListCopiesFilter>): Promise<{
    rows: CopyRow[];
    totalCount: number;
  }> {
    const filters: SQL[] = [];

    if (params.filter.bookId) filters.push(eq(copies.bookId, params.filter.bookId));
    if (params.filter.status) filters.push(eq(copies.status, params.filter.status));
    if (params.filter.search?.trim()) {
      filters.push(ilike(copies.barcode, `%${params.filter.search.trim()}%`));
    }

    const where = filters.length > 0 ? and(...filters) : undefined;

    const totalResult = await this.db.select({ value: count() }).from(copies).where(where);
    const keyset = keysetPredicate(copies.createdAt, copies.id, params.boundary);

    const rows = await this.db
      .select()
      .from(copies)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(copies.createdAt, copies.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalResult[0]?.value ?? 0) };
  }

  async listCopiesByBookId(bookId: string): Promise<CopyRow[]> {
    return this.db
      .select()
      .from(copies)
      .where(eq(copies.bookId, bookId))
      .orderBy(asc(copies.createdAt));
  }

  /** Batched variant used by the `Book.copies` DataLoader, grouped by book. */
  async copiesByBookIds(bookIds: string[]): Promise<Map<string, CopyRow[]>> {
    if (bookIds.length === 0) return new Map();

    const rows = await this.db
      .select()
      .from(copies)
      .where(inArray(copies.bookId, bookIds))
      .orderBy(asc(copies.createdAt));

    return groupBy(
      rows,
      (row) => row.bookId,
      (row) => row,
    );
  }

  /** Ready hold that currently reserves a specific copy, if any. */
  async findReadyHoldByCopy(copyId: string): Promise<HoldRow | null> {
    return firstOrNull(
      this.db
        .select()
        .from(holds)
        .where(and(eq(holds.reservedCopyId, copyId), eq(holds.status, 'ready')))
        .limit(1),
    );
  }

  async createCopy(values: NewCopyRow): Promise<CopyRow> {
    const [row] = await this.db.insert(copies).values(values).returning();
    if (!row) throw new Error('Copy insert returned no row');
    return row;
  }

  async updateCopy(id: string, values: Partial<NewCopyRow>): Promise<CopyRow | null> {
    return firstOrNull(this.db.update(copies).set(values).where(eq(copies.id, id)).returning());
  }

  async deleteCopy(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(copies)
      .where(eq(copies.id, id))
      .returning({ id: copies.id });
    return deleted.length > 0;
  }

  async countAvailableCopies(bookId: string): Promise<number> {
    const result = await this.db
      .select({ value: count() })
      .from(copies)
      .where(and(eq(copies.bookId, bookId), eq(copies.status, 'available')));
    return Number(result[0]?.value ?? 0);
  }

  /** Batched copy counts used by the federated `Book` extension. */
  async statsForBooks(bookIds: string[]): Promise<Map<string, BookStats>> {
    const stats = new Map<string, BookStats>();
    if (bookIds.length === 0) return stats;

    for (const bookId of bookIds) {
      stats.set(bookId, { totalCopies: 0, availableCopies: 0, onLoanCopies: 0, activeHolds: 0 });
    }

    const copyRows = await this.db
      .select({ bookId: copies.bookId, status: copies.status, value: count() })
      .from(copies)
      .where(inArray(copies.bookId, bookIds))
      .groupBy(copies.bookId, copies.status);

    for (const row of copyRows) {
      const entry = stats.get(row.bookId);
      if (!entry) continue;
      const value = Number(row.value);
      entry.totalCopies += value;
      if (row.status === 'available') entry.availableCopies += value;
      if (row.status === 'on_loan') entry.onLoanCopies += value;
    }

    const holdRows = await this.db
      .select({ bookId: holds.bookId, value: count() })
      .from(holds)
      .where(and(inArray(holds.bookId, bookIds), inArray(holds.status, ['pending', 'ready'])))
      .groupBy(holds.bookId);

    for (const row of holdRows) {
      const entry = stats.get(row.bookId);
      if (entry) entry.activeHolds = Number(row.value);
    }

    return stats;
  }

  // ---------------------------------------------------------------------------
  // Member projection
  // ---------------------------------------------------------------------------

  async findMemberSnapshot(memberId: string): Promise<MemberSnapshotRow | null> {
    return firstOrNull(
      this.db.select().from(memberSnapshots).where(eq(memberSnapshots.memberId, memberId)).limit(1),
    );
  }

  async upsertMemberSnapshot(
    values: NewMemberSnapshotRow,
    syncedAt = new Date(),
  ): Promise<MemberSnapshotRow> {
    const [row] = await this.db
      .insert(memberSnapshots)
      .values({ ...values, syncedAt })
      .onConflictDoUpdate({
        target: memberSnapshots.memberId,
        set: {
          email: values.email,
          displayName: values.displayName,
          membershipNumber: values.membershipNumber ?? null,
          status: values.status ?? 'active',
          tier: values.tier ?? 'basic',
          maxActiveLoans: values.maxActiveLoans ?? 5,
          maxHolds: values.maxHolds ?? 3,
          syncedAt,
        },
      })
      .returning();
    if (!row) throw new Error('Member snapshot upsert returned no row');
    return row;
  }

  async updateMemberSnapshotStatus(
    memberId: string,
    status: MemberSnapshotRow['status'],
  ): Promise<MemberSnapshotRow | null> {
    return firstOrNull(
      this.db
        .update(memberSnapshots)
        .set({ status, syncedAt: new Date() })
        .where(eq(memberSnapshots.memberId, memberId))
        .returning(),
    );
  }

  async findSnapshotsByIds(ids: string[]): Promise<MemberSnapshotRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(memberSnapshots).where(inArray(memberSnapshots.memberId, ids));
  }

  // ---------------------------------------------------------------------------
  // Loans
  // ---------------------------------------------------------------------------

  async findLoanById(id: string): Promise<LoanRow | null> {
    return firstOrNull(this.db.select().from(loans).where(eq(loans.id, id)).limit(1));
  }

  async findLoansByIds(ids: string[]): Promise<LoanRow[]> {
    if (ids.length === 0) return [];
    return this.db.select().from(loans).where(inArray(loans.id, ids));
  }

  async findOpenLoanForCopy(copyId: string): Promise<LoanRow | null> {
    return firstOrNull(
      this.db
        .select()
        .from(loans)
        .where(and(eq(loans.copyId, copyId), inArray(loans.status, ['active', 'overdue'])))
        .limit(1),
    );
  }

  async findOpenLoanForMemberBook(memberId: string, bookId: string): Promise<LoanRow | null> {
    return firstOrNull(
      this.db
        .select()
        .from(loans)
        .where(
          and(
            eq(loans.memberId, memberId),
            eq(loans.bookId, bookId),
            inArray(loans.status, ['active', 'overdue']),
          ),
        )
        .limit(1),
    );
  }

  async listLoans(params: PagedParams<ListLoansFilter>): Promise<{
    rows: LoanRow[];
    totalCount: number;
  }> {
    const filters: SQL[] = [];

    if (params.filter.memberId) filters.push(eq(loans.memberId, params.filter.memberId));
    if (params.filter.bookId) filters.push(eq(loans.bookId, params.filter.bookId));
    if (params.filter.copyId) filters.push(eq(loans.copyId, params.filter.copyId));
    if (params.filter.status) filters.push(eq(loans.status, params.filter.status));

    const where = filters.length > 0 ? and(...filters) : undefined;
    const totalResult = await this.db.select({ value: count() }).from(loans).where(where);
    const keyset = keysetPredicate(loans.createdAt, loans.id, params.boundary);

    const rows = await this.db
      .select()
      .from(loans)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(loans.createdAt, loans.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalResult[0]?.value ?? 0) };
  }

  async countOpenLoans(memberId: string): Promise<number> {
    const result = await this.db
      .select({ value: count() })
      .from(loans)
      .where(and(eq(loans.memberId, memberId), inArray(loans.status, ['active', 'overdue'])));
    return Number(result[0]?.value ?? 0);
  }

  /** Batched loan/hold/fine summary used by the federated `Member` extension. */
  async statsForMembers(memberIds: string[]): Promise<Map<string, MemberStats>> {
    const stats = new Map<string, MemberStats>();
    if (memberIds.length === 0) return stats;
    for (const id of memberIds) {
      stats.set(id, { activeLoans: 0, activeHolds: 0, unpaidFineCents: 0 });
    }

    const loanRows = await this.db
      .select({ memberId: loans.memberId, value: count() })
      .from(loans)
      .where(and(inArray(loans.memberId, memberIds), inArray(loans.status, ['active', 'overdue'])))
      .groupBy(loans.memberId);
    for (const row of loanRows) {
      const entry = stats.get(row.memberId);
      if (entry) entry.activeLoans = Number(row.value);
    }

    const holdRows = await this.db
      .select({ memberId: holds.memberId, value: count() })
      .from(holds)
      .where(and(inArray(holds.memberId, memberIds), inArray(holds.status, ['pending', 'ready'])))
      .groupBy(holds.memberId);
    for (const row of holdRows) {
      const entry = stats.get(row.memberId);
      if (entry) entry.activeHolds = Number(row.value);
    }

    const fineRows = await this.db
      .select({ memberId: fines.memberId, value: sum(fines.amountCents) })
      .from(fines)
      .where(and(inArray(fines.memberId, memberIds), eq(fines.status, 'unpaid')))
      .groupBy(fines.memberId);
    for (const row of fineRows) {
      const entry = stats.get(row.memberId);
      if (entry) entry.unpaidFineCents = Number(row.value ?? 0);
    }

    return stats;
  }

  /**
   * Serialises concurrent writes for one member so loan/hold entitlement
   * counts cannot be bypassed by parallel requests.
   */
  private async lockMember(tx: Tx, memberId: string): Promise<void> {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${memberId}::text, 0))`);
  }

  /**
   * Offsets a copy to the oldest pending hold for the same book.
   *
   * Runs inside the caller's transaction so a returned/released copy is never
   * briefly visible as available while a hold is waiting.
   */
  private async reserveCopyForOldestPendingHold(
    tx: Tx,
    bookId: string,
    copyId: string,
    now: Date,
    expiresAt: Date,
  ): Promise<HoldRow | null> {
    const readyHold = await firstOrNull(
      tx
        .update(holds)
        .set({
          status: 'ready',
          notifiedAt: now,
          expiresAt,
          reservedCopyId: copyId,
        })
        .where(
          and(
            eq(holds.bookId, bookId),
            eq(holds.status, 'pending'),
            sql`${holds.id} = (
              select h.id from ${holds} h
              where h.book_id = ${bookId} and h.status = 'pending'
              order by h.placed_at asc, h.id asc
              limit 1
            )`,
          ),
        )
        .returning(),
    );
    return readyHold;
  }

  /**
   * Atomically claims a copy and inserts the loan.
   *
   * The conditional `UPDATE ... WHERE status = expected` is the concurrency
   * guard: two borrowers scanning the same barcode race here, and exactly one
   * update returns a row. The member-level advisory lock makes the numeric
   * loan limit safe under concurrent requests for different books.
   */
  async createLoan(input: CreateLoanInput): Promise<CreateLoanOutcome> {
    return this.db.transaction(async (tx) => {
      await this.lockMember(tx, input.values.memberId);

      const [openLoanRow] = await tx
        .select({ value: count() })
        .from(loans)
        .where(
          and(
            eq(loans.memberId, input.values.memberId),
            inArray(loans.status, ['active', 'overdue']),
          ),
        );
      if (Number(openLoanRow?.value ?? 0) >= input.maxActiveLoans) {
        return { outcome: 'limit_reached' } as const;
      }

      const copy = await firstOrNull(
        tx
          .update(copies)
          .set({ status: 'on_loan' })
          .where(
            and(eq(copies.id, input.values.copyId), eq(copies.status, input.expectedCopyStatus)),
          )
          .returning(),
      );
      if (!copy) return { outcome: 'copy_unavailable' } as const;

      if (input.releaseCopyId && input.releaseCopyId !== copy.id) {
        const released = await firstOrNull(
          tx
            .update(copies)
            .set({ status: 'available' })
            .where(and(eq(copies.id, input.releaseCopyId), eq(copies.status, 'reserved')))
            .returning(),
        );

        if (released) {
          const nextHold = await this.reserveCopyForOldestPendingHold(
            tx,
            released.bookId,
            released.id,
            new Date(),
            input.holdExpiresAt,
          );
          if (nextHold) {
            await tx.update(copies).set({ status: 'reserved' }).where(eq(copies.id, released.id));
          }
        }
      }

      const [loan] = await tx.insert(loans).values(input.values).returning();
      if (!loan) throw new Error('Loan insert returned no row');

      if (input.fulfillHoldId) {
        await tx
          .update(holds)
          .set({ status: 'fulfilled', fulfilledAt: new Date(), reservedCopyId: null })
          .where(
            and(eq(holds.id, input.fulfillHoldId), inArray(holds.status, ['pending', 'ready'])),
          );
      }

      return { outcome: 'created', loan, copy } as const;
    });
  }

  /**
   * Renews a loan only when it is still open at the renewal count the caller
   * based its decision on. Prevents a concurrent return from being undone.
   */
  async renewLoan(
    id: string,
    expectedRenewedCount: number,
    values: Partial<NewLoanRow>,
  ): Promise<LoanRow | null> {
    return firstOrNull(
      this.db
        .update(loans)
        .set(values)
        .where(
          and(
            eq(loans.id, id),
            inArray(loans.status, ['active', 'overdue']),
            eq(loans.renewedCount, expectedRenewedCount),
          ),
        )
        .returning(),
    );
  }

  /**
   * Checks a copy in, assesses an optional fine and immediately allocates the
   * copy to the oldest pending hold for the same book.
   */
  async returnLoan(input: ReturnLoanInput): Promise<ReturnLoanResult | null> {
    return this.db.transaction(async (tx) => {
      const existing = await firstOrNull(
        tx.select().from(loans).where(eq(loans.id, input.loanId)).for('update').limit(1),
      );
      if (!existing) return null;

      const loan = await firstOrNull(
        tx
          .update(loans)
          .set({
            returnedAt: input.returnedAt,
            status: 'returned',
            dueReminderSentAt: existing.dueReminderSentAt,
          })
          .where(and(eq(loans.id, input.loanId), inArray(loans.status, ['active', 'overdue'])))
          .returning(),
      );
      if (!loan) return null;

      const copy = await firstOrNull(
        tx
          .update(copies)
          .set({ status: 'available' })
          .where(eq(copies.id, loan.copyId))
          .returning(),
      );
      if (!copy) throw new Error('Copy update returned no row');

      let fine: FineRow | null = null;
      if (input.fineCents > 0) {
        fine = await firstOrNull(
          tx
            .insert(fines)
            .values({
              loanId: loan.id,
              memberId: loan.memberId,
              amountCents: input.fineCents,
              reason: input.fineReason,
            })
            .returning(),
        );
      }

      const readyHold = await this.reserveCopyForOldestPendingHold(
        tx,
        loan.bookId,
        copy.id,
        input.returnedAt,
        input.holdExpiresAt,
      );

      if (readyHold) {
        await tx.update(copies).set({ status: 'reserved' }).where(eq(copies.id, copy.id));
        copy.status = 'reserved';
      }

      return { loan, copy, fine, readyHold };
    });
  }

  // ---------------------------------------------------------------------------
  // Holds
  // ---------------------------------------------------------------------------

  async findHoldById(id: string): Promise<HoldRow | null> {
    return firstOrNull(this.db.select().from(holds).where(eq(holds.id, id)).limit(1));
  }

  async findOpenHoldForMemberBook(memberId: string, bookId: string): Promise<HoldRow | null> {
    return firstOrNull(
      this.db
        .select()
        .from(holds)
        .where(
          and(
            eq(holds.memberId, memberId),
            eq(holds.bookId, bookId),
            inArray(holds.status, ['pending', 'ready']),
          ),
        )
        .limit(1),
    );
  }

  /** Ready hold reserved for this member/book, used when claiming a copy. */
  async findReadyHoldForMemberBook(memberId: string, bookId: string): Promise<HoldRow | null> {
    return firstOrNull(
      this.db
        .select()
        .from(holds)
        .where(
          and(eq(holds.memberId, memberId), eq(holds.bookId, bookId), eq(holds.status, 'ready')),
        )
        .limit(1),
    );
  }

  async hasOutstandingHolds(bookId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: holds.id })
      .from(holds)
      .where(and(eq(holds.bookId, bookId), inArray(holds.status, ['pending', 'ready'])))
      .limit(1);
    return Boolean(row);
  }

  async countOpenHolds(memberId: string): Promise<number> {
    const result = await this.db
      .select({ value: count() })
      .from(holds)
      .where(and(eq(holds.memberId, memberId), inArray(holds.status, ['pending', 'ready'])));
    return Number(result[0]?.value ?? 0);
  }

  async createHold(values: NewHoldRow, maxOpenHolds: number): Promise<CreateHoldOutcome> {
    return this.db.transaction(async (tx) => {
      await this.lockMember(tx, values.memberId);

      const [openHoldRow] = await tx
        .select({ value: count() })
        .from(holds)
        .where(
          and(eq(holds.memberId, values.memberId), inArray(holds.status, ['pending', 'ready'])),
        );
      if (Number(openHoldRow?.value ?? 0) >= maxOpenHolds) {
        return { outcome: 'limit_reached' } as const;
      }

      const [row] = await tx.insert(holds).values(values).returning();
      if (!row) throw new Error('Hold insert returned no row');
      return { outcome: 'created', hold: row } as const;
    });
  }

  async listHolds(params: PagedParams<ListHoldsFilter>): Promise<{
    rows: HoldRow[];
    totalCount: number;
  }> {
    const filters: SQL[] = [];

    if (params.filter.memberId) filters.push(eq(holds.memberId, params.filter.memberId));
    if (params.filter.bookId) filters.push(eq(holds.bookId, params.filter.bookId));
    if (params.filter.status) filters.push(eq(holds.status, params.filter.status));

    const where = filters.length > 0 ? and(...filters) : undefined;
    const totalResult = await this.db.select({ value: count() }).from(holds).where(where);
    const keyset = keysetPredicate(holds.createdAt, holds.id, params.boundary);

    const rows = await this.db
      .select()
      .from(holds)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(holds.createdAt, holds.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalResult[0]?.value ?? 0) };
  }

  async countPendingHoldsAhead(bookId: string, placedAt: Date, holdId: string): Promise<number> {
    const result = await this.db
      .select({ value: count() })
      .from(holds)
      .where(
        and(
          eq(holds.bookId, bookId),
          eq(holds.status, 'pending'),
          // Tuple comparison keeps positions stable for holds placed in the
          // same millisecond.
          or(lt(holds.placedAt, placedAt), and(eq(holds.placedAt, placedAt), lt(holds.id, holdId))),
        ),
      );
    return Number(result[0]?.value ?? 0);
  }

  async updateHold(id: string, values: Partial<NewHoldRow>): Promise<HoldRow | null> {
    return firstOrNull(this.db.update(holds).set(values).where(eq(holds.id, id)).returning());
  }

  /**
   * Immediately fulfils a hold when a copy is already on the shelf, reserving
   * the copy atomically. Returns null when another borrower claimed the last
   * available copy in the meantime, in which case the hold stays pending.
   */
  async assignHoldToAvailableCopy(
    holdId: string,
    bookId: string,
    now: Date,
    expiresAt: Date,
  ): Promise<HoldRow | null> {
    return this.db.transaction(async (tx) => {
      const copy = await firstOrNull(
        tx
          .select()
          .from(copies)
          .where(and(eq(copies.bookId, bookId), eq(copies.status, 'available')))
          .orderBy(asc(copies.createdAt))
          .for('update', { skipLocked: true })
          .limit(1),
      );
      if (!copy) return null;

      const reserved = await firstOrNull(
        tx
          .update(copies)
          .set({ status: 'reserved' })
          .where(and(eq(copies.id, copy.id), eq(copies.status, 'available')))
          .returning(),
      );
      if (!reserved) return null;

      const hold = await firstOrNull(
        tx
          .update(holds)
          .set({
            status: 'ready',
            notifiedAt: now,
            expiresAt,
            reservedCopyId: reserved.id,
          })
          .where(and(eq(holds.id, holdId), eq(holds.status, 'pending')))
          .returning(),
      );

      if (!hold) return null;
      return hold;
    });
  }

  async cancelHold(id: string, now: Date, nextHoldExpiresAt: Date): Promise<HoldRow | null> {
    return this.db.transaction(async (tx) => {
      const hold = await firstOrNull(
        tx
          .update(holds)
          .set({ status: 'cancelled', cancelledAt: now, reservedCopyId: null })
          .where(and(eq(holds.id, id), inArray(holds.status, ['pending', 'ready'])))
          .returning(),
      );
      if (!hold) return null;

      // A cancelled ready hold frees its reserved copy; offer it to the next
      // pending hold instead of leaving it idle until another return happens.
      const reservedCopyId = hold.reservedCopyId;
      if (reservedCopyId) {
        const released = await firstOrNull(
          tx
            .update(copies)
            .set({ status: 'available' })
            .where(and(eq(copies.id, reservedCopyId), eq(copies.status, 'reserved')))
            .returning(),
        );

        if (released) {
          const nextHold = await this.reserveCopyForOldestPendingHold(
            tx,
            released.bookId,
            released.id,
            now,
            nextHoldExpiresAt,
          );
          if (nextHold) {
            await tx.update(copies).set({ status: 'reserved' }).where(eq(copies.id, released.id));
          }
        }
      }

      return hold;
    });
  }

  async findExpiredReadyHoldIds(now: Date, limit: number): Promise<string[]> {
    const rows = await this.db
      .select({ id: holds.id })
      .from(holds)
      .where(and(eq(holds.status, 'ready'), lte(holds.expiresAt, now)))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  /** Expires one ready hold and assigns its copy to the next pending hold. */
  async expireReadyHold(
    holdId: string,
    now: Date,
    nextHoldExpiresAt: Date,
  ): Promise<ExpiredHoldResult | null> {
    return this.db.transaction(async (tx) => {
      const expired = await firstOrNull(
        tx
          .update(holds)
          .set({ status: 'expired', reservedCopyId: null })
          .where(and(eq(holds.id, holdId), eq(holds.status, 'ready')))
          .returning(),
      );
      if (!expired) return null;

      const copyId = expired.reservedCopyId;
      const readyHold = copyId
        ? await this.reserveCopyForOldestPendingHold(
            tx,
            expired.bookId,
            copyId,
            now,
            nextHoldExpiresAt,
          )
        : null;

      if (!readyHold && copyId) {
        await tx
          .update(copies)
          .set({ status: 'available' })
          .where(and(eq(copies.id, copyId), eq(copies.status, 'reserved')));
      }

      return { expired, readyHold };
    });
  }

  // ---------------------------------------------------------------------------
  // Fines
  // ---------------------------------------------------------------------------

  async findFineById(id: string): Promise<FineRow | null> {
    return firstOrNull(this.db.select().from(fines).where(eq(fines.id, id)).limit(1));
  }

  async listFines(params: PagedParams<ListFinesFilter>): Promise<{
    rows: FineRow[];
    totalCount: number;
  }> {
    const filters: SQL[] = [];

    if (params.filter.memberId) filters.push(eq(fines.memberId, params.filter.memberId));
    if (params.filter.status) filters.push(eq(fines.status, params.filter.status));
    if (params.filter.loanId) filters.push(eq(fines.loanId, params.filter.loanId));

    const where = filters.length > 0 ? and(...filters) : undefined;
    const totalResult = await this.db.select({ value: count() }).from(fines).where(where);
    const keyset = keysetPredicate(fines.createdAt, fines.id, params.boundary);

    const rows = await this.db
      .select()
      .from(fines)
      .where(keyset ? and(where, keyset) : where)
      .orderBy(...keysetOrder(fines.createdAt, fines.id))
      .limit(params.first + 1);

    return { rows, totalCount: Number(totalResult[0]?.value ?? 0) };
  }

  async createFine(values: NewFineRow): Promise<FineRow> {
    const [row] = await this.db.insert(fines).values(values).returning();
    if (!row) throw new Error('Fine insert returned no row');
    return row;
  }

  /**
   * Transitions a fine only while it is still unpaid, so two concurrent
   * pay/waive requests cannot both succeed.
   */
  async updateFine(id: string, values: Partial<NewFineRow>): Promise<FineRow | null> {
    return firstOrNull(
      this.db
        .update(fines)
        .set(values)
        .where(and(eq(fines.id, id), eq(fines.status, 'unpaid')))
        .returning(),
    );
  }

  async unpaidFineTotalCents(memberId: string): Promise<number> {
    const result = await this.db
      .select({ value: sum(fines.amountCents) })
      .from(fines)
      .where(and(eq(fines.memberId, memberId), eq(fines.status, 'unpaid')));
    return Number(result[0]?.value ?? 0);
  }

  // ---------------------------------------------------------------------------
  // Scheduled scans
  // ---------------------------------------------------------------------------

  /**
   * Atomically claims due-soon loans and marks them as reminded.
   *
   * The subquery picks the batch; the outer `isNull` predicate is re-checked
   * after row locks are acquired, so two replicas running the scan at the same
   * time cannot both claim the same loan.
   */
  async claimLoansDueSoon(now: Date, until: Date, sentAt: Date): Promise<LoanRow[]> {
    const candidates = this.db
      .select({ id: loans.id })
      .from(loans)
      .where(
        and(
          eq(loans.status, 'active'),
          gte(loans.dueAt, now),
          lte(loans.dueAt, until),
          isNull(loans.dueReminderSentAt),
        ),
      )
      .orderBy(asc(loans.dueAt))
      .limit(500);

    return this.db
      .update(loans)
      .set({ dueReminderSentAt: sentAt })
      .where(and(inArray(loans.id, candidates), isNull(loans.dueReminderSentAt)))
      .returning();
  }

  /** Undoes a claim when the reminder event could not be published. */
  async releaseDueReminder(loanId: string): Promise<void> {
    await this.db.update(loans).set({ dueReminderSentAt: null }).where(eq(loans.id, loanId));
  }

  /** Atomically transitions overdue loans; only the claiming scan gets rows. */
  async claimOverdueLoans(now: Date): Promise<LoanRow[]> {
    return this.db
      .update(loans)
      .set({ status: 'overdue' })
      .where(and(eq(loans.status, 'active'), lt(loans.dueAt, now)))
      .returning();
  }

  /** Exposed for diagnostics and health checks. */
  async ping(): Promise<void> {
    await this.db.execute(sql`select 1`);
  }
}

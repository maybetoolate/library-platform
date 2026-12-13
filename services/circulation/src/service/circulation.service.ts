/**
 * Circulation use-cases.
 *
 * The service holds the business policy: who may borrow, when a renewal is
 * allowed, how fines are calculated and how holds are queued. Persistence and
 * I/O live behind the repository and directory clients, which keeps the rules
 * readable and independently testable.
 */
import {
  AppError,
  buildConnection,
  Errors,
  keysetBoundary,
  normalizeFirst,
  parseInput,
  type Logger,
} from '@lib/core';
import { z } from 'zod';
import {
  calculateDueDate,
  calculateFineCents,
  calculateLateDays,
  daysUntil,
  evaluateRenewal,
  isOverdue,
} from '../domain/rules.js';
import { mapDatabaseError } from '../lib/db-errors.js';
import type {
  CopyCondition,
  CopyRow,
  CopyStatus,
  FineRow,
  HoldRow,
  LoanRow,
  NewCopyRow,
  NewLoanRow,
} from '../db/schema.js';
import type {
  BookStats,
  CirculationRepository,
  CreateLoanOutcome,
  ListCopiesFilter,
  ListFinesFilter,
  ListHoldsFilter,
  ListLoansFilter,
  MemberStats,
} from '../repository/circulation.repository.js';
import type { BookDirectory } from '../clients/book-directory.js';
import type { MemberDirectory } from '../clients/member-directory.js';
import type { CirculationEventPublisher } from '../events/publisher.js';

const HOUR_MS = 60 * 60 * 1_000;
const DAY_MS = 24 * HOUR_MS;

export interface CirculationPolicy {
  loanPeriodDays: number;
  maxRenewals: number;
  dailyFineCents: number;
  fineBlockThresholdCents: number;
  holdReadyTtlHours: number;
  dueSoonDays: number;
}

/** GraphQL enums are upper-case; database enums are lower-case. */
export const COPY_STATUS_FROM_GRAPHQL: Record<string, CopyStatus> = {
  AVAILABLE: 'available',
  ON_LOAN: 'on_loan',
  RESERVED: 'reserved',
  LOST: 'lost',
  DAMAGED: 'damaged',
};

export const COPY_CONDITION_FROM_GRAPHQL: Record<string, CopyCondition> = {
  NEW: 'new',
  GOOD: 'good',
  FAIR: 'fair',
  POOR: 'poor',
};

const addCopySchema = z.object({
  bookId: z.string().uuid(),
  barcode: z.string().trim().min(3).max(64),
  condition: z.enum(['NEW', 'GOOD', 'FAIR', 'POOR']).default('GOOD'),
  notes: z.string().trim().max(2_000).nullish(),
});

const updateCopySchema = z.object({
  barcode: z.string().trim().min(3).max(64).optional(),
  condition: z.enum(['NEW', 'GOOD', 'FAIR', 'POOR']).optional(),
  notes: z.string().trim().max(2_000).nullish(),
  status: z.enum(['AVAILABLE', 'ON_LOAN', 'RESERVED', 'LOST', 'DAMAGED']).optional(),
});

const borrowSchema = z.object({
  barcode: z.string().trim().min(1).max(64),
  memberId: z.string().uuid(),
});

const returnSchema = z
  .object({
    loanId: z.string().uuid().nullish(),
    barcode: z.string().trim().min(1).max(64).nullish(),
  })
  .refine((value) => Boolean(value.loanId) !== Boolean(value.barcode), {
    message: 'Provide either a loan id or a copy barcode',
  });

export type AddCopyInput = z.infer<typeof addCopySchema>;
export type UpdateCopyInput = z.infer<typeof updateCopySchema>;
export type BorrowInput = z.infer<typeof borrowSchema>;
export type ReturnInput = z.infer<typeof returnSchema>;

export interface PagedArgs {
  first?: number | null;
  after?: string | null;
}

export interface CirculationServiceDeps {
  repository: CirculationRepository;
  members: MemberDirectory;
  books: BookDirectory;
  events: CirculationEventPublisher;
  policy: CirculationPolicy;
  logger: Logger;
}

export class CirculationService {
  private readonly repository: CirculationRepository;
  private readonly members: MemberDirectory;
  private readonly books: BookDirectory;
  private readonly events: CirculationEventPublisher;
  private readonly policy: CirculationPolicy;
  private readonly logger: Logger;

  constructor(deps: CirculationServiceDeps) {
    this.repository = deps.repository;
    this.members = deps.members;
    this.books = deps.books;
    this.events = deps.events;
    this.policy = deps.policy;
    this.logger = deps.logger;
  }

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async findCopy(id: string): Promise<CopyRow | null> {
    return this.repository.findCopyById(id);
  }

  async findCopyByBarcode(barcode: string): Promise<CopyRow | null> {
    return this.repository.findCopyByBarcode(barcode);
  }

  async listCopies(args: PagedArgs & { filter?: ListCopiesFilter | null }) {
    const first = normalizeFirst(args.first);
    const boundary = keysetBoundary(args.after);
    const filter: ListCopiesFilter = {
      bookId: args.filter?.bookId ?? null,
      status: args.filter?.status ?? null,
      search: args.filter?.search?.trim() ?? null,
    };

    const { rows, totalCount } = await this.repository.listCopies({ first, boundary, filter });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async findLoan(id: string): Promise<LoanRow | null> {
    return this.repository.findLoanById(id);
  }

  async listLoans(args: PagedArgs & { filter?: ListLoansFilter | null }) {
    const first = normalizeFirst(args.first);
    const boundary = keysetBoundary(args.after);
    const filter: ListLoansFilter = {
      memberId: args.filter?.memberId ?? null,
      bookId: args.filter?.bookId ?? null,
      copyId: args.filter?.copyId ?? null,
      status: args.filter?.status ?? null,
    };

    const { rows, totalCount } = await this.repository.listLoans({ first, boundary, filter });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async findHold(id: string): Promise<HoldRow | null> {
    return this.repository.findHoldById(id);
  }

  async listHolds(args: PagedArgs & { filter?: ListHoldsFilter | null }) {
    const first = normalizeFirst(args.first);
    const boundary = keysetBoundary(args.after);
    const filter: ListHoldsFilter = {
      memberId: args.filter?.memberId ?? null,
      bookId: args.filter?.bookId ?? null,
      status: args.filter?.status ?? null,
    };

    const { rows, totalCount } = await this.repository.listHolds({ first, boundary, filter });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async findFine(id: string): Promise<FineRow | null> {
    return this.repository.findFineById(id);
  }

  async listFines(args: PagedArgs & { filter?: ListFinesFilter | null }) {
    const first = normalizeFirst(args.first);
    const boundary = keysetBoundary(args.after);
    const filter: ListFinesFilter = {
      memberId: args.filter?.memberId ?? null,
      status: args.filter?.status ?? null,
      loanId: args.filter?.loanId ?? null,
    };

    const { rows, totalCount } = await this.repository.listFines({ first, boundary, filter });
    return buildConnection({ rows, requested: first, totalCount });
  }

  async bookStats(bookId: string): Promise<BookStats> {
    const map = await this.repository.statsForBooks([bookId]);
    return (
      map.get(bookId) ?? { totalCopies: 0, availableCopies: 0, onLoanCopies: 0, activeHolds: 0 }
    );
  }

  async memberStats(memberId: string): Promise<MemberStats> {
    const map = await this.repository.statsForMembers([memberId]);
    return map.get(memberId) ?? { activeLoans: 0, activeHolds: 0, unpaidFineCents: 0 };
  }

  /** True when the member may take another loan right now. */
  async canBorrow(memberId: string): Promise<boolean> {
    const member = await this.repository.findMemberSnapshot(memberId);
    if (!member || member.status !== 'active') return false;

    const stats = await this.memberStats(memberId);
    if (stats.activeLoans >= member.maxActiveLoans) return false;
    if (
      this.policy.fineBlockThresholdCents > 0 &&
      stats.unpaidFineCents >= this.policy.fineBlockThresholdCents
    ) {
      return false;
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // Copies (staff)
  // ---------------------------------------------------------------------------

  async addCopy(input: AddCopyInput): Promise<CopyRow> {
    const data = parseInput(addCopySchema, input);
    // Verifying the book in the catalog prevents orphaned copies in our
    // database; the catalog remains the owner of book records.
    await this.books.getTitle(data.bookId);

    const values: NewCopyRow = {
      bookId: data.bookId,
      barcode: data.barcode,
      condition: COPY_CONDITION_FROM_GRAPHQL[data.condition] ?? 'good',
      notes: data.notes ?? null,
    };

    try {
      return await this.repository.createCopy(values);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async updateCopy(id: string, input: UpdateCopyInput): Promise<CopyRow> {
    const data = parseInput(updateCopySchema, input);
    const values: Partial<NewCopyRow> = {};

    if (data.barcode !== undefined) values.barcode = data.barcode;
    if (data.condition !== undefined) {
      values.condition = COPY_CONDITION_FROM_GRAPHQL[data.condition] ?? 'good';
    }
    if (data.notes !== undefined) values.notes = data.notes ?? null;

    if (data.status !== undefined) {
      const nextStatus = COPY_STATUS_FROM_GRAPHQL[data.status] ?? 'available';
      const existing = await this.repository.findCopyById(id);
      if (!existing) throw Errors.notFound('Copy', id);

      // `on_loan`, `available` and `reserved` are owned by the circulation
      // workflows: staff may only mark damage/loss/restoration by hand.
      if (existing.status === 'on_loan' && nextStatus !== 'on_loan') {
        throw Errors.conflict('Return the open loan before changing this copy status');
      }
      if (nextStatus === 'on_loan' && existing.status !== 'on_loan') {
        throw Errors.conflict('Use the borrow workflow to check this copy out');
      }
      if (nextStatus === 'available' && existing.status === 'reserved') {
        throw Errors.conflict('This copy is reserved for a hold; cancel the hold instead');
      }
      values.status = nextStatus;
    }

    let copy: CopyRow | null;
    try {
      copy = await this.repository.updateCopy(id, values);
    } catch (error) {
      throw mapDatabaseError(error);
    }
    if (!copy) throw Errors.notFound('Copy', id);
    return copy;
  }

  async deleteCopy(id: string): Promise<boolean> {
    // An open loan references the copy but is not a foreign-key violation yet;
    // deleting it would silently orphan the loan.
    const openLoan = await this.repository.findOpenLoanForCopy(id);
    if (openLoan) throw Errors.conflict('Copies that are currently on loan cannot be deleted');

    try {
      const deleted = await this.repository.deleteCopy(id);
      if (!deleted) throw Errors.notFound('Copy', id);
      return true;
    } catch (error) {
      if (error instanceof AppError) throw error;
      const pgError = error as { code?: string };
      if (pgError.code === '23503') {
        throw Errors.conflict('Copies with loan history cannot be deleted');
      }
      throw mapDatabaseError(error);
    }
  }

  // ---------------------------------------------------------------------------
  // Borrowing lifecycle
  // ---------------------------------------------------------------------------

  /**
   * Checks a copy out to a member.
   *
   * Validation order is deliberate: cheap denial checks first, then the
   * atomic claim. Every rule is enforced server-side regardless of what the
   * client displays.
   */
  async borrow(input: BorrowInput): Promise<LoanRow> {
    const data = parseInput(borrowSchema, input);

    const copy = await this.repository.findCopyByBarcode(data.barcode);
    if (!copy) throw Errors.notFound('Copy with barcode', data.barcode);

    const member = await this.members.requireActiveMember(data.memberId);

    if (copy.status === 'lost' || copy.status === 'damaged') {
      throw Errors.conflict(`This copy is marked as ${copy.status}`);
    }
    if (copy.status === 'on_loan') {
      throw Errors.conflict('This copy is already on loan');
    }

    const existingLoan = await this.repository.findOpenLoanForMemberBook(
      data.memberId,
      copy.bookId,
    );
    if (existingLoan) {
      throw Errors.conflict('This member already has an open loan for this book');
    }

    const openLoans = await this.repository.countOpenLoans(data.memberId);
    if (openLoans >= member.maxActiveLoans) {
      throw Errors.badInput(
        `Loan limit reached (${member.maxActiveLoans} active loans for tier ${member.tier})`,
      );
    }

    if (this.policy.fineBlockThresholdCents > 0) {
      const unpaid = await this.repository.unpaidFineTotalCents(data.memberId);
      if (unpaid >= this.policy.fineBlockThresholdCents) {
        throw Errors.forbidden(
          `Outstanding fines of ${unpaid} cents block borrowing (threshold ${this.policy.fineBlockThresholdCents} cents)`,
        );
      }
    }

    // A copy is only claimable in the state it is currently in. Reserved copies
    // may only be taken by the member whose ready hold reserved them.
    const readyHold = await this.repository.findReadyHoldForMemberBook(data.memberId, copy.bookId);

    let expectedCopyStatus: 'available' | 'reserved';
    if (copy.status === 'available') {
      expectedCopyStatus = 'available';
    } else if (copy.status === 'reserved') {
      if (readyHold?.reservedCopyId !== copy.id) {
        throw Errors.conflict('This copy is reserved for another member');
      }
      expectedCopyStatus = 'reserved';
    } else {
      throw Errors.conflict(`This copy cannot be borrowed (status ${copy.status})`);
    }

    const now = new Date();
    const values: NewLoanRow = {
      copyId: copy.id,
      bookId: copy.bookId,
      memberId: data.memberId,
      borrowedAt: now,
      dueAt: calculateDueDate(now, this.policy.loanPeriodDays),
      status: 'active',
    };

    let result: CreateLoanOutcome;
    try {
      result = await this.repository.createLoan({
        values,
        expectedCopyStatus,
        // The limit is re-checked inside the transaction; the pre-check above
        // only produces a friendlier error on the common path.
        maxActiveLoans: member.maxActiveLoans,
        fulfillHoldId: readyHold?.id ?? null,
        // Fulfilling a hold from a different copy must release the reserved one.
        releaseCopyId:
          readyHold?.reservedCopyId && readyHold.reservedCopyId !== copy.id
            ? readyHold.reservedCopyId
            : null,
        holdExpiresAt: new Date(now.getTime() + this.policy.holdReadyTtlHours * HOUR_MS),
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }

    if (result.outcome === 'limit_reached') {
      throw Errors.badInput(
        `Loan limit reached (${member.maxActiveLoans} active loans for tier ${member.tier})`,
      );
    }
    if (result.outcome === 'copy_unavailable') {
      throw Errors.conflict('This copy was just borrowed by someone else');
    }

    const bookTitle = await this.books.getTitleSafe(copy.bookId);
    await this.events.loanCreated(result.loan, result.copy, member, bookTitle);
    return result.loan;
  }

  async renewLoan(loanId: string): Promise<LoanRow> {
    const loan = await this.repository.findLoanById(loanId);
    if (!loan) throw Errors.notFound('Loan', loanId);
    if (loan.status === 'returned') throw Errors.conflict('This loan has already been returned');

    const now = new Date();
    const effectiveStatus = isOverdue(loan.dueAt, now) ? 'overdue' : loan.status;
    const hasOutstandingHolds = await this.repository.hasOutstandingHolds(loan.bookId);

    const decision = evaluateRenewal({
      status: effectiveStatus,
      dueAt: loan.dueAt,
      renewedCount: loan.renewedCount,
      maxRenewals: this.policy.maxRenewals,
      hasOutstandingHolds,
      loanPeriodDays: this.policy.loanPeriodDays,
    });

    if (!decision.allowed) {
      switch (decision.reason) {
        case 'overdue':
          throw Errors.conflict('Overdue loans must be returned before renewal');
        case 'max_renewals_reached':
          throw Errors.conflict(`Renewal limit of ${this.policy.maxRenewals} reached`);
        case 'outstanding_holds':
          throw Errors.conflict('Another member is waiting for this title');
        default:
          throw Errors.conflict('This loan cannot be renewed');
      }
    }

    const updated = await this.repository.renewLoan(loan.id, loan.renewedCount, {
      dueAt: decision.newDueAt,
      renewedCount: loan.renewedCount + 1,
      status: 'active',
    });
    if (!updated) throw Errors.conflict('This loan can no longer be renewed');

    const bookTitle = await this.books.getTitleSafe(updated.bookId);
    await this.events.loanRenewed(updated, bookTitle);
    return updated;
  }

  /**
   * Checks a loan in and returns the assessed fine, if any. The next pending
   * hold is made ready atomically inside the repository transaction.
   */
  async returnLoan(input: ReturnInput): Promise<{ loan: LoanRow; fine: FineRow | null }> {
    const data = parseInput(returnSchema, input);

    let loan: LoanRow | null;
    if (data.loanId) {
      loan = await this.repository.findLoanById(data.loanId);
    } else {
      const copy = await this.repository.findCopyByBarcode(data.barcode ?? '');
      loan = copy ? await this.repository.findOpenLoanForCopy(copy.id) : null;
    }
    if (!loan) throw Errors.notFound('Open loan');
    if (loan.status === 'returned') throw Errors.conflict('This loan has already been returned');

    const now = new Date();
    const lateDays = calculateLateDays(loan.dueAt, now);
    const fineCents = calculateFineCents(lateDays, this.policy.dailyFineCents);
    const holdExpiresAt = new Date(now.getTime() + this.policy.holdReadyTtlHours * HOUR_MS);

    const result = await this.repository.returnLoan({
      loanId: loan.id,
      returnedAt: now,
      fineCents,
      fineReason: 'late_return',
      holdExpiresAt,
    });
    if (!result) throw Errors.conflict('This loan can no longer be returned');

    const member = await this.members.get(loan.memberId);
    const bookTitle = await this.books.getTitleSafe(loan.bookId);

    if (member) {
      await this.events.loanReturned(result.loan, member, bookTitle, lateDays, fineCents);
      if (result.fine) await this.events.fineCreated(result.fine, member);
    }

    if (result.readyHold) {
      await this.notifyHoldReady(result.readyHold, bookTitle);
    }

    return { loan: result.loan, fine: result.fine };
  }

  // ---------------------------------------------------------------------------
  // Holds
  // ---------------------------------------------------------------------------

  async placeHold(memberId: string, bookId: string): Promise<HoldRow> {
    const parsed = parseInput(
      z.object({ memberId: z.string().uuid(), bookId: z.string().uuid() }),
      { memberId, bookId },
    );

    const member = await this.members.requireActiveMember(parsed.memberId);

    const existing = await this.repository.findOpenHoldForMemberBook(
      parsed.memberId,
      parsed.bookId,
    );
    if (existing) throw Errors.conflict('This member already has an active hold for this book');

    const openHolds = await this.repository.countOpenHolds(parsed.memberId);
    if (openHolds >= member.maxHolds) {
      throw Errors.badInput(
        `Hold limit reached (${member.maxHolds} active holds for tier ${member.tier})`,
      );
    }

    // Validates that the book exists in the catalog.
    await this.books.getTitle(parsed.bookId);

    let hold: HoldRow;
    try {
      const created = await this.repository.createHold(
        {
          bookId: parsed.bookId,
          memberId: parsed.memberId,
          placedAt: new Date(),
          status: 'pending',
        },
        member.maxHolds,
      );
      if (created.outcome === 'limit_reached') {
        throw Errors.badInput(
          `Hold limit reached (${member.maxHolds} active holds for tier ${member.tier})`,
        );
      }
      hold = created.hold;
    } catch (error) {
      throw mapDatabaseError(error);
    }

    // If a copy is on the shelf, reserve it immediately instead of waiting for
    // a return that may never happen.
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.policy.holdReadyTtlHours * HOUR_MS);
    const ready = await this.repository.assignHoldToAvailableCopy(
      hold.id,
      hold.bookId,
      now,
      expiresAt,
    );

    if (ready) {
      const bookTitle = await this.books.getTitleSafe(ready.bookId);
      await this.events.holdReady(ready, member, bookTitle);
      return ready;
    }

    return hold;
  }

  async cancelHold(holdId: string): Promise<boolean> {
    const hold = await this.repository.findHoldById(holdId);
    if (!hold) throw Errors.notFound('Hold', holdId);
    if (hold.status !== 'pending' && hold.status !== 'ready') {
      throw Errors.conflict(`This hold is already ${hold.status}`);
    }

    const now = new Date();
    const nextHoldExpiresAt = new Date(now.getTime() + this.policy.holdReadyTtlHours * HOUR_MS);
    const cancelled = await this.repository.cancelHold(holdId, now, nextHoldExpiresAt);
    return Boolean(cancelled);
  }

  async holdPosition(hold: HoldRow): Promise<number> {
    if (hold.status !== 'pending') return 0;
    const ahead = await this.repository.countPendingHoldsAhead(hold.bookId, hold.placedAt, hold.id);
    return ahead + 1;
  }

  // ---------------------------------------------------------------------------
  // Fines (staff)
  // ---------------------------------------------------------------------------

  async payFine(fineId: string): Promise<FineRow> {
    const fine = await this.repository.findFineById(fineId);
    if (!fine) throw Errors.notFound('Fine', fineId);
    if (fine.status !== 'unpaid') throw Errors.conflict(`This fine is already ${fine.status}`);

    const updated = await this.repository.updateFine(fineId, {
      status: 'paid',
      paidAt: new Date(),
    });
    if (!updated) throw Errors.conflict('This fine can no longer be paid');
    return updated;
  }

  async waiveFine(fineId: string, notes?: string | null): Promise<FineRow> {
    const fine = await this.repository.findFineById(fineId);
    if (!fine) throw Errors.notFound('Fine', fineId);
    if (fine.status !== 'unpaid') throw Errors.conflict(`This fine is already ${fine.status}`);

    const updated = await this.repository.updateFine(fineId, {
      status: 'waived',
      waivedAt: new Date(),
      notes: notes?.trim() || fine.notes,
    });
    if (!updated) throw Errors.conflict('This fine can no longer be waived');
    return updated;
  }

  // ---------------------------------------------------------------------------
  // Scheduled work
  // ---------------------------------------------------------------------------

  /**
   * Emits due-soon reminders once per loan.
   *
   * The batch is claimed with a single conditional update before any event is
   * published, so concurrent replicas (and overlapping runs) cannot send the
   * same reminder twice. The claim is released again if publishing fails.
   */
  async runDueSoonScan(now = new Date()): Promise<number> {
    const until = new Date(now.getTime() + this.policy.dueSoonDays * DAY_MS);
    const dueSoon = await this.repository.claimLoansDueSoon(now, until, now);
    if (dueSoon.length === 0) return 0;

    const members = await this.members.getMany(dueSoon.map((loan) => loan.memberId));
    const titles = await this.books.getTitlesSafe(dueSoon.map((loan) => loan.bookId));

    let notified = 0;
    for (const loan of dueSoon) {
      const member = members.get(loan.memberId);
      if (!member) continue;
      try {
        await this.events.loanDueSoon(
          loan,
          member,
          titles.get(loan.bookId) ?? 'Unknown title',
          daysUntil(loan.dueAt, now),
        );
        notified += 1;
      } catch (error) {
        // Allow the next run to retry this reminder.
        await this.repository.releaseDueReminder(loan.id);
        this.logger.warn({ err: error, loanId: loan.id }, 'due-soon reminder failed');
      }
    }
    return notified;
  }

  /** Transitions active loans past their due date and emits one event each. */
  async runOverdueScan(now = new Date()): Promise<number> {
    const overdue = await this.repository.claimOverdueLoans(now);
    if (overdue.length === 0) return 0;

    const members = await this.members.getMany(overdue.map((loan) => loan.memberId));
    const titles = await this.books.getTitlesSafe(overdue.map((loan) => loan.bookId));

    let notified = 0;
    for (const loan of overdue) {
      const member = members.get(loan.memberId);
      if (!member) continue;
      const daysOverdue = Math.ceil((now.getTime() - loan.dueAt.getTime()) / DAY_MS);
      try {
        await this.events.loanOverdue(
          loan,
          member,
          titles.get(loan.bookId) ?? 'Unknown title',
          daysOverdue,
        );
        notified += 1;
      } catch (error) {
        // The status change is the important part; a failed event is logged and
        // the loan is not re-notified on the next scan.
        this.logger.warn({ err: error, loanId: loan.id }, 'overdue notification failed');
      }
    }
    return notified;
  }

  /** Expires ready holds whose pickup window elapsed, reallocating copies. */
  async runHoldExpiryScan(now = new Date()): Promise<number> {
    const ids = await this.repository.findExpiredReadyHoldIds(now, 100);
    let expired = 0;

    for (const id of ids) {
      const nextExpiresAt = new Date(now.getTime() + this.policy.holdReadyTtlHours * HOUR_MS);
      const result = await this.repository.expireReadyHold(id, now, nextExpiresAt);
      if (!result) continue;

      expired += 1;
      const member = await this.members.get(result.expired.memberId);
      const bookTitle = await this.books.getTitleSafe(result.expired.bookId);
      if (member) await this.events.holdExpired(result.expired, member, bookTitle);
      if (result.readyHold) await this.notifyHoldReady(result.readyHold, bookTitle);
    }

    return expired;
  }

  private async notifyHoldReady(hold: HoldRow, bookTitle: string): Promise<void> {
    const member = await this.members.get(hold.memberId);
    if (!member) {
      this.logger.warn(
        { holdId: hold.id, memberId: hold.memberId },
        'hold ready without member snapshot',
      );
      return;
    }
    await this.events.holdReady(hold, member, bookTitle);
  }
}

/**
 * Circulation resolvers.
 *
 * Resolvers stay thin: authorisation checks and enum translation happen here,
 * business rules live in `CirculationService`. Federation entity references are
 * resolved through per-request loaders to avoid N+1 queries.
 */
import { Errors, isStaff, requireAuth, requireRole, requireVerified } from '@lib/core';
import type { AuthUser } from '@lib/core';
import type { CirculationContext } from '../../context.js';
import type { CopyRow, FineRow, HoldRow, LoanRow } from '../../db/schema.js';
import type {
  ListFinesFilter,
  ListHoldsFilter,
  ListLoansFilter,
} from '../../repository/circulation.repository.js';
import {
  COPY_STATUS_FROM_GRAPHQL,
  type AddCopyInput,
  type BorrowInput,
  type UpdateCopyInput,
} from '../../service/circulation.service.js';

interface PagedArgs {
  first?: number | null;
  after?: string | null;
}

interface GraphQLCopyFilter {
  bookId?: string | null;
  status?: string | null;
  search?: string | null;
}

interface GraphQLLoanFilter {
  memberId?: string | null;
  bookId?: string | null;
  copyId?: string | null;
  status?: string | null;
}

interface GraphQLHoldFilter {
  memberId?: string | null;
  bookId?: string | null;
  status?: string | null;
}

interface GraphQLFineFilter {
  memberId?: string | null;
  loanId?: string | null;
  status?: string | null;
}

const LOAN_STATUS_FROM_GRAPHQL: Record<string, ListLoansFilter['status']> = {
  ACTIVE: 'active',
  RETURNED: 'returned',
  OVERDUE: 'overdue',
};

const HOLD_STATUS_FROM_GRAPHQL: Record<string, ListHoldsFilter['status']> = {
  PENDING: 'pending',
  READY: 'ready',
  FULFILLED: 'fulfilled',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
};

const FINE_STATUS_FROM_GRAPHQL: Record<string, ListFinesFilter['status']> = {
  UNPAID: 'unpaid',
  PAID: 'paid',
  WAIVED: 'waived',
};

function toLoanFilter(filter?: GraphQLLoanFilter | null): ListLoansFilter {
  return {
    memberId: filter?.memberId ?? null,
    bookId: filter?.bookId ?? null,
    copyId: filter?.copyId ?? null,
    status: filter?.status ? (LOAN_STATUS_FROM_GRAPHQL[filter.status] ?? null) : null,
  };
}

function toHoldFilter(
  filter?: GraphQLHoldFilter | null,
  statusOverride?: string | null,
): ListHoldsFilter {
  const status = statusOverride ?? filter?.status ?? null;
  return {
    memberId: filter?.memberId ?? null,
    bookId: filter?.bookId ?? null,
    status: status ? (HOLD_STATUS_FROM_GRAPHQL[status] ?? null) : null,
  };
}

function toFineFilter(
  filter?: GraphQLFineFilter | null,
  statusOverride?: string | null,
): ListFinesFilter {
  const status = statusOverride ?? filter?.status ?? null;
  return {
    memberId: filter?.memberId ?? null,
    loanId: filter?.loanId ?? null,
    status: status ? (FINE_STATUS_FROM_GRAPHQL[status] ?? null) : null,
  };
}

/**
 * Resolves the member a checkout applies to. Members can only borrow for
 * themselves; staff and internal services must name the member explicitly.
 */
function resolveBorrower(
  context: CirculationContext,
  requested: string | null | undefined,
): string {
  const user = requireAuth(context);

  if (user.role === 'MEMBER') {
    if (requested && requested !== user.accountId) {
      throw Errors.forbidden('Members can only borrow for themselves');
    }
    return user.accountId;
  }

  if (!requested) {
    throw Errors.badInput('`memberId` is required when staff check out a copy');
  }
  return requested;
}

function assertSelfOrStaff(context: CirculationContext, memberId: string): AuthUser {
  const user = requireAuth(context);
  if (user.accountId !== memberId && !isStaff(user) && user.role !== 'SERVICE') {
    throw Errors.forbidden();
  }
  return user;
}

export const circulationResolvers = {
  Query: {
    copy: (_parent: unknown, args: { id: string }, context: CirculationContext) => {
      requireAuth(context);
      return context.loaders.copyById.load(args.id);
    },

    copyByBarcode: (_parent: unknown, args: { barcode: string }, context: CirculationContext) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN', 'SERVICE');
      return context.services.circulation.findCopyByBarcode(args.barcode.trim());
    },

    copies: (
      _parent: unknown,
      args: PagedArgs & { filter?: GraphQLCopyFilter | null },
      context: CirculationContext,
    ) => {
      // Copy listings are an inventory view; they expose barcodes and notes.
      requireRole(context, 'LIBRARIAN', 'ADMIN', 'SERVICE');
      return context.services.circulation.listCopies({
        first: args.first,
        after: args.after,
        filter: {
          bookId: args.filter?.bookId ?? null,
          status: args.filter?.status
            ? (COPY_STATUS_FROM_GRAPHQL[args.filter.status] ?? null)
            : null,
          search: args.filter?.search ?? null,
        },
      });
    },

    loan: async (_parent: unknown, args: { id: string }, context: CirculationContext) => {
      const loan = await context.loaders.loanById.load(args.id);
      if (!loan) return null;
      assertSelfOrStaff(context, loan.memberId);
      return loan;
    },

    loans: (
      _parent: unknown,
      args: PagedArgs & { filter?: GraphQLLoanFilter | null },
      context: CirculationContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN', 'SERVICE');
      return context.services.circulation.listLoans({
        first: args.first,
        after: args.after,
        filter: toLoanFilter(args.filter),
      });
    },

    myLoans: (
      _parent: unknown,
      args: PagedArgs & { status?: string | null },
      context: CirculationContext,
    ) => {
      const user = requireAuth(context);
      return context.services.circulation.listLoans({
        first: args.first,
        after: args.after,
        filter: toLoanFilter({ memberId: user.accountId, status: args.status ?? null }),
      });
    },

    hold: async (_parent: unknown, args: { id: string }, context: CirculationContext) => {
      const hold = await context.services.circulation.findHold(args.id);
      if (!hold) return null;
      assertSelfOrStaff(context, hold.memberId);
      return hold;
    },

    holds: (
      _parent: unknown,
      args: PagedArgs & { filter?: GraphQLHoldFilter | null },
      context: CirculationContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN', 'SERVICE');
      return context.services.circulation.listHolds({
        first: args.first,
        after: args.after,
        filter: toHoldFilter(args.filter),
      });
    },

    myHolds: (
      _parent: unknown,
      args: PagedArgs & { status?: string | null },
      context: CirculationContext,
    ) => {
      const user = requireAuth(context);
      return context.services.circulation.listHolds({
        first: args.first,
        after: args.after,
        filter: toHoldFilter({ memberId: user.accountId }, args.status),
      });
    },

    fine: async (_parent: unknown, args: { id: string }, context: CirculationContext) => {
      const fine = await context.services.circulation.findFine(args.id);
      if (!fine) return null;
      assertSelfOrStaff(context, fine.memberId);
      return fine;
    },

    fines: (
      _parent: unknown,
      args: PagedArgs & { filter?: GraphQLFineFilter | null },
      context: CirculationContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN', 'SERVICE');
      return context.services.circulation.listFines({
        first: args.first,
        after: args.after,
        filter: toFineFilter(args.filter),
      });
    },

    myFines: (
      _parent: unknown,
      args: PagedArgs & { status?: string | null },
      context: CirculationContext,
    ) => {
      const user = requireAuth(context);
      return context.services.circulation.listFines({
        first: args.first,
        after: args.after,
        filter: toFineFilter({ memberId: user.accountId }, args.status),
      });
    },
  },

  Mutation: {
    addCopy: (_parent: unknown, args: { input: AddCopyInput }, context: CirculationContext) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.circulation.addCopy(args.input);
    },

    updateCopy: (
      _parent: unknown,
      args: { id: string; input: UpdateCopyInput },
      context: CirculationContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.circulation.updateCopy(args.id, args.input);
    },

    deleteCopy: (_parent: unknown, args: { id: string }, context: CirculationContext) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.circulation.deleteCopy(args.id);
    },

    borrowBook: (_parent: unknown, args: { input: BorrowInput }, context: CirculationContext) => {
      requireVerified(context);
      const memberId = resolveBorrower(context, args.input.memberId);
      const input: BorrowInput = { barcode: args.input.barcode, memberId };
      return context.services.circulation.borrow(input);
    },

    returnLoan: async (
      _parent: unknown,
      args: { input: { loanId?: string | null; barcode?: string | null } },
      context: CirculationContext,
    ) => {
      const user = requireAuth(context);

      if (args.input.loanId) {
        const loan = await context.services.circulation.findLoan(args.input.loanId);
        if (!loan) throw Errors.notFound('Loan', args.input.loanId);
        assertSelfOrStaff(context, loan.memberId);
      } else if (!isStaff(user) && user.role !== 'SERVICE') {
        throw Errors.forbidden('Staff assistance is required to return a copy by barcode');
      }

      return context.services.circulation.returnLoan(args.input);
    },

    renewLoan: async (_parent: unknown, args: { loanId: string }, context: CirculationContext) => {
      const loan = await context.services.circulation.findLoan(args.loanId);
      if (!loan) throw Errors.notFound('Loan', args.loanId);
      assertSelfOrStaff(context, loan.memberId);
      return context.services.circulation.renewLoan(args.loanId);
    },

    placeHold: (_parent: unknown, args: { bookId: string }, context: CirculationContext) => {
      const user = requireVerified(context);
      return context.services.circulation.placeHold(user.accountId, args.bookId);
    },

    cancelHold: async (_parent: unknown, args: { holdId: string }, context: CirculationContext) => {
      const hold = await context.services.circulation.findHold(args.holdId);
      if (!hold) throw Errors.notFound('Hold', args.holdId);
      assertSelfOrStaff(context, hold.memberId);
      return context.services.circulation.cancelHold(args.holdId);
    },

    payFine: (_parent: unknown, args: { fineId: string }, context: CirculationContext) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.circulation.payFine(args.fineId);
    },

    waiveFine: (
      _parent: unknown,
      args: { fineId: string; notes?: string | null },
      context: CirculationContext,
    ) => {
      requireRole(context, 'LIBRARIAN', 'ADMIN');
      return context.services.circulation.waiveFine(args.fineId, args.notes);
    },
  },

  Copy: {
    status: (copy: CopyRow) => copy.status.toUpperCase(),
    condition: (copy: CopyRow) => copy.condition.toUpperCase(),
    book: (copy: CopyRow) => ({ __typename: 'Book', id: copy.bookId }),
    __resolveReference: (reference: { id: string }, context: CirculationContext) =>
      context.loaders.copyById.load(reference.id),
  },

  Loan: {
    status: (loan: LoanRow) => loan.status.toUpperCase(),
    isOverdue: (loan: LoanRow) =>
      loan.status === 'overdue' || (loan.status === 'active' && loan.dueAt.getTime() < Date.now()),
    daysRemaining: (loan: LoanRow) => {
      const ms = loan.dueAt.getTime() - Date.now();
      return Math.ceil(ms / (24 * 60 * 60 * 1_000));
    },
    copy: (loan: LoanRow, _args: unknown, context: CirculationContext) =>
      context.loaders.copyById.load(loan.copyId),
    book: (loan: LoanRow) => ({ __typename: 'Book', id: loan.bookId }),
    member: (loan: LoanRow) => ({ __typename: 'Member', id: loan.memberId }),
    __resolveReference: (reference: { id: string }, context: CirculationContext) =>
      context.loaders.loanById.load(reference.id),
  },

  Hold: {
    status: (hold: HoldRow) => hold.status.toUpperCase(),
    position: (hold: HoldRow, _args: unknown, context: CirculationContext) =>
      context.services.circulation.holdPosition(hold),
    book: (hold: HoldRow) => ({ __typename: 'Book', id: hold.bookId }),
    member: (hold: HoldRow) => ({ __typename: 'Member', id: hold.memberId }),
    __resolveReference: (reference: { id: string }, context: CirculationContext) =>
      context.services.circulation.findHold(reference.id),
  },

  Fine: {
    status: (fine: FineRow) => fine.status.toUpperCase(),
    reason: (fine: FineRow) => fine.reason.toUpperCase(),
    loan: (fine: FineRow) => ({ __typename: 'Loan', id: fine.loanId }),
    member: (fine: FineRow) => ({ __typename: 'Member', id: fine.memberId }),
    __resolveReference: (reference: { id: string }, context: CirculationContext) =>
      context.services.circulation.findFine(reference.id),
  },

  Book: {
    copies: (book: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.copiesByBookId.load(book.id),

    totalCopyCount: (book: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.totalCopies),

    availableCopyCount: (book: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.availableCopies),

    onLoanCopyCount: (book: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.onLoanCopies),

    activeHoldCount: (book: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.activeHolds),

    __resolveReference: (reference: { id: string }) => ({ id: reference.id }),
  },

  Member: {
    loans: (
      member: { id: string },
      args: PagedArgs & { status?: string | null },
      context: CirculationContext,
    ) => {
      assertSelfOrStaff(context, member.id);
      return context.services.circulation.listLoans({
        first: args.first,
        after: args.after,
        filter: toLoanFilter({ memberId: member.id, status: args.status ?? null }),
      });
    },

    holds: (
      member: { id: string },
      args: PagedArgs & { status?: string | null },
      context: CirculationContext,
    ) => {
      assertSelfOrStaff(context, member.id);
      return context.services.circulation.listHolds({
        first: args.first,
        after: args.after,
        filter: toHoldFilter({ memberId: member.id }, args.status),
      });
    },

    fines: (
      member: { id: string },
      args: PagedArgs & { status?: string | null },
      context: CirculationContext,
    ) => {
      assertSelfOrStaff(context, member.id);
      return context.services.circulation.listFines({
        first: args.first,
        after: args.after,
        filter: toFineFilter({ memberId: member.id }, args.status),
      });
    },

    activeLoanCount: (member: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.memberStats.load(member.id).then((stats) => stats.activeLoans),

    activeHoldCount: (member: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.memberStats.load(member.id).then((stats) => stats.activeHolds),

    unpaidFineTotalCents: (member: { id: string }, _args: unknown, context: CirculationContext) =>
      context.loaders.memberStats.load(member.id).then((stats) => stats.unpaidFineCents),

    canBorrow: (member: { id: string }, _args: unknown, context: CirculationContext) =>
      context.services.circulation.canBorrow(member.id),

    __resolveReference: (reference: { id: string }) => ({ id: reference.id }),
  },
};

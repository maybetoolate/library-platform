/**
 * Circulation resolvers.
 *
 * Resolvers stay thin: authorisation checks and enum translation happen here,
 * business rules live in `CirculationService`. Federation entity references are
 * resolved through per-request loaders to avoid N+1 queries.
 */
import {
  Errors,
  isStaff,
  requireAuth,
  requireStaff,
  requireStaffOrService,
  requireVerified,
} from '@lib/core';
import type { AuthUser } from '@lib/core';
import type { CirculationContext } from '../../context.js';
import type { CopyRow, FineRow, HoldRow, LoanRow } from '../../db/schema.js';
import type {
  GqlCopyFilterInput,
  GqlFineFilterInput,
  GqlFineStatus,
  GqlHoldFilterInput,
  GqlHoldStatus,
  GqlLoanFilterInput,
  GqlResolvers,
} from '../../generated/graphql.js';
import type {
  ListCopiesFilter,
  ListFinesFilter,
  ListHoldsFilter,
  ListLoansFilter,
} from '../../repository/circulation.repository.js';
import {
  COPY_CONDITION_TO_GRAPHQL,
  COPY_STATUS_FROM_GRAPHQL,
  COPY_STATUS_TO_GRAPHQL,
  FINE_REASON_TO_GRAPHQL,
  FINE_STATUS_FROM_GRAPHQL,
  FINE_STATUS_TO_GRAPHQL,
  HOLD_STATUS_FROM_GRAPHQL,
  HOLD_STATUS_TO_GRAPHQL,
  LOAN_STATUS_FROM_GRAPHQL,
  LOAN_STATUS_TO_GRAPHQL,
} from './circulation.enums.js';
import type { BookReference, MemberReference } from './circulation.types.js';

function toCopyFilter(filter?: GqlCopyFilterInput | null): ListCopiesFilter {
  return {
    bookId: filter?.bookId ?? null,
    status: filter?.status ? COPY_STATUS_FROM_GRAPHQL[filter.status] : null,
    search: filter?.search ?? null,
  };
}

function toLoanFilter(filter?: GqlLoanFilterInput | null): ListLoansFilter {
  return {
    memberId: filter?.memberId ?? null,
    bookId: filter?.bookId ?? null,
    copyId: filter?.copyId ?? null,
    status: filter?.status ? LOAN_STATUS_FROM_GRAPHQL[filter.status] : null,
  };
}

function toHoldFilter(
  filter?: GqlHoldFilterInput | null,
  statusOverride?: GqlHoldStatus | null,
): ListHoldsFilter {
  const status = statusOverride ?? filter?.status ?? null;
  return {
    memberId: filter?.memberId ?? null,
    bookId: filter?.bookId ?? null,
    status: status ? HOLD_STATUS_FROM_GRAPHQL[status] : null,
  };
}

function toFineFilter(
  filter?: GqlFineFilterInput | null,
  statusOverride?: GqlFineStatus | null,
): ListFinesFilter {
  const status = statusOverride ?? filter?.status ?? null;
  return {
    memberId: filter?.memberId ?? null,
    loanId: filter?.loanId ?? null,
    status: status ? FINE_STATUS_FROM_GRAPHQL[status] : null,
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
    copy: (_parent, args, context) => {
      requireAuth(context);
      return context.loaders.copyById.load(args.id);
    },

    copyByBarcode: (_parent, args, context) => {
      requireStaffOrService(context);
      return context.services.circulation.findCopyByBarcode(args.barcode.trim());
    },

    copies: (_parent, args, context) => {
      // Copy listings are an inventory view; they expose barcodes and notes.
      requireStaffOrService(context);
      return context.services.circulation.listCopies({
        first: args.first,
        after: args.after,
        filter: toCopyFilter(args.filter),
      });
    },

    loan: async (_parent, args, context) => {
      const loan = await context.loaders.loanById.load(args.id);
      if (!loan) return null;
      assertSelfOrStaff(context, loan.memberId);
      return loan;
    },

    loans: (_parent, args, context) => {
      requireStaffOrService(context);
      return context.services.circulation.listLoans({
        first: args.first,
        after: args.after,
        filter: toLoanFilter(args.filter),
      });
    },

    myLoans: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.circulation.listLoans({
        first: args.first,
        after: args.after,
        filter: toLoanFilter({ memberId: user.accountId, status: args.status }),
      });
    },

    hold: async (_parent, args, context) => {
      const hold = await context.services.circulation.findHold(args.id);
      if (!hold) return null;
      assertSelfOrStaff(context, hold.memberId);
      return hold;
    },

    holds: (_parent, args, context) => {
      requireStaffOrService(context);
      return context.services.circulation.listHolds({
        first: args.first,
        after: args.after,
        filter: toHoldFilter(args.filter),
      });
    },

    myHolds: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.circulation.listHolds({
        first: args.first,
        after: args.after,
        filter: toHoldFilter({ memberId: user.accountId }, args.status),
      });
    },

    fine: async (_parent, args, context) => {
      const fine = await context.services.circulation.findFine(args.id);
      if (!fine) return null;
      assertSelfOrStaff(context, fine.memberId);
      return fine;
    },

    fines: (_parent, args, context) => {
      requireStaffOrService(context);
      return context.services.circulation.listFines({
        first: args.first,
        after: args.after,
        filter: toFineFilter(args.filter),
      });
    },

    myFines: (_parent, args, context) => {
      const user = requireAuth(context);
      return context.services.circulation.listFines({
        first: args.first,
        after: args.after,
        filter: toFineFilter({ memberId: user.accountId }, args.status),
      });
    },
  },

  Mutation: {
    addCopy: (_parent, args, context) => {
      requireStaff(context);
      return context.services.circulation.addCopy(args.input);
    },

    updateCopy: (_parent, args, context) => {
      requireStaff(context);
      return context.services.circulation.updateCopy(args.id, args.input);
    },

    deleteCopy: (_parent, args, context) => {
      requireStaff(context);
      return context.services.circulation.deleteCopy(args.id);
    },

    borrowBook: (_parent, args, context) => {
      requireVerified(context);
      const memberId = resolveBorrower(context, args.input.memberId);
      return context.services.circulation.borrow({ barcode: args.input.barcode, memberId });
    },

    returnLoan: async (_parent, args, context) => {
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

    renewLoan: async (_parent, args, context) => {
      const loan = await context.services.circulation.findLoan(args.loanId);
      if (!loan) throw Errors.notFound('Loan', args.loanId);
      assertSelfOrStaff(context, loan.memberId);
      return context.services.circulation.renewLoan(args.loanId);
    },

    placeHold: (_parent, args, context) => {
      const user = requireVerified(context);
      return context.services.circulation.placeHold(user.accountId, args.bookId);
    },

    cancelHold: async (_parent, args, context) => {
      const hold = await context.services.circulation.findHold(args.holdId);
      if (!hold) throw Errors.notFound('Hold', args.holdId);
      assertSelfOrStaff(context, hold.memberId);
      return context.services.circulation.cancelHold(args.holdId);
    },

    payFine: (_parent, args, context) => {
      requireStaff(context);
      return context.services.circulation.payFine(args.fineId);
    },

    waiveFine: (_parent, args, context) => {
      requireStaff(context);
      return context.services.circulation.waiveFine(args.fineId, args.notes);
    },
  },

  Copy: {
    status: (copy: CopyRow) => COPY_STATUS_TO_GRAPHQL[copy.status],
    condition: (copy: CopyRow) => COPY_CONDITION_TO_GRAPHQL[copy.condition],
    book: (copy: CopyRow): BookReference => ({ __typename: 'Book', id: copy.bookId }),
    __resolveReference: (reference, context) => context.loaders.copyById.load(reference.id),
  },

  Loan: {
    status: (loan: LoanRow) => LOAN_STATUS_TO_GRAPHQL[loan.status],
    isOverdue: (loan: LoanRow) =>
      loan.status === 'overdue' || (loan.status === 'active' && loan.dueAt.getTime() < Date.now()),
    daysRemaining: (loan: LoanRow) => {
      const ms = loan.dueAt.getTime() - Date.now();
      return Math.ceil(ms / (24 * 60 * 60 * 1_000));
    },
    copy: async (loan: LoanRow, _args, context) => {
      const copy = await context.loaders.copyById.load(loan.copyId);
      if (!copy) throw Errors.notFound('Copy', loan.copyId);
      return copy;
    },
    book: (loan: LoanRow): BookReference => ({ __typename: 'Book', id: loan.bookId }),
    member: (loan: LoanRow): MemberReference => ({ __typename: 'Member', id: loan.memberId }),
    __resolveReference: (reference, context) => context.loaders.loanById.load(reference.id),
  },

  Hold: {
    status: (hold: HoldRow) => HOLD_STATUS_TO_GRAPHQL[hold.status],
    position: (hold: HoldRow, _args, context) => context.services.circulation.holdPosition(hold),
    book: (hold: HoldRow): BookReference => ({ __typename: 'Book', id: hold.bookId }),
    member: (hold: HoldRow): MemberReference => ({ __typename: 'Member', id: hold.memberId }),
    __resolveReference: (reference, context) => context.services.circulation.findHold(reference.id),
  },

  Fine: {
    status: (fine: FineRow) => FINE_STATUS_TO_GRAPHQL[fine.status],
    reason: (fine: FineRow) => FINE_REASON_TO_GRAPHQL[fine.reason],
    loan: async (fine: FineRow, _args, context) => {
      const loan = await context.loaders.loanById.load(fine.loanId);
      if (!loan) throw Errors.notFound('Loan', fine.loanId);
      return loan;
    },
    member: (fine: FineRow): MemberReference => ({ __typename: 'Member', id: fine.memberId }),
    __resolveReference: (reference, context) => context.services.circulation.findFine(reference.id),
  },

  Book: {
    copies: (book: BookReference, _args, context) => context.loaders.copiesByBookId.load(book.id),

    totalCopyCount: (book: BookReference, _args, context) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.totalCopies),

    availableCopyCount: (book: BookReference, _args, context) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.availableCopies),

    onLoanCopyCount: (book: BookReference, _args, context) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.onLoanCopies),

    activeHoldCount: (book: BookReference, _args, context) =>
      context.loaders.bookStats.load(book.id).then((stats) => stats.activeHolds),

    __resolveReference: (reference) => ({ id: reference.id }),
  },

  Member: {
    loans: (member: MemberReference, args, context) => {
      assertSelfOrStaff(context, member.id);
      return context.services.circulation.listLoans({
        first: args.first,
        after: args.after,
        filter: toLoanFilter({ memberId: member.id, status: args.status }),
      });
    },

    holds: (member: MemberReference, args, context) => {
      assertSelfOrStaff(context, member.id);
      return context.services.circulation.listHolds({
        first: args.first,
        after: args.after,
        filter: toHoldFilter({ memberId: member.id }, args.status),
      });
    },

    fines: (member: MemberReference, args, context) => {
      assertSelfOrStaff(context, member.id);
      return context.services.circulation.listFines({
        first: args.first,
        after: args.after,
        filter: toFineFilter({ memberId: member.id }, args.status),
      });
    },

    activeLoanCount: (member: MemberReference, _args, context) =>
      context.loaders.memberStats.load(member.id).then((stats) => stats.activeLoans),

    activeHoldCount: (member: MemberReference, _args, context) =>
      context.loaders.memberStats.load(member.id).then((stats) => stats.activeHolds),

    unpaidFineTotalCents: (member: MemberReference, _args, context) =>
      context.loaders.memberStats.load(member.id).then((stats) => stats.unpaidFineCents),

    canBorrow: (member: MemberReference, _args, context) =>
      context.services.circulation.canBorrow(member.id),

    __resolveReference: (reference) => ({ id: reference.id }),
  },
} satisfies Pick<
  GqlResolvers,
  'Query' | 'Mutation' | 'Copy' | 'Loan' | 'Hold' | 'Fine' | 'Book' | 'Member'
>;

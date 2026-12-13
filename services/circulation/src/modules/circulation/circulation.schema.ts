/**
 * Circulation subgraph SDL.
 *
 * Book and Member are references owned by other subgraphs; circulation only
 * contributes copy, loan, hold and fine fields. IDs cross service boundaries,
 * never rows, which keeps the subgraphs independently deployable.
 */
export const circulationTypeDefs = /* GraphQL */ `
  enum CopyStatus {
    AVAILABLE
    ON_LOAN
    RESERVED
    LOST
    DAMAGED
  }

  enum CopyCondition {
    NEW
    GOOD
    FAIR
    POOR
  }

  enum LoanStatus {
    ACTIVE
    RETURNED
    OVERDUE
  }

  enum HoldStatus {
    PENDING
    READY
    FULFILLED
    CANCELLED
    EXPIRED
  }

  enum FineStatus {
    UNPAID
    PAID
    WAIVED
  }

  enum FineReason {
    LATE_RETURN
    DAMAGE
    LOST_BOOK
  }

  type Copy @key(fields: "id") {
    id: ID!
    "Reference to the catalog book this copy belongs to."
    bookId: ID!
    barcode: String!
    status: CopyStatus!
    condition: CopyCondition!
    acquiredAt: DateTime!
    notes: String
    book: Book!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  extend type Book @key(fields: "id") {
    id: ID! @external
    copies: [Copy!]!
    totalCopyCount: Int!
    availableCopyCount: Int!
    onLoanCopyCount: Int!
    activeHoldCount: Int!
  }

  type Loan @key(fields: "id") {
    id: ID!
    copyId: ID!
    bookId: ID!
    memberId: ID!
    borrowedAt: DateTime!
    dueAt: DateTime!
    returnedAt: DateTime
    renewedCount: Int!
    status: LoanStatus!
    "True when the loan is past due and still open."
    isOverdue: Boolean!
    "Whole days until the due date; negative once overdue."
    daysRemaining: Int!
    copy: Copy!
    book: Book!
    member: Member!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  extend type Member @key(fields: "id") {
    id: ID! @external
    "Loan history for this member, newest first."
    loans(first: Int, after: String, status: LoanStatus): LoanConnection!
    holds(first: Int, after: String, status: HoldStatus): HoldConnection!
    fines(first: Int, after: String, status: FineStatus): FineConnection!
    activeLoanCount: Int!
    activeHoldCount: Int!
    unpaidFineTotalCents: Int!
    "False when suspended, at the loan limit or blocked by unpaid fines."
    canBorrow: Boolean!
  }

  type Hold @key(fields: "id") {
    id: ID!
    bookId: ID!
    memberId: ID!
    status: HoldStatus!
    placedAt: DateTime!
    notifiedAt: DateTime
    expiresAt: DateTime
    fulfilledAt: DateTime
    cancelledAt: DateTime
    reservedCopyId: ID
    "1-based position in the pending queue; 0 when not pending."
    position: Int!
    book: Book!
    member: Member!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type Fine @key(fields: "id") {
    id: ID!
    loanId: ID!
    memberId: ID!
    amountCents: Int!
    reason: FineReason!
    status: FineStatus!
    assessedAt: DateTime!
    paidAt: DateTime
    waivedAt: DateTime
    notes: String
    loan: Loan!
    member: Member!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type CopyPageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type CopyEdge {
    cursor: String!
    node: Copy!
  }

  type CopyConnection {
    edges: [CopyEdge!]!
    pageInfo: CopyPageInfo!
    totalCount: Int!
  }

  type LoanPageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type LoanEdge {
    cursor: String!
    node: Loan!
  }

  type LoanConnection {
    edges: [LoanEdge!]!
    pageInfo: LoanPageInfo!
    totalCount: Int!
  }

  type HoldPageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type HoldEdge {
    cursor: String!
    node: Hold!
  }

  type HoldConnection {
    edges: [HoldEdge!]!
    pageInfo: HoldPageInfo!
    totalCount: Int!
  }

  type FinePageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type FineEdge {
    cursor: String!
    node: Fine!
  }

  type FineConnection {
    edges: [FineEdge!]!
    pageInfo: FinePageInfo!
    totalCount: Int!
  }

  type ReturnLoanPayload {
    loan: Loan!
    "Assessed late fee, present only when the copy came back late."
    fine: Fine
  }

  input CopyFilterInput {
    bookId: ID
    status: CopyStatus
    "Partial barcode match."
    search: String
  }

  input LoanFilterInput {
    memberId: ID
    bookId: ID
    copyId: ID
    status: LoanStatus
  }

  input HoldFilterInput {
    memberId: ID
    bookId: ID
    status: HoldStatus
  }

  input FineFilterInput {
    memberId: ID
    loanId: ID
    status: FineStatus
  }

  input AddCopyInput {
    bookId: ID!
    barcode: String!
    condition: CopyCondition = GOOD
    notes: String
  }

  input UpdateCopyInput {
    barcode: String
    condition: CopyCondition
    status: CopyStatus
    notes: String
  }

  input BorrowBookInput {
    barcode: String!
    "Staff may check a copy out on behalf of another member."
    memberId: ID
  }

  input ReturnLoanInput {
    "Either identify the loan directly or scan the copy barcode."
    loanId: ID
    barcode: String
  }

  extend type Query {
    copy(id: ID!): Copy
    copyByBarcode(barcode: String!): Copy
    copies(first: Int, after: String, filter: CopyFilterInput): CopyConnection!

    loan(id: ID!): Loan
    loans(first: Int, after: String, filter: LoanFilterInput): LoanConnection!
    "Loans of the authenticated member."
    myLoans(first: Int, after: String, status: LoanStatus): LoanConnection!

    hold(id: ID!): Hold
    holds(first: Int, after: String, filter: HoldFilterInput): HoldConnection!
    myHolds(first: Int, after: String, status: HoldStatus): HoldConnection!

    fine(id: ID!): Fine
    fines(first: Int, after: String, filter: FineFilterInput): FineConnection!
    myFines(first: Int, after: String, status: FineStatus): FineConnection!
  }

  extend type Mutation {
    "Staff only: registers a physical copy of a book."
    addCopy(input: AddCopyInput!): Copy!
    "Staff only."
    updateCopy(id: ID!, input: UpdateCopyInput!): Copy!
    "Staff only: removes a copy that has no loan history."
    deleteCopy(id: ID!): Boolean!

    "Checks a copy out. Members borrow for themselves; staff may act for a member."
    borrowBook(input: BorrowBookInput!): Loan!
    "Checks a copy in, assesses late fees and promotes the next hold."
    returnLoan(input: ReturnLoanInput!): ReturnLoanPayload!
    renewLoan(loanId: ID!): Loan!

    "Places a hold for the authenticated member."
    placeHold(bookId: ID!): Hold!
    cancelHold(holdId: ID!): Boolean!

    "Staff only: marks an unpaid fine as paid."
    payFine(fineId: ID!): Fine!
    "Staff only: waives an unpaid fine."
    waiveFine(fineId: ID!, notes: String): Fine!
  }
`;

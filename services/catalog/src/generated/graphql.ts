import type { GraphQLResolveInfo, GraphQLScalarType, GraphQLScalarTypeConfig } from 'graphql';
import type { BookRow, AuthorRow, PublisherRow, GenreRow } from '../db/schema.js';
import type { BookAuthorLink } from '../modules/book/book.repository.js';
import type { FileAssetReference } from '../modules/book/book.types.js';
import type { CatalogContext } from '../context.js';
export type Maybe<T> = T | null;
export type InputMaybe<T> = T | undefined;
export type Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  DateTime: { input: string; output: Date; }
  EmailAddress: { input: string; output: string; }
  JSON: { input: unknown; output: unknown; }
  _FieldSet: { input: unknown; output: unknown; }
};

export type GqlAccount = {
  __typename?: 'Account';
  createdAt: Scalars['DateTime']['output'];
  displayName: Scalars['String']['output'];
  email: Scalars['EmailAddress']['output'];
  emailVerified: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** Present for library members; staff accounts have no member profile. */
  member?: Maybe<GqlMember>;
  role: GqlAccountRole;
  status: GqlAccountStatus;
  updatedAt: Scalars['DateTime']['output'];
};

export type GqlAccountRole =
  | 'ADMIN'
  | 'LIBRARIAN'
  | 'MEMBER'
  | 'SERVICE';

export type GqlAccountStatus =
  | 'ACTIVE'
  | 'CLOSED'
  | 'SUSPENDED';

export type GqlAddCopyInput = {
  barcode: Scalars['String']['input'];
  bookId: Scalars['ID']['input'];
  condition?: InputMaybe<GqlCopyCondition>;
  notes?: InputMaybe<Scalars['String']['input']>;
};

export type GqlAddress = {
  __typename?: 'Address';
  city?: Maybe<Scalars['String']['output']>;
  country?: Maybe<Scalars['String']['output']>;
  line1?: Maybe<Scalars['String']['output']>;
  line2?: Maybe<Scalars['String']['output']>;
  postalCode?: Maybe<Scalars['String']['output']>;
  region?: Maybe<Scalars['String']['output']>;
};

export type GqlAddressInput = {
  city?: InputMaybe<Scalars['String']['input']>;
  /** ISO 3166-1 alpha-2 country code. */
  country?: InputMaybe<Scalars['String']['input']>;
  line1?: InputMaybe<Scalars['String']['input']>;
  line2?: InputMaybe<Scalars['String']['input']>;
  postalCode?: InputMaybe<Scalars['String']['input']>;
  region?: InputMaybe<Scalars['String']['input']>;
};

export type GqlAuthPayload = {
  __typename?: 'AuthPayload';
  accessToken: Scalars['String']['output'];
  account: GqlAccount;
  /** Access token lifetime in seconds. */
  expiresIn: Scalars['Int']['output'];
  refreshToken: Scalars['String']['output'];
};

export type GqlAuthor = {
  __typename?: 'Author';
  bio?: Maybe<Scalars['String']['output']>;
  birthYear?: Maybe<Scalars['Int']['output']>;
  books: Array<GqlBook>;
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  nationality?: Maybe<Scalars['String']['output']>;
  updatedAt: Scalars['DateTime']['output'];
};


export type GqlAuthorBooksArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
};

export type GqlAuthorConnection = {
  __typename?: 'AuthorConnection';
  edges: Array<GqlAuthorEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlAuthorEdge = {
  __typename?: 'AuthorEdge';
  cursor: Scalars['String']['output'];
  node: GqlAuthor;
};

export type GqlAuthorRole =
  | 'AUTHOR'
  | 'COAUTHOR'
  | 'EDITOR'
  | 'ILLUSTRATOR'
  | 'TRANSLATOR';

export type GqlBook = {
  __typename?: 'Book';
  activeHoldCount: Scalars['Int']['output'];
  authors: Array<GqlBookAuthor>;
  availableCopyCount: Scalars['Int']['output'];
  copies: Array<GqlCopy>;
  cover?: Maybe<GqlFileAsset>;
  /** Asset id owned by the files service. */
  coverFileId?: Maybe<Scalars['ID']['output']>;
  createdAt: Scalars['DateTime']['output'];
  description?: Maybe<Scalars['String']['output']>;
  genres: Array<GqlGenre>;
  id: Scalars['ID']['output'];
  isbn13?: Maybe<Scalars['String']['output']>;
  language: Scalars['String']['output'];
  onLoanCopyCount: Scalars['Int']['output'];
  pageCount?: Maybe<Scalars['Int']['output']>;
  publishedYear?: Maybe<Scalars['Int']['output']>;
  publisher?: Maybe<GqlPublisher>;
  subtitle?: Maybe<Scalars['String']['output']>;
  title: Scalars['String']['output'];
  totalCopyCount: Scalars['Int']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type GqlBookAuthor = {
  __typename?: 'BookAuthor';
  author: GqlAuthor;
  role: GqlAuthorRole;
};

export type GqlBookAuthorInput = {
  authorId: Scalars['ID']['input'];
  role?: InputMaybe<GqlAuthorRole>;
};

export type GqlBookConnection = {
  __typename?: 'BookConnection';
  edges: Array<GqlBookEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlBookEdge = {
  __typename?: 'BookEdge';
  cursor: Scalars['String']['output'];
  node: GqlBook;
};

export type GqlBookFilterInput = {
  authorId?: InputMaybe<Scalars['ID']['input']>;
  genreId?: InputMaybe<Scalars['ID']['input']>;
  language?: InputMaybe<Scalars['String']['input']>;
  publishedFrom?: InputMaybe<Scalars['Int']['input']>;
  publishedTo?: InputMaybe<Scalars['Int']['input']>;
  publisherId?: InputMaybe<Scalars['ID']['input']>;
  /** Full-text search across title, subtitle and description. */
  search?: InputMaybe<Scalars['String']['input']>;
};

export type GqlBorrowBookInput = {
  barcode: Scalars['String']['input'];
  /** Staff may check a copy out on behalf of another member. */
  memberId?: InputMaybe<Scalars['ID']['input']>;
};

export type GqlCopy = {
  __typename?: 'Copy';
  acquiredAt: Scalars['DateTime']['output'];
  barcode: Scalars['String']['output'];
  book: GqlBook;
  /** Reference to the catalog book this copy belongs to. */
  bookId: Scalars['ID']['output'];
  condition: GqlCopyCondition;
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  status: GqlCopyStatus;
  updatedAt: Scalars['DateTime']['output'];
};

export type GqlCopyCondition =
  | 'FAIR'
  | 'GOOD'
  | 'NEW'
  | 'POOR';

export type GqlCopyConnection = {
  __typename?: 'CopyConnection';
  edges: Array<GqlCopyEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlCopyEdge = {
  __typename?: 'CopyEdge';
  cursor: Scalars['String']['output'];
  node: GqlCopy;
};

export type GqlCopyFilterInput = {
  bookId?: InputMaybe<Scalars['ID']['input']>;
  /** Partial barcode match. */
  search?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<GqlCopyStatus>;
};

export type GqlCopyStatus =
  | 'AVAILABLE'
  | 'DAMAGED'
  | 'LOST'
  | 'ON_LOAN'
  | 'RESERVED';

export type GqlCreateAuthorInput = {
  bio?: InputMaybe<Scalars['String']['input']>;
  birthYear?: InputMaybe<Scalars['Int']['input']>;
  name: Scalars['String']['input'];
  /** ISO 3166-1 alpha-2 country code. */
  nationality?: InputMaybe<Scalars['String']['input']>;
};

export type GqlCreateBookInput = {
  authors?: InputMaybe<Array<GqlBookAuthorInput>>;
  description?: InputMaybe<Scalars['String']['input']>;
  genreIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  isbn13?: InputMaybe<Scalars['String']['input']>;
  language?: InputMaybe<Scalars['String']['input']>;
  pageCount?: InputMaybe<Scalars['Int']['input']>;
  publishedYear?: InputMaybe<Scalars['Int']['input']>;
  publisherId?: InputMaybe<Scalars['ID']['input']>;
  subtitle?: InputMaybe<Scalars['String']['input']>;
  title: Scalars['String']['input'];
};

export type GqlCreateGenreInput = {
  description?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  /** Optional custom slug; derived from the name when omitted. */
  slug?: InputMaybe<Scalars['String']['input']>;
};

export type GqlCreatePublisherInput = {
  /** ISO 3166-1 alpha-2 country code. */
  country?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  website?: InputMaybe<Scalars['String']['input']>;
};

export type GqlFileAsset = {
  __typename?: 'FileAsset';
  contentType: Scalars['String']['output'];
  createdAt: Scalars['DateTime']['output'];
  declaredSizeBytes: Scalars['Int']['output'];
  /** Presigned download URL with an optional custom lifetime (60-3600 seconds). */
  downloadUrl: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  originalName: Scalars['String']['output'];
  ownerAccountId: Scalars['ID']['output'];
  purpose: GqlFilePurpose;
  /** Verified size once uploaded; otherwise the size declared on the ticket. */
  sizeBytes: Scalars['Int']['output'];
  status: GqlFileStatus;
  updatedAt: Scalars['DateTime']['output'];
  uploadedAt?: Maybe<Scalars['DateTime']['output']>;
  /** Short-lived presigned download URL. */
  url: Scalars['String']['output'];
};


export type GqlFileAssetDownloadUrlArgs = {
  expiresInSeconds?: InputMaybe<Scalars['Int']['input']>;
};

export type GqlFileConnection = {
  __typename?: 'FileConnection';
  edges: Array<GqlFileEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlFileEdge = {
  __typename?: 'FileEdge';
  cursor: Scalars['String']['output'];
  node: GqlFileAsset;
};

export type GqlFileFilterInput = {
  ownerAccountId?: InputMaybe<Scalars['ID']['input']>;
  purpose?: InputMaybe<GqlFilePurpose>;
  status?: InputMaybe<GqlFileStatus>;
};

export type GqlFilePurpose =
  | 'ATTACHMENT'
  | 'AVATAR'
  | 'BOOK_COVER'
  | 'EBOOK';

export type GqlFileStatus =
  | 'DELETED'
  | 'PENDING'
  | 'READY';

export type GqlFine = {
  __typename?: 'Fine';
  amountCents: Scalars['Int']['output'];
  assessedAt: Scalars['DateTime']['output'];
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  loan: GqlLoan;
  loanId: Scalars['ID']['output'];
  member: GqlMember;
  memberId: Scalars['ID']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  paidAt?: Maybe<Scalars['DateTime']['output']>;
  reason: GqlFineReason;
  status: GqlFineStatus;
  updatedAt: Scalars['DateTime']['output'];
  waivedAt?: Maybe<Scalars['DateTime']['output']>;
};

export type GqlFineConnection = {
  __typename?: 'FineConnection';
  edges: Array<GqlFineEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlFineEdge = {
  __typename?: 'FineEdge';
  cursor: Scalars['String']['output'];
  node: GqlFine;
};

export type GqlFineFilterInput = {
  loanId?: InputMaybe<Scalars['ID']['input']>;
  memberId?: InputMaybe<Scalars['ID']['input']>;
  status?: InputMaybe<GqlFineStatus>;
};

export type GqlFineReason =
  | 'DAMAGE'
  | 'LATE_RETURN'
  | 'LOST_BOOK';

export type GqlFineStatus =
  | 'PAID'
  | 'UNPAID'
  | 'WAIVED';

export type GqlGenre = {
  __typename?: 'Genre';
  books: Array<GqlBook>;
  createdAt: Scalars['DateTime']['output'];
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  slug: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
};


export type GqlGenreBooksArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
};

export type GqlHold = {
  __typename?: 'Hold';
  book: GqlBook;
  bookId: Scalars['ID']['output'];
  cancelledAt?: Maybe<Scalars['DateTime']['output']>;
  createdAt: Scalars['DateTime']['output'];
  expiresAt?: Maybe<Scalars['DateTime']['output']>;
  fulfilledAt?: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  member: GqlMember;
  memberId: Scalars['ID']['output'];
  notifiedAt?: Maybe<Scalars['DateTime']['output']>;
  placedAt: Scalars['DateTime']['output'];
  /** 1-based position in the pending queue; 0 when not pending. */
  position: Scalars['Int']['output'];
  reservedCopyId?: Maybe<Scalars['ID']['output']>;
  status: GqlHoldStatus;
  updatedAt: Scalars['DateTime']['output'];
};

export type GqlHoldConnection = {
  __typename?: 'HoldConnection';
  edges: Array<GqlHoldEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlHoldEdge = {
  __typename?: 'HoldEdge';
  cursor: Scalars['String']['output'];
  node: GqlHold;
};

export type GqlHoldFilterInput = {
  bookId?: InputMaybe<Scalars['ID']['input']>;
  memberId?: InputMaybe<Scalars['ID']['input']>;
  status?: InputMaybe<GqlHoldStatus>;
};

export type GqlHoldStatus =
  | 'CANCELLED'
  | 'EXPIRED'
  | 'FULFILLED'
  | 'PENDING'
  | 'READY';

export type GqlLoan = {
  __typename?: 'Loan';
  book: GqlBook;
  bookId: Scalars['ID']['output'];
  borrowedAt: Scalars['DateTime']['output'];
  copy: GqlCopy;
  copyId: Scalars['ID']['output'];
  createdAt: Scalars['DateTime']['output'];
  /** Whole days until the due date; negative once overdue. */
  daysRemaining: Scalars['Int']['output'];
  dueAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** True when the loan is past due and still open. */
  isOverdue: Scalars['Boolean']['output'];
  member: GqlMember;
  memberId: Scalars['ID']['output'];
  renewedCount: Scalars['Int']['output'];
  returnedAt?: Maybe<Scalars['DateTime']['output']>;
  status: GqlLoanStatus;
  updatedAt: Scalars['DateTime']['output'];
};

export type GqlLoanConnection = {
  __typename?: 'LoanConnection';
  edges: Array<GqlLoanEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlLoanEdge = {
  __typename?: 'LoanEdge';
  cursor: Scalars['String']['output'];
  node: GqlLoan;
};

export type GqlLoanFilterInput = {
  bookId?: InputMaybe<Scalars['ID']['input']>;
  copyId?: InputMaybe<Scalars['ID']['input']>;
  memberId?: InputMaybe<Scalars['ID']['input']>;
  status?: InputMaybe<GqlLoanStatus>;
};

export type GqlLoanStatus =
  | 'ACTIVE'
  | 'OVERDUE'
  | 'RETURNED';

export type GqlLoginInput = {
  email: Scalars['EmailAddress']['input'];
  password: Scalars['String']['input'];
};

export type GqlMember = {
  __typename?: 'Member';
  account: GqlAccount;
  activeHoldCount: Scalars['Int']['output'];
  activeLoanCount: Scalars['Int']['output'];
  address?: Maybe<GqlAddress>;
  /** False when suspended, at the loan limit or blocked by unpaid fines. */
  canBorrow: Scalars['Boolean']['output'];
  createdAt: Scalars['DateTime']['output'];
  fines: GqlFineConnection;
  holds: GqlHoldConnection;
  id: Scalars['ID']['output'];
  joinedAt: Scalars['DateTime']['output'];
  /** Loan history for this member, newest first. */
  loans: GqlLoanConnection;
  maxActiveLoans: Scalars['Int']['output'];
  maxHolds: Scalars['Int']['output'];
  membershipNumber: Scalars['String']['output'];
  notificationPreferences: GqlNotificationPreferences;
  notifications: GqlNotificationConnection;
  phone?: Maybe<Scalars['String']['output']>;
  tier: GqlMembershipTier;
  unpaidFineTotalCents: Scalars['Int']['output'];
  unreadNotificationCount: Scalars['Int']['output'];
  updatedAt: Scalars['DateTime']['output'];
};


export type GqlMemberFinesArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<GqlFineStatus>;
};


export type GqlMemberHoldsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<GqlHoldStatus>;
};


export type GqlMemberLoansArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<GqlLoanStatus>;
};


export type GqlMemberNotificationsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  unreadOnly?: InputMaybe<Scalars['Boolean']['input']>;
};

export type GqlMemberConnection = {
  __typename?: 'MemberConnection';
  edges: Array<GqlMemberEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlMemberEdge = {
  __typename?: 'MemberEdge';
  cursor: Scalars['String']['output'];
  node: GqlMember;
};

export type GqlMembershipTier =
  | 'BASIC'
  | 'PREMIUM'
  | 'STUDENT';

export type GqlMutation = {
  __typename?: 'Mutation';
  /** Staff only: registers a physical copy of a book. */
  addCopy: GqlCopy;
  /** Checks a copy out. Members borrow for themselves; staff may act for a member. */
  borrowBook: GqlLoan;
  cancelHold: Scalars['Boolean']['output'];
  /** Irreversibly anonymizes the authenticated account (GDPR erasure). */
  closeMyAccount: Scalars['Boolean']['output'];
  /** Verifies the stored object and marks the file ready. */
  completeUpload: GqlFileAsset;
  createAuthor: GqlAuthor;
  createBook: GqlBook;
  createGenre: GqlGenre;
  createPublisher: GqlPublisher;
  deleteBook: Scalars['Boolean']['output'];
  /** Staff only: removes a copy that has no loan history. */
  deleteCopy: Scalars['Boolean']['output'];
  /** Deletes the stored object and marks the metadata as deleted. */
  deleteFile: Scalars['Boolean']['output'];
  /** Irreversibly anonymizes an account (administrators only). */
  eraseAccount: Scalars['Boolean']['output'];
  login: GqlAuthPayload;
  logout: Scalars['Boolean']['output'];
  markAllNotificationsRead: Scalars['Int']['output'];
  markNotificationRead: GqlNotification;
  /** Staff only: marks an unpaid fine as paid. */
  payFine: GqlFine;
  /** Places a hold for the authenticated member. */
  placeHold: GqlHold;
  /** Rotates the refresh token and returns a fresh token pair. */
  refreshSession: GqlAuthPayload;
  registerMember: GqlAuthPayload;
  renewLoan: GqlLoan;
  /** Creates a pending file and returns a presigned upload URL. */
  requestUpload: GqlUploadTicket;
  resendEmailVerification: Scalars['Boolean']['output'];
  /** Checks a copy in, assesses late fees and promotes the next hold. */
  returnLoan: GqlReturnLoanPayload;
  setAccountStatus: GqlAccount;
  /** Associates (or clears, with null) a file asset as the book cover. */
  setBookCover: GqlBook;
  setMemberLimits: GqlMember;
  updateAuthor: GqlAuthor;
  updateBook: GqlBook;
  /** Staff only. */
  updateCopy: GqlCopy;
  updateGenre: GqlGenre;
  updateNotificationPreferences: GqlNotificationPreferences;
  updateProfile: GqlAccount;
  updatePublisher: GqlPublisher;
  /** Redeems an emailed verification token and returns a fresh token pair. */
  verifyEmail: GqlAuthPayload;
  /** Staff only: waives an unpaid fine. */
  waiveFine: GqlFine;
};


export type GqlMutationAddCopyArgs = {
  input: GqlAddCopyInput;
};


export type GqlMutationBorrowBookArgs = {
  input: GqlBorrowBookInput;
};


export type GqlMutationCancelHoldArgs = {
  holdId: Scalars['ID']['input'];
};


export type GqlMutationCompleteUploadArgs = {
  fileId: Scalars['ID']['input'];
};


export type GqlMutationCreateAuthorArgs = {
  input: GqlCreateAuthorInput;
};


export type GqlMutationCreateBookArgs = {
  input: GqlCreateBookInput;
};


export type GqlMutationCreateGenreArgs = {
  input: GqlCreateGenreInput;
};


export type GqlMutationCreatePublisherArgs = {
  input: GqlCreatePublisherInput;
};


export type GqlMutationDeleteBookArgs = {
  id: Scalars['ID']['input'];
};


export type GqlMutationDeleteCopyArgs = {
  id: Scalars['ID']['input'];
};


export type GqlMutationDeleteFileArgs = {
  fileId: Scalars['ID']['input'];
};


export type GqlMutationEraseAccountArgs = {
  accountId: Scalars['ID']['input'];
};


export type GqlMutationLoginArgs = {
  input: GqlLoginInput;
};


export type GqlMutationLogoutArgs = {
  refreshToken: Scalars['String']['input'];
};


export type GqlMutationMarkNotificationReadArgs = {
  id: Scalars['ID']['input'];
};


export type GqlMutationPayFineArgs = {
  fineId: Scalars['ID']['input'];
};


export type GqlMutationPlaceHoldArgs = {
  bookId: Scalars['ID']['input'];
};


export type GqlMutationRefreshSessionArgs = {
  refreshToken: Scalars['String']['input'];
};


export type GqlMutationRegisterMemberArgs = {
  input: GqlRegisterMemberInput;
};


export type GqlMutationRenewLoanArgs = {
  loanId: Scalars['ID']['input'];
};


export type GqlMutationRequestUploadArgs = {
  input: GqlRequestUploadInput;
};


export type GqlMutationReturnLoanArgs = {
  input: GqlReturnLoanInput;
};


export type GqlMutationSetAccountStatusArgs = {
  accountId: Scalars['ID']['input'];
  reason?: InputMaybe<Scalars['String']['input']>;
  status: GqlAccountStatus;
};


export type GqlMutationSetBookCoverArgs = {
  bookId: Scalars['ID']['input'];
  fileId?: InputMaybe<Scalars['ID']['input']>;
};


export type GqlMutationSetMemberLimitsArgs = {
  maxActiveLoans: Scalars['Int']['input'];
  maxHolds: Scalars['Int']['input'];
  memberId: Scalars['ID']['input'];
};


export type GqlMutationUpdateAuthorArgs = {
  id: Scalars['ID']['input'];
  input: GqlUpdateAuthorInput;
};


export type GqlMutationUpdateBookArgs = {
  id: Scalars['ID']['input'];
  input: GqlUpdateBookInput;
};


export type GqlMutationUpdateCopyArgs = {
  id: Scalars['ID']['input'];
  input: GqlUpdateCopyInput;
};


export type GqlMutationUpdateGenreArgs = {
  id: Scalars['ID']['input'];
  input: GqlUpdateGenreInput;
};


export type GqlMutationUpdateNotificationPreferencesArgs = {
  input: GqlNotificationPreferencesInput;
};


export type GqlMutationUpdateProfileArgs = {
  input: GqlUpdateProfileInput;
};


export type GqlMutationUpdatePublisherArgs = {
  id: Scalars['ID']['input'];
  input: GqlUpdatePublisherInput;
};


export type GqlMutationVerifyEmailArgs = {
  token: Scalars['String']['input'];
};


export type GqlMutationWaiveFineArgs = {
  fineId: Scalars['ID']['input'];
  notes?: InputMaybe<Scalars['String']['input']>;
};

export type GqlNotification = {
  __typename?: 'Notification';
  body: Scalars['String']['output'];
  channel: GqlNotificationChannel;
  createdAt: Scalars['DateTime']['output'];
  /** Structured event data for clients that render their own copy. */
  data?: Maybe<Scalars['JSON']['output']>;
  id: Scalars['ID']['output'];
  readAt?: Maybe<Scalars['DateTime']['output']>;
  recipientAccountId: Scalars['ID']['output'];
  sentAt?: Maybe<Scalars['DateTime']['output']>;
  status: GqlNotificationStatus;
  title: Scalars['String']['output'];
  /** Source event name, e.g. loan.due_soon. */
  type: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type GqlNotificationChannel =
  | 'EMAIL'
  | 'IN_APP';

export type GqlNotificationConnection = {
  __typename?: 'NotificationConnection';
  edges: Array<GqlNotificationEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlNotificationEdge = {
  __typename?: 'NotificationEdge';
  cursor: Scalars['String']['output'];
  node: GqlNotification;
};

export type GqlNotificationFilterInput = {
  recipientAccountId?: InputMaybe<Scalars['ID']['input']>;
  status?: InputMaybe<GqlNotificationStatus>;
  type?: InputMaybe<Scalars['String']['input']>;
  unreadOnly?: InputMaybe<Scalars['Boolean']['input']>;
};

export type GqlNotificationPreferences = {
  __typename?: 'NotificationPreferences';
  emailEnabled: Scalars['Boolean']['output'];
  fineAlerts: Scalars['Boolean']['output'];
  holdAlerts: Scalars['Boolean']['output'];
  loanReminders: Scalars['Boolean']['output'];
  memberId: Scalars['ID']['output'];
  updatedAt?: Maybe<Scalars['DateTime']['output']>;
};

export type GqlNotificationPreferencesInput = {
  emailEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  fineAlerts?: InputMaybe<Scalars['Boolean']['input']>;
  holdAlerts?: InputMaybe<Scalars['Boolean']['input']>;
  loanReminders?: InputMaybe<Scalars['Boolean']['input']>;
};

export type GqlNotificationStatus =
  | 'FAILED'
  | 'PENDING'
  | 'SENT'
  | 'SUPPRESSED';

/** Relay-style cursor pagination metadata. */
export type GqlPageInfo = {
  __typename?: 'PageInfo';
  endCursor?: Maybe<Scalars['String']['output']>;
  hasNextPage: Scalars['Boolean']['output'];
  hasPreviousPage: Scalars['Boolean']['output'];
  startCursor?: Maybe<Scalars['String']['output']>;
};

export type GqlPublisher = {
  __typename?: 'Publisher';
  books: Array<GqlBook>;
  country?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
  website?: Maybe<Scalars['String']['output']>;
};


export type GqlPublisherBooksArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
};

export type GqlPublisherConnection = {
  __typename?: 'PublisherConnection';
  edges: Array<GqlPublisherEdge>;
  pageInfo: GqlPageInfo;
  totalCount: Scalars['Int']['output'];
};

export type GqlPublisherEdge = {
  __typename?: 'PublisherEdge';
  cursor: Scalars['String']['output'];
  node: GqlPublisher;
};

export type GqlQuery = {
  __typename?: 'Query';
  account?: Maybe<GqlAccount>;
  author?: Maybe<GqlAuthor>;
  authors: GqlAuthorConnection;
  book?: Maybe<GqlBook>;
  bookByIsbn?: Maybe<GqlBook>;
  books: GqlBookConnection;
  copies: GqlCopyConnection;
  copy?: Maybe<GqlCopy>;
  copyByBarcode?: Maybe<GqlCopy>;
  file?: Maybe<GqlFileAsset>;
  /** Staff only: all file metadata. */
  files: GqlFileConnection;
  fine?: Maybe<GqlFine>;
  fines: GqlFineConnection;
  genre?: Maybe<GqlGenre>;
  genreBySlug?: Maybe<GqlGenre>;
  genres: Array<GqlGenre>;
  hold?: Maybe<GqlHold>;
  holds: GqlHoldConnection;
  loan?: Maybe<GqlLoan>;
  loans: GqlLoanConnection;
  /** The authenticated account. */
  me?: Maybe<GqlAccount>;
  member?: Maybe<GqlMember>;
  /** Staff directory search (librarian/admin only). */
  members: GqlMemberConnection;
  /** Files owned by the authenticated account. */
  myFiles: GqlFileConnection;
  myFines: GqlFineConnection;
  myHolds: GqlHoldConnection;
  /** Loans of the authenticated member. */
  myLoans: GqlLoanConnection;
  myNotifications: GqlNotificationConnection;
  notification?: Maybe<GqlNotification>;
  notificationPreferences: GqlNotificationPreferences;
  /** Staff only: all notifications, optionally filtered. */
  notifications: GqlNotificationConnection;
  publisher?: Maybe<GqlPublisher>;
  publishers: GqlPublisherConnection;
};


export type GqlQueryAccountArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryAuthorArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryAuthorsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type GqlQueryBookArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryBookByIsbnArgs = {
  isbn13: Scalars['String']['input'];
};


export type GqlQueryBooksArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<GqlBookFilterInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type GqlQueryCopiesArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<GqlCopyFilterInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type GqlQueryCopyArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryCopyByBarcodeArgs = {
  barcode: Scalars['String']['input'];
};


export type GqlQueryFileArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryFilesArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<GqlFileFilterInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type GqlQueryFineArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryFinesArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<GqlFineFilterInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type GqlQueryGenreArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryGenreBySlugArgs = {
  slug: Scalars['String']['input'];
};


export type GqlQueryHoldArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryHoldsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<GqlHoldFilterInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type GqlQueryLoanArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryLoansArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<GqlLoanFilterInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type GqlQueryMemberArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryMembersArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<GqlAccountStatus>;
};


export type GqlQueryMyFilesArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  purpose?: InputMaybe<GqlFilePurpose>;
};


export type GqlQueryMyFinesArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<GqlFineStatus>;
};


export type GqlQueryMyHoldsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<GqlHoldStatus>;
};


export type GqlQueryMyLoansArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<GqlLoanStatus>;
};


export type GqlQueryMyNotificationsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  unreadOnly?: InputMaybe<Scalars['Boolean']['input']>;
};


export type GqlQueryNotificationArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryNotificationsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<GqlNotificationFilterInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type GqlQueryPublisherArgs = {
  id: Scalars['ID']['input'];
};


export type GqlQueryPublishersArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};

export type GqlRegisterMemberInput = {
  address?: InputMaybe<GqlAddressInput>;
  /** Cloudflare Turnstile token; required when CAPTCHA is configured. */
  captchaToken?: InputMaybe<Scalars['String']['input']>;
  displayName: Scalars['String']['input'];
  email: Scalars['EmailAddress']['input'];
  password: Scalars['String']['input'];
  phone?: InputMaybe<Scalars['String']['input']>;
  tier?: InputMaybe<GqlMembershipTier>;
};

export type GqlRequestUploadInput = {
  contentType: Scalars['String']['input'];
  fileName: Scalars['String']['input'];
  purpose: GqlFilePurpose;
  sizeBytes: Scalars['Int']['input'];
};

export type GqlReturnLoanInput = {
  barcode?: InputMaybe<Scalars['String']['input']>;
  /** Either identify the loan directly or scan the copy barcode. */
  loanId?: InputMaybe<Scalars['ID']['input']>;
};

export type GqlReturnLoanPayload = {
  __typename?: 'ReturnLoanPayload';
  /** Assessed late fee, present only when the copy came back late. */
  fine?: Maybe<GqlFine>;
  loan: GqlLoan;
};

export type GqlUpdateAuthorInput = {
  bio?: InputMaybe<Scalars['String']['input']>;
  birthYear?: InputMaybe<Scalars['Int']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  nationality?: InputMaybe<Scalars['String']['input']>;
};

export type GqlUpdateBookInput = {
  authors?: InputMaybe<Array<GqlBookAuthorInput>>;
  description?: InputMaybe<Scalars['String']['input']>;
  genreIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  isbn13?: InputMaybe<Scalars['String']['input']>;
  language?: InputMaybe<Scalars['String']['input']>;
  pageCount?: InputMaybe<Scalars['Int']['input']>;
  publishedYear?: InputMaybe<Scalars['Int']['input']>;
  publisherId?: InputMaybe<Scalars['ID']['input']>;
  subtitle?: InputMaybe<Scalars['String']['input']>;
  title?: InputMaybe<Scalars['String']['input']>;
};

export type GqlUpdateCopyInput = {
  barcode?: InputMaybe<Scalars['String']['input']>;
  condition?: InputMaybe<GqlCopyCondition>;
  notes?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<GqlCopyStatus>;
};

export type GqlUpdateGenreInput = {
  description?: InputMaybe<Scalars['String']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  slug?: InputMaybe<Scalars['String']['input']>;
};

export type GqlUpdateProfileInput = {
  address?: InputMaybe<GqlAddressInput>;
  displayName?: InputMaybe<Scalars['String']['input']>;
  phone?: InputMaybe<Scalars['String']['input']>;
};

export type GqlUpdatePublisherInput = {
  country?: InputMaybe<Scalars['String']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  website?: InputMaybe<Scalars['String']['input']>;
};

export type GqlUploadTicket = {
  __typename?: 'UploadTicket';
  contentType: Scalars['String']['output'];
  expiresAt: Scalars['DateTime']['output'];
  file: GqlFileAsset;
  /** Presigned PUT URL. The client must send the same Content-Type. */
  uploadUrl: Scalars['String']['output'];
};



export type ResolverTypeWrapper<T> = Promise<T> | T;

export type ReferenceResolver<TResult, TReference, TContext> = (
      reference: TReference,
      context: TContext,
      info: GraphQLResolveInfo
    ) => Promise<TResult> | TResult;

      type ScalarCheck<T, S> = S extends true ? T : NullableCheck<T, S>;
      type NullableCheck<T, S> = Maybe<T> extends T ? Maybe<ListCheck<NonNullable<T>, S>> : ListCheck<T, S>;
      type ListCheck<T, S> = T extends (infer U)[] ? NullableCheck<U, S>[] : GraphQLRecursivePick<T, S>;
      export type GraphQLRecursivePick<T, S> = { [K in keyof T & keyof S]: ScalarCheck<T[K], S[K]> };
    

export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

/** Mapping of federation types */
export type GqlFederationTypes = {
  Author: GqlAuthor;
  Book: GqlBook;
  Genre: GqlGenre;
  Publisher: GqlPublisher;
};

/** Mapping of federation reference types */
export type GqlFederationReferenceTypes = {
  Author:
    ( { __typename: 'Author' }
    & GraphQLRecursivePick<GqlFederationTypes['Author'], {"id":true}> );
  Book:
    ( { __typename: 'Book' }
    & GraphQLRecursivePick<GqlFederationTypes['Book'], {"id":true}> );
  Genre:
    ( { __typename: 'Genre' }
    & GraphQLRecursivePick<GqlFederationTypes['Genre'], {"id":true}> );
  Publisher:
    ( { __typename: 'Publisher' }
    & GraphQLRecursivePick<GqlFederationTypes['Publisher'], {"id":true}> );
};



/** Mapping between all available schema types and the resolvers types */
export type GqlResolversTypes = {
  Account: ResolverTypeWrapper<Omit<GqlAccount, 'member'> & { member?: Maybe<GqlResolversTypes['Member']> }>;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  AccountRole: GqlAccountRole;
  AccountStatus: GqlAccountStatus;
  AddCopyInput: GqlAddCopyInput;
  Address: ResolverTypeWrapper<GqlAddress>;
  AddressInput: GqlAddressInput;
  AuthPayload: ResolverTypeWrapper<Omit<GqlAuthPayload, 'account'> & { account: GqlResolversTypes['Account'] }>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  Author: ResolverTypeWrapper<AuthorRow>;
  AuthorConnection: ResolverTypeWrapper<Omit<GqlAuthorConnection, 'edges'> & { edges: Array<GqlResolversTypes['AuthorEdge']> }>;
  AuthorEdge: ResolverTypeWrapper<Omit<GqlAuthorEdge, 'node'> & { node: GqlResolversTypes['Author'] }>;
  AuthorRole: GqlAuthorRole;
  Book: ResolverTypeWrapper<BookRow>;
  BookAuthor: ResolverTypeWrapper<BookAuthorLink>;
  BookAuthorInput: GqlBookAuthorInput;
  BookConnection: ResolverTypeWrapper<Omit<GqlBookConnection, 'edges'> & { edges: Array<GqlResolversTypes['BookEdge']> }>;
  BookEdge: ResolverTypeWrapper<Omit<GqlBookEdge, 'node'> & { node: GqlResolversTypes['Book'] }>;
  BookFilterInput: GqlBookFilterInput;
  BorrowBookInput: GqlBorrowBookInput;
  Copy: ResolverTypeWrapper<Omit<GqlCopy, 'book'> & { book: GqlResolversTypes['Book'] }>;
  CopyCondition: GqlCopyCondition;
  CopyConnection: ResolverTypeWrapper<Omit<GqlCopyConnection, 'edges'> & { edges: Array<GqlResolversTypes['CopyEdge']> }>;
  CopyEdge: ResolverTypeWrapper<Omit<GqlCopyEdge, 'node'> & { node: GqlResolversTypes['Copy'] }>;
  CopyFilterInput: GqlCopyFilterInput;
  CopyStatus: GqlCopyStatus;
  CreateAuthorInput: GqlCreateAuthorInput;
  CreateBookInput: GqlCreateBookInput;
  CreateGenreInput: GqlCreateGenreInput;
  CreatePublisherInput: GqlCreatePublisherInput;
  DateTime: ResolverTypeWrapper<Scalars['DateTime']['output']>;
  EmailAddress: ResolverTypeWrapper<Scalars['EmailAddress']['output']>;
  FileAsset: ResolverTypeWrapper<FileAssetReference>;
  FileConnection: ResolverTypeWrapper<Omit<GqlFileConnection, 'edges'> & { edges: Array<GqlResolversTypes['FileEdge']> }>;
  FileEdge: ResolverTypeWrapper<Omit<GqlFileEdge, 'node'> & { node: GqlResolversTypes['FileAsset'] }>;
  FileFilterInput: GqlFileFilterInput;
  FilePurpose: GqlFilePurpose;
  FileStatus: GqlFileStatus;
  Fine: ResolverTypeWrapper<Omit<GqlFine, 'loan' | 'member'> & { loan: GqlResolversTypes['Loan'], member: GqlResolversTypes['Member'] }>;
  FineConnection: ResolverTypeWrapper<Omit<GqlFineConnection, 'edges'> & { edges: Array<GqlResolversTypes['FineEdge']> }>;
  FineEdge: ResolverTypeWrapper<Omit<GqlFineEdge, 'node'> & { node: GqlResolversTypes['Fine'] }>;
  FineFilterInput: GqlFineFilterInput;
  FineReason: GqlFineReason;
  FineStatus: GqlFineStatus;
  Genre: ResolverTypeWrapper<GenreRow>;
  Hold: ResolverTypeWrapper<Omit<GqlHold, 'book' | 'member'> & { book: GqlResolversTypes['Book'], member: GqlResolversTypes['Member'] }>;
  HoldConnection: ResolverTypeWrapper<Omit<GqlHoldConnection, 'edges'> & { edges: Array<GqlResolversTypes['HoldEdge']> }>;
  HoldEdge: ResolverTypeWrapper<Omit<GqlHoldEdge, 'node'> & { node: GqlResolversTypes['Hold'] }>;
  HoldFilterInput: GqlHoldFilterInput;
  HoldStatus: GqlHoldStatus;
  JSON: ResolverTypeWrapper<Scalars['JSON']['output']>;
  Loan: ResolverTypeWrapper<Omit<GqlLoan, 'book' | 'copy' | 'member'> & { book: GqlResolversTypes['Book'], copy: GqlResolversTypes['Copy'], member: GqlResolversTypes['Member'] }>;
  LoanConnection: ResolverTypeWrapper<Omit<GqlLoanConnection, 'edges'> & { edges: Array<GqlResolversTypes['LoanEdge']> }>;
  LoanEdge: ResolverTypeWrapper<Omit<GqlLoanEdge, 'node'> & { node: GqlResolversTypes['Loan'] }>;
  LoanFilterInput: GqlLoanFilterInput;
  LoanStatus: GqlLoanStatus;
  LoginInput: GqlLoginInput;
  Member: ResolverTypeWrapper<Omit<GqlMember, 'account' | 'fines' | 'holds' | 'loans'> & { account: GqlResolversTypes['Account'], fines: GqlResolversTypes['FineConnection'], holds: GqlResolversTypes['HoldConnection'], loans: GqlResolversTypes['LoanConnection'] }>;
  MemberConnection: ResolverTypeWrapper<Omit<GqlMemberConnection, 'edges'> & { edges: Array<GqlResolversTypes['MemberEdge']> }>;
  MemberEdge: ResolverTypeWrapper<Omit<GqlMemberEdge, 'node'> & { node: GqlResolversTypes['Member'] }>;
  MembershipTier: GqlMembershipTier;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Notification: ResolverTypeWrapper<GqlNotification>;
  NotificationChannel: GqlNotificationChannel;
  NotificationConnection: ResolverTypeWrapper<GqlNotificationConnection>;
  NotificationEdge: ResolverTypeWrapper<GqlNotificationEdge>;
  NotificationFilterInput: GqlNotificationFilterInput;
  NotificationPreferences: ResolverTypeWrapper<GqlNotificationPreferences>;
  NotificationPreferencesInput: GqlNotificationPreferencesInput;
  NotificationStatus: GqlNotificationStatus;
  PageInfo: ResolverTypeWrapper<GqlPageInfo>;
  Publisher: ResolverTypeWrapper<PublisherRow>;
  PublisherConnection: ResolverTypeWrapper<Omit<GqlPublisherConnection, 'edges'> & { edges: Array<GqlResolversTypes['PublisherEdge']> }>;
  PublisherEdge: ResolverTypeWrapper<Omit<GqlPublisherEdge, 'node'> & { node: GqlResolversTypes['Publisher'] }>;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  RegisterMemberInput: GqlRegisterMemberInput;
  RequestUploadInput: GqlRequestUploadInput;
  ReturnLoanInput: GqlReturnLoanInput;
  ReturnLoanPayload: ResolverTypeWrapper<Omit<GqlReturnLoanPayload, 'fine' | 'loan'> & { fine?: Maybe<GqlResolversTypes['Fine']>, loan: GqlResolversTypes['Loan'] }>;
  UpdateAuthorInput: GqlUpdateAuthorInput;
  UpdateBookInput: GqlUpdateBookInput;
  UpdateCopyInput: GqlUpdateCopyInput;
  UpdateGenreInput: GqlUpdateGenreInput;
  UpdateProfileInput: GqlUpdateProfileInput;
  UpdatePublisherInput: GqlUpdatePublisherInput;
  UploadTicket: ResolverTypeWrapper<Omit<GqlUploadTicket, 'file'> & { file: GqlResolversTypes['FileAsset'] }>;
};

/** Mapping between all available schema types and the resolvers parents */
export type GqlResolversParentTypes = {
  Account: Omit<GqlAccount, 'member'> & { member?: Maybe<GqlResolversParentTypes['Member']> };
  String: Scalars['String']['output'];
  Boolean: Scalars['Boolean']['output'];
  ID: Scalars['ID']['output'];
  AddCopyInput: GqlAddCopyInput;
  Address: GqlAddress;
  AddressInput: GqlAddressInput;
  AuthPayload: Omit<GqlAuthPayload, 'account'> & { account: GqlResolversParentTypes['Account'] };
  Int: Scalars['Int']['output'];
  Author: AuthorRow;
  AuthorConnection: Omit<GqlAuthorConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['AuthorEdge']> };
  AuthorEdge: Omit<GqlAuthorEdge, 'node'> & { node: GqlResolversParentTypes['Author'] };
  Book: BookRow;
  BookAuthor: BookAuthorLink;
  BookAuthorInput: GqlBookAuthorInput;
  BookConnection: Omit<GqlBookConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['BookEdge']> };
  BookEdge: Omit<GqlBookEdge, 'node'> & { node: GqlResolversParentTypes['Book'] };
  BookFilterInput: GqlBookFilterInput;
  BorrowBookInput: GqlBorrowBookInput;
  Copy: Omit<GqlCopy, 'book'> & { book: GqlResolversParentTypes['Book'] };
  CopyConnection: Omit<GqlCopyConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['CopyEdge']> };
  CopyEdge: Omit<GqlCopyEdge, 'node'> & { node: GqlResolversParentTypes['Copy'] };
  CopyFilterInput: GqlCopyFilterInput;
  CreateAuthorInput: GqlCreateAuthorInput;
  CreateBookInput: GqlCreateBookInput;
  CreateGenreInput: GqlCreateGenreInput;
  CreatePublisherInput: GqlCreatePublisherInput;
  DateTime: Scalars['DateTime']['output'];
  EmailAddress: Scalars['EmailAddress']['output'];
  FileAsset: FileAssetReference;
  FileConnection: Omit<GqlFileConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['FileEdge']> };
  FileEdge: Omit<GqlFileEdge, 'node'> & { node: GqlResolversParentTypes['FileAsset'] };
  FileFilterInput: GqlFileFilterInput;
  Fine: Omit<GqlFine, 'loan' | 'member'> & { loan: GqlResolversParentTypes['Loan'], member: GqlResolversParentTypes['Member'] };
  FineConnection: Omit<GqlFineConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['FineEdge']> };
  FineEdge: Omit<GqlFineEdge, 'node'> & { node: GqlResolversParentTypes['Fine'] };
  FineFilterInput: GqlFineFilterInput;
  Genre: GenreRow;
  Hold: Omit<GqlHold, 'book' | 'member'> & { book: GqlResolversParentTypes['Book'], member: GqlResolversParentTypes['Member'] };
  HoldConnection: Omit<GqlHoldConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['HoldEdge']> };
  HoldEdge: Omit<GqlHoldEdge, 'node'> & { node: GqlResolversParentTypes['Hold'] };
  HoldFilterInput: GqlHoldFilterInput;
  JSON: Scalars['JSON']['output'];
  Loan: Omit<GqlLoan, 'book' | 'copy' | 'member'> & { book: GqlResolversParentTypes['Book'], copy: GqlResolversParentTypes['Copy'], member: GqlResolversParentTypes['Member'] };
  LoanConnection: Omit<GqlLoanConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['LoanEdge']> };
  LoanEdge: Omit<GqlLoanEdge, 'node'> & { node: GqlResolversParentTypes['Loan'] };
  LoanFilterInput: GqlLoanFilterInput;
  LoginInput: GqlLoginInput;
  Member: Omit<GqlMember, 'account' | 'fines' | 'holds' | 'loans'> & { account: GqlResolversParentTypes['Account'], fines: GqlResolversParentTypes['FineConnection'], holds: GqlResolversParentTypes['HoldConnection'], loans: GqlResolversParentTypes['LoanConnection'] };
  MemberConnection: Omit<GqlMemberConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['MemberEdge']> };
  MemberEdge: Omit<GqlMemberEdge, 'node'> & { node: GqlResolversParentTypes['Member'] };
  Mutation: Record<PropertyKey, never>;
  Notification: GqlNotification;
  NotificationConnection: GqlNotificationConnection;
  NotificationEdge: GqlNotificationEdge;
  NotificationFilterInput: GqlNotificationFilterInput;
  NotificationPreferences: GqlNotificationPreferences;
  NotificationPreferencesInput: GqlNotificationPreferencesInput;
  PageInfo: GqlPageInfo;
  Publisher: PublisherRow;
  PublisherConnection: Omit<GqlPublisherConnection, 'edges'> & { edges: Array<GqlResolversParentTypes['PublisherEdge']> };
  PublisherEdge: Omit<GqlPublisherEdge, 'node'> & { node: GqlResolversParentTypes['Publisher'] };
  Query: Record<PropertyKey, never>;
  RegisterMemberInput: GqlRegisterMemberInput;
  RequestUploadInput: GqlRequestUploadInput;
  ReturnLoanInput: GqlReturnLoanInput;
  ReturnLoanPayload: Omit<GqlReturnLoanPayload, 'fine' | 'loan'> & { fine?: Maybe<GqlResolversParentTypes['Fine']>, loan: GqlResolversParentTypes['Loan'] };
  UpdateAuthorInput: GqlUpdateAuthorInput;
  UpdateBookInput: GqlUpdateBookInput;
  UpdateCopyInput: GqlUpdateCopyInput;
  UpdateGenreInput: GqlUpdateGenreInput;
  UpdateProfileInput: GqlUpdateProfileInput;
  UpdatePublisherInput: GqlUpdatePublisherInput;
  UploadTicket: Omit<GqlUploadTicket, 'file'> & { file: GqlResolversParentTypes['FileAsset'] };
};

export type GqlDeferDirectiveArgs = {
  if?: Scalars['Boolean']['input'];
  label?: Maybe<Scalars['String']['input']>;
};

export type GqlDeferDirectiveResolver<Result, Parent, ContextType = CatalogContext, Args = GqlDeferDirectiveArgs> = DirectiveResolverFn<Result, Parent, ContextType, Args>;

export type GqlAccountResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Account'] = GqlResolversParentTypes['Account']> = {
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  displayName?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  email?: Resolver<GqlResolversTypes['EmailAddress'], ParentType, ContextType>;
  emailVerified?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  member?: Resolver<Maybe<GqlResolversTypes['Member']>, ParentType, ContextType>;
  role?: Resolver<GqlResolversTypes['AccountRole'], ParentType, ContextType>;
  status?: Resolver<GqlResolversTypes['AccountStatus'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlAddressResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Address'] = GqlResolversParentTypes['Address']> = {
  city?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  country?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  line1?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  line2?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  postalCode?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  region?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
};

export type GqlAuthPayloadResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['AuthPayload'] = GqlResolversParentTypes['AuthPayload']> = {
  accessToken?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  account?: Resolver<GqlResolversTypes['Account'], ParentType, ContextType>;
  expiresIn?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  refreshToken?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
};

export type GqlAuthorResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Author'] = GqlResolversParentTypes['Author'], FederationReferenceType extends GqlFederationReferenceTypes['Author'] = GqlFederationReferenceTypes['Author']> = {
  __resolveReference?: ReferenceResolver<Maybe<GqlResolversTypes['Author']> | FederationReferenceType, FederationReferenceType, ContextType>;
  bio?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  birthYear?: Resolver<Maybe<GqlResolversTypes['Int']>, ParentType, ContextType>;
  books?: Resolver<Array<GqlResolversTypes['Book']>, ParentType, ContextType, RequireFields<GqlAuthorBooksArgs, 'first'>>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  nationality?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlAuthorConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['AuthorConnection'] = GqlResolversParentTypes['AuthorConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['AuthorEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlAuthorEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['AuthorEdge'] = GqlResolversParentTypes['AuthorEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Author'], ParentType, ContextType>;
};

export type GqlBookResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Book'] = GqlResolversParentTypes['Book'], FederationReferenceType extends GqlFederationReferenceTypes['Book'] = GqlFederationReferenceTypes['Book']> = {
  __resolveReference?: ReferenceResolver<Maybe<GqlResolversTypes['Book']> | FederationReferenceType, FederationReferenceType, ContextType>;
  activeHoldCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  authors?: Resolver<Array<GqlResolversTypes['BookAuthor']>, ParentType, ContextType>;
  availableCopyCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  copies?: Resolver<Array<GqlResolversTypes['Copy']>, ParentType, ContextType>;
  cover?: Resolver<Maybe<GqlResolversTypes['FileAsset']>, ParentType, ContextType>;
  coverFileId?: Resolver<Maybe<GqlResolversTypes['ID']>, ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  description?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  genres?: Resolver<Array<GqlResolversTypes['Genre']>, ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  isbn13?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  language?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  onLoanCopyCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  pageCount?: Resolver<Maybe<GqlResolversTypes['Int']>, ParentType, ContextType>;
  publishedYear?: Resolver<Maybe<GqlResolversTypes['Int']>, ParentType, ContextType>;
  publisher?: Resolver<Maybe<GqlResolversTypes['Publisher']>, ParentType, ContextType>;
  subtitle?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  title?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  totalCopyCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlBookAuthorResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['BookAuthor'] = GqlResolversParentTypes['BookAuthor']> = {
  author?: Resolver<GqlResolversTypes['Author'], ParentType, ContextType>;
  role?: Resolver<GqlResolversTypes['AuthorRole'], ParentType, ContextType>;
};

export type GqlBookConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['BookConnection'] = GqlResolversParentTypes['BookConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['BookEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlBookEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['BookEdge'] = GqlResolversParentTypes['BookEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Book'], ParentType, ContextType>;
};

export type GqlCopyResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Copy'] = GqlResolversParentTypes['Copy']> = {
  acquiredAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  barcode?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  book?: Resolver<GqlResolversTypes['Book'], ParentType, ContextType>;
  bookId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  condition?: Resolver<GqlResolversTypes['CopyCondition'], ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  notes?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<GqlResolversTypes['CopyStatus'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlCopyConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['CopyConnection'] = GqlResolversParentTypes['CopyConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['CopyEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlCopyEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['CopyEdge'] = GqlResolversParentTypes['CopyEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Copy'], ParentType, ContextType>;
};

export interface GqlDateTimeScalarConfig extends GraphQLScalarTypeConfig<GqlResolversTypes['DateTime'], any> {
  name: 'DateTime';
}

export interface GqlEmailAddressScalarConfig extends GraphQLScalarTypeConfig<GqlResolversTypes['EmailAddress'], any> {
  name: 'EmailAddress';
}

export type GqlFileAssetResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['FileAsset'] = GqlResolversParentTypes['FileAsset']> = {
  contentType?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  declaredSizeBytes?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  downloadUrl?: Resolver<GqlResolversTypes['String'], ParentType, ContextType, Partial<GqlFileAssetDownloadUrlArgs>>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  originalName?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  ownerAccountId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  purpose?: Resolver<GqlResolversTypes['FilePurpose'], ParentType, ContextType>;
  sizeBytes?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  status?: Resolver<GqlResolversTypes['FileStatus'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  uploadedAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  url?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
};

export type GqlFileConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['FileConnection'] = GqlResolversParentTypes['FileConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['FileEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlFileEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['FileEdge'] = GqlResolversParentTypes['FileEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['FileAsset'], ParentType, ContextType>;
};

export type GqlFineResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Fine'] = GqlResolversParentTypes['Fine']> = {
  amountCents?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  assessedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  loan?: Resolver<GqlResolversTypes['Loan'], ParentType, ContextType>;
  loanId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  member?: Resolver<GqlResolversTypes['Member'], ParentType, ContextType>;
  memberId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  notes?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  paidAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  reason?: Resolver<GqlResolversTypes['FineReason'], ParentType, ContextType>;
  status?: Resolver<GqlResolversTypes['FineStatus'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  waivedAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
};

export type GqlFineConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['FineConnection'] = GqlResolversParentTypes['FineConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['FineEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlFineEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['FineEdge'] = GqlResolversParentTypes['FineEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Fine'], ParentType, ContextType>;
};

export type GqlGenreResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Genre'] = GqlResolversParentTypes['Genre'], FederationReferenceType extends GqlFederationReferenceTypes['Genre'] = GqlFederationReferenceTypes['Genre']> = {
  __resolveReference?: ReferenceResolver<Maybe<GqlResolversTypes['Genre']> | FederationReferenceType, FederationReferenceType, ContextType>;
  books?: Resolver<Array<GqlResolversTypes['Book']>, ParentType, ContextType, RequireFields<GqlGenreBooksArgs, 'first'>>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  description?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  slug?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlHoldResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Hold'] = GqlResolversParentTypes['Hold']> = {
  book?: Resolver<GqlResolversTypes['Book'], ParentType, ContextType>;
  bookId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  cancelledAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  expiresAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  fulfilledAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  member?: Resolver<GqlResolversTypes['Member'], ParentType, ContextType>;
  memberId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  notifiedAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  placedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  position?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  reservedCopyId?: Resolver<Maybe<GqlResolversTypes['ID']>, ParentType, ContextType>;
  status?: Resolver<GqlResolversTypes['HoldStatus'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlHoldConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['HoldConnection'] = GqlResolversParentTypes['HoldConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['HoldEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlHoldEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['HoldEdge'] = GqlResolversParentTypes['HoldEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Hold'], ParentType, ContextType>;
};

export interface GqlJsonScalarConfig extends GraphQLScalarTypeConfig<GqlResolversTypes['JSON'], any> {
  name: 'JSON';
}

export type GqlLoanResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Loan'] = GqlResolversParentTypes['Loan']> = {
  book?: Resolver<GqlResolversTypes['Book'], ParentType, ContextType>;
  bookId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  borrowedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  copy?: Resolver<GqlResolversTypes['Copy'], ParentType, ContextType>;
  copyId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  daysRemaining?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  dueAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  isOverdue?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  member?: Resolver<GqlResolversTypes['Member'], ParentType, ContextType>;
  memberId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  renewedCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  returnedAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  status?: Resolver<GqlResolversTypes['LoanStatus'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlLoanConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['LoanConnection'] = GqlResolversParentTypes['LoanConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['LoanEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlLoanEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['LoanEdge'] = GqlResolversParentTypes['LoanEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Loan'], ParentType, ContextType>;
};

export type GqlMemberResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Member'] = GqlResolversParentTypes['Member']> = {
  account?: Resolver<GqlResolversTypes['Account'], ParentType, ContextType>;
  activeHoldCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  activeLoanCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  address?: Resolver<Maybe<GqlResolversTypes['Address']>, ParentType, ContextType>;
  canBorrow?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  fines?: Resolver<GqlResolversTypes['FineConnection'], ParentType, ContextType, Partial<GqlMemberFinesArgs>>;
  holds?: Resolver<GqlResolversTypes['HoldConnection'], ParentType, ContextType, Partial<GqlMemberHoldsArgs>>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  joinedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  loans?: Resolver<GqlResolversTypes['LoanConnection'], ParentType, ContextType, Partial<GqlMemberLoansArgs>>;
  maxActiveLoans?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  maxHolds?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  membershipNumber?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  notificationPreferences?: Resolver<GqlResolversTypes['NotificationPreferences'], ParentType, ContextType>;
  notifications?: Resolver<GqlResolversTypes['NotificationConnection'], ParentType, ContextType, Partial<GqlMemberNotificationsArgs>>;
  phone?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  tier?: Resolver<GqlResolversTypes['MembershipTier'], ParentType, ContextType>;
  unpaidFineTotalCents?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  unreadNotificationCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlMemberConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['MemberConnection'] = GqlResolversParentTypes['MemberConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['MemberEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlMemberEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['MemberEdge'] = GqlResolversParentTypes['MemberEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Member'], ParentType, ContextType>;
};

export type GqlMutationResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Mutation'] = GqlResolversParentTypes['Mutation']> = {
  addCopy?: Resolver<GqlResolversTypes['Copy'], ParentType, ContextType, RequireFields<GqlMutationAddCopyArgs, 'input'>>;
  borrowBook?: Resolver<GqlResolversTypes['Loan'], ParentType, ContextType, RequireFields<GqlMutationBorrowBookArgs, 'input'>>;
  cancelHold?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType, RequireFields<GqlMutationCancelHoldArgs, 'holdId'>>;
  closeMyAccount?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  completeUpload?: Resolver<GqlResolversTypes['FileAsset'], ParentType, ContextType, RequireFields<GqlMutationCompleteUploadArgs, 'fileId'>>;
  createAuthor?: Resolver<GqlResolversTypes['Author'], ParentType, ContextType, RequireFields<GqlMutationCreateAuthorArgs, 'input'>>;
  createBook?: Resolver<GqlResolversTypes['Book'], ParentType, ContextType, RequireFields<GqlMutationCreateBookArgs, 'input'>>;
  createGenre?: Resolver<GqlResolversTypes['Genre'], ParentType, ContextType, RequireFields<GqlMutationCreateGenreArgs, 'input'>>;
  createPublisher?: Resolver<GqlResolversTypes['Publisher'], ParentType, ContextType, RequireFields<GqlMutationCreatePublisherArgs, 'input'>>;
  deleteBook?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType, RequireFields<GqlMutationDeleteBookArgs, 'id'>>;
  deleteCopy?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType, RequireFields<GqlMutationDeleteCopyArgs, 'id'>>;
  deleteFile?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType, RequireFields<GqlMutationDeleteFileArgs, 'fileId'>>;
  eraseAccount?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType, RequireFields<GqlMutationEraseAccountArgs, 'accountId'>>;
  login?: Resolver<GqlResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<GqlMutationLoginArgs, 'input'>>;
  logout?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType, RequireFields<GqlMutationLogoutArgs, 'refreshToken'>>;
  markAllNotificationsRead?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
  markNotificationRead?: Resolver<GqlResolversTypes['Notification'], ParentType, ContextType, RequireFields<GqlMutationMarkNotificationReadArgs, 'id'>>;
  payFine?: Resolver<GqlResolversTypes['Fine'], ParentType, ContextType, RequireFields<GqlMutationPayFineArgs, 'fineId'>>;
  placeHold?: Resolver<GqlResolversTypes['Hold'], ParentType, ContextType, RequireFields<GqlMutationPlaceHoldArgs, 'bookId'>>;
  refreshSession?: Resolver<GqlResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<GqlMutationRefreshSessionArgs, 'refreshToken'>>;
  registerMember?: Resolver<GqlResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<GqlMutationRegisterMemberArgs, 'input'>>;
  renewLoan?: Resolver<GqlResolversTypes['Loan'], ParentType, ContextType, RequireFields<GqlMutationRenewLoanArgs, 'loanId'>>;
  requestUpload?: Resolver<GqlResolversTypes['UploadTicket'], ParentType, ContextType, RequireFields<GqlMutationRequestUploadArgs, 'input'>>;
  resendEmailVerification?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  returnLoan?: Resolver<GqlResolversTypes['ReturnLoanPayload'], ParentType, ContextType, RequireFields<GqlMutationReturnLoanArgs, 'input'>>;
  setAccountStatus?: Resolver<GqlResolversTypes['Account'], ParentType, ContextType, RequireFields<GqlMutationSetAccountStatusArgs, 'accountId' | 'status'>>;
  setBookCover?: Resolver<GqlResolversTypes['Book'], ParentType, ContextType, RequireFields<GqlMutationSetBookCoverArgs, 'bookId'>>;
  setMemberLimits?: Resolver<GqlResolversTypes['Member'], ParentType, ContextType, RequireFields<GqlMutationSetMemberLimitsArgs, 'maxActiveLoans' | 'maxHolds' | 'memberId'>>;
  updateAuthor?: Resolver<GqlResolversTypes['Author'], ParentType, ContextType, RequireFields<GqlMutationUpdateAuthorArgs, 'id' | 'input'>>;
  updateBook?: Resolver<GqlResolversTypes['Book'], ParentType, ContextType, RequireFields<GqlMutationUpdateBookArgs, 'id' | 'input'>>;
  updateCopy?: Resolver<GqlResolversTypes['Copy'], ParentType, ContextType, RequireFields<GqlMutationUpdateCopyArgs, 'id' | 'input'>>;
  updateGenre?: Resolver<GqlResolversTypes['Genre'], ParentType, ContextType, RequireFields<GqlMutationUpdateGenreArgs, 'id' | 'input'>>;
  updateNotificationPreferences?: Resolver<GqlResolversTypes['NotificationPreferences'], ParentType, ContextType, RequireFields<GqlMutationUpdateNotificationPreferencesArgs, 'input'>>;
  updateProfile?: Resolver<GqlResolversTypes['Account'], ParentType, ContextType, RequireFields<GqlMutationUpdateProfileArgs, 'input'>>;
  updatePublisher?: Resolver<GqlResolversTypes['Publisher'], ParentType, ContextType, RequireFields<GqlMutationUpdatePublisherArgs, 'id' | 'input'>>;
  verifyEmail?: Resolver<GqlResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<GqlMutationVerifyEmailArgs, 'token'>>;
  waiveFine?: Resolver<GqlResolversTypes['Fine'], ParentType, ContextType, RequireFields<GqlMutationWaiveFineArgs, 'fineId'>>;
};

export type GqlNotificationResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Notification'] = GqlResolversParentTypes['Notification']> = {
  body?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  channel?: Resolver<GqlResolversTypes['NotificationChannel'], ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  data?: Resolver<Maybe<GqlResolversTypes['JSON']>, ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  readAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  recipientAccountId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  sentAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
  status?: Resolver<GqlResolversTypes['NotificationStatus'], ParentType, ContextType>;
  title?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  type?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
};

export type GqlNotificationConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['NotificationConnection'] = GqlResolversParentTypes['NotificationConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['NotificationEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlNotificationEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['NotificationEdge'] = GqlResolversParentTypes['NotificationEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Notification'], ParentType, ContextType>;
};

export type GqlNotificationPreferencesResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['NotificationPreferences'] = GqlResolversParentTypes['NotificationPreferences']> = {
  emailEnabled?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  fineAlerts?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  holdAlerts?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  loanReminders?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  memberId?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  updatedAt?: Resolver<Maybe<GqlResolversTypes['DateTime']>, ParentType, ContextType>;
};

export type GqlPageInfoResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['PageInfo'] = GqlResolversParentTypes['PageInfo']> = {
  endCursor?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  hasNextPage?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  hasPreviousPage?: Resolver<GqlResolversTypes['Boolean'], ParentType, ContextType>;
  startCursor?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
};

export type GqlPublisherResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Publisher'] = GqlResolversParentTypes['Publisher'], FederationReferenceType extends GqlFederationReferenceTypes['Publisher'] = GqlFederationReferenceTypes['Publisher']> = {
  __resolveReference?: ReferenceResolver<Maybe<GqlResolversTypes['Publisher']> | FederationReferenceType, FederationReferenceType, ContextType>;
  books?: Resolver<Array<GqlResolversTypes['Book']>, ParentType, ContextType, RequireFields<GqlPublisherBooksArgs, 'first'>>;
  country?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<GqlResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  updatedAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  website?: Resolver<Maybe<GqlResolversTypes['String']>, ParentType, ContextType>;
};

export type GqlPublisherConnectionResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['PublisherConnection'] = GqlResolversParentTypes['PublisherConnection']> = {
  edges?: Resolver<Array<GqlResolversTypes['PublisherEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<GqlResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<GqlResolversTypes['Int'], ParentType, ContextType>;
};

export type GqlPublisherEdgeResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['PublisherEdge'] = GqlResolversParentTypes['PublisherEdge']> = {
  cursor?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<GqlResolversTypes['Publisher'], ParentType, ContextType>;
};

export type GqlQueryResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['Query'] = GqlResolversParentTypes['Query']> = {
  account?: Resolver<Maybe<GqlResolversTypes['Account']>, ParentType, ContextType, RequireFields<GqlQueryAccountArgs, 'id'>>;
  author?: Resolver<Maybe<GqlResolversTypes['Author']>, ParentType, ContextType, RequireFields<GqlQueryAuthorArgs, 'id'>>;
  authors?: Resolver<GqlResolversTypes['AuthorConnection'], ParentType, ContextType, Partial<GqlQueryAuthorsArgs>>;
  book?: Resolver<Maybe<GqlResolversTypes['Book']>, ParentType, ContextType, RequireFields<GqlQueryBookArgs, 'id'>>;
  bookByIsbn?: Resolver<Maybe<GqlResolversTypes['Book']>, ParentType, ContextType, RequireFields<GqlQueryBookByIsbnArgs, 'isbn13'>>;
  books?: Resolver<GqlResolversTypes['BookConnection'], ParentType, ContextType, Partial<GqlQueryBooksArgs>>;
  copies?: Resolver<GqlResolversTypes['CopyConnection'], ParentType, ContextType, Partial<GqlQueryCopiesArgs>>;
  copy?: Resolver<Maybe<GqlResolversTypes['Copy']>, ParentType, ContextType, RequireFields<GqlQueryCopyArgs, 'id'>>;
  copyByBarcode?: Resolver<Maybe<GqlResolversTypes['Copy']>, ParentType, ContextType, RequireFields<GqlQueryCopyByBarcodeArgs, 'barcode'>>;
  file?: Resolver<Maybe<GqlResolversTypes['FileAsset']>, ParentType, ContextType, RequireFields<GqlQueryFileArgs, 'id'>>;
  files?: Resolver<GqlResolversTypes['FileConnection'], ParentType, ContextType, Partial<GqlQueryFilesArgs>>;
  fine?: Resolver<Maybe<GqlResolversTypes['Fine']>, ParentType, ContextType, RequireFields<GqlQueryFineArgs, 'id'>>;
  fines?: Resolver<GqlResolversTypes['FineConnection'], ParentType, ContextType, Partial<GqlQueryFinesArgs>>;
  genre?: Resolver<Maybe<GqlResolversTypes['Genre']>, ParentType, ContextType, RequireFields<GqlQueryGenreArgs, 'id'>>;
  genreBySlug?: Resolver<Maybe<GqlResolversTypes['Genre']>, ParentType, ContextType, RequireFields<GqlQueryGenreBySlugArgs, 'slug'>>;
  genres?: Resolver<Array<GqlResolversTypes['Genre']>, ParentType, ContextType>;
  hold?: Resolver<Maybe<GqlResolversTypes['Hold']>, ParentType, ContextType, RequireFields<GqlQueryHoldArgs, 'id'>>;
  holds?: Resolver<GqlResolversTypes['HoldConnection'], ParentType, ContextType, Partial<GqlQueryHoldsArgs>>;
  loan?: Resolver<Maybe<GqlResolversTypes['Loan']>, ParentType, ContextType, RequireFields<GqlQueryLoanArgs, 'id'>>;
  loans?: Resolver<GqlResolversTypes['LoanConnection'], ParentType, ContextType, Partial<GqlQueryLoansArgs>>;
  me?: Resolver<Maybe<GqlResolversTypes['Account']>, ParentType, ContextType>;
  member?: Resolver<Maybe<GqlResolversTypes['Member']>, ParentType, ContextType, RequireFields<GqlQueryMemberArgs, 'id'>>;
  members?: Resolver<GqlResolversTypes['MemberConnection'], ParentType, ContextType, Partial<GqlQueryMembersArgs>>;
  myFiles?: Resolver<GqlResolversTypes['FileConnection'], ParentType, ContextType, Partial<GqlQueryMyFilesArgs>>;
  myFines?: Resolver<GqlResolversTypes['FineConnection'], ParentType, ContextType, Partial<GqlQueryMyFinesArgs>>;
  myHolds?: Resolver<GqlResolversTypes['HoldConnection'], ParentType, ContextType, Partial<GqlQueryMyHoldsArgs>>;
  myLoans?: Resolver<GqlResolversTypes['LoanConnection'], ParentType, ContextType, Partial<GqlQueryMyLoansArgs>>;
  myNotifications?: Resolver<GqlResolversTypes['NotificationConnection'], ParentType, ContextType, Partial<GqlQueryMyNotificationsArgs>>;
  notification?: Resolver<Maybe<GqlResolversTypes['Notification']>, ParentType, ContextType, RequireFields<GqlQueryNotificationArgs, 'id'>>;
  notificationPreferences?: Resolver<GqlResolversTypes['NotificationPreferences'], ParentType, ContextType>;
  notifications?: Resolver<GqlResolversTypes['NotificationConnection'], ParentType, ContextType, Partial<GqlQueryNotificationsArgs>>;
  publisher?: Resolver<Maybe<GqlResolversTypes['Publisher']>, ParentType, ContextType, RequireFields<GqlQueryPublisherArgs, 'id'>>;
  publishers?: Resolver<GqlResolversTypes['PublisherConnection'], ParentType, ContextType, Partial<GqlQueryPublishersArgs>>;
};

export type GqlReturnLoanPayloadResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['ReturnLoanPayload'] = GqlResolversParentTypes['ReturnLoanPayload']> = {
  fine?: Resolver<Maybe<GqlResolversTypes['Fine']>, ParentType, ContextType>;
  loan?: Resolver<GqlResolversTypes['Loan'], ParentType, ContextType>;
};

export type GqlUploadTicketResolvers<ContextType = CatalogContext, ParentType extends GqlResolversParentTypes['UploadTicket'] = GqlResolversParentTypes['UploadTicket']> = {
  contentType?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
  expiresAt?: Resolver<GqlResolversTypes['DateTime'], ParentType, ContextType>;
  file?: Resolver<GqlResolversTypes['FileAsset'], ParentType, ContextType>;
  uploadUrl?: Resolver<GqlResolversTypes['String'], ParentType, ContextType>;
};

export type GqlResolvers<ContextType = CatalogContext> = {
  Account?: GqlAccountResolvers<ContextType>;
  Address?: GqlAddressResolvers<ContextType>;
  AuthPayload?: GqlAuthPayloadResolvers<ContextType>;
  Author?: GqlAuthorResolvers<ContextType>;
  AuthorConnection?: GqlAuthorConnectionResolvers<ContextType>;
  AuthorEdge?: GqlAuthorEdgeResolvers<ContextType>;
  Book?: GqlBookResolvers<ContextType>;
  BookAuthor?: GqlBookAuthorResolvers<ContextType>;
  BookConnection?: GqlBookConnectionResolvers<ContextType>;
  BookEdge?: GqlBookEdgeResolvers<ContextType>;
  Copy?: GqlCopyResolvers<ContextType>;
  CopyConnection?: GqlCopyConnectionResolvers<ContextType>;
  CopyEdge?: GqlCopyEdgeResolvers<ContextType>;
  DateTime?: GraphQLScalarType;
  EmailAddress?: GraphQLScalarType;
  FileAsset?: GqlFileAssetResolvers<ContextType>;
  FileConnection?: GqlFileConnectionResolvers<ContextType>;
  FileEdge?: GqlFileEdgeResolvers<ContextType>;
  Fine?: GqlFineResolvers<ContextType>;
  FineConnection?: GqlFineConnectionResolvers<ContextType>;
  FineEdge?: GqlFineEdgeResolvers<ContextType>;
  Genre?: GqlGenreResolvers<ContextType>;
  Hold?: GqlHoldResolvers<ContextType>;
  HoldConnection?: GqlHoldConnectionResolvers<ContextType>;
  HoldEdge?: GqlHoldEdgeResolvers<ContextType>;
  JSON?: GraphQLScalarType;
  Loan?: GqlLoanResolvers<ContextType>;
  LoanConnection?: GqlLoanConnectionResolvers<ContextType>;
  LoanEdge?: GqlLoanEdgeResolvers<ContextType>;
  Member?: GqlMemberResolvers<ContextType>;
  MemberConnection?: GqlMemberConnectionResolvers<ContextType>;
  MemberEdge?: GqlMemberEdgeResolvers<ContextType>;
  Mutation?: GqlMutationResolvers<ContextType>;
  Notification?: GqlNotificationResolvers<ContextType>;
  NotificationConnection?: GqlNotificationConnectionResolvers<ContextType>;
  NotificationEdge?: GqlNotificationEdgeResolvers<ContextType>;
  NotificationPreferences?: GqlNotificationPreferencesResolvers<ContextType>;
  PageInfo?: GqlPageInfoResolvers<ContextType>;
  Publisher?: GqlPublisherResolvers<ContextType>;
  PublisherConnection?: GqlPublisherConnectionResolvers<ContextType>;
  PublisherEdge?: GqlPublisherEdgeResolvers<ContextType>;
  Query?: GqlQueryResolvers<ContextType>;
  ReturnLoanPayload?: GqlReturnLoanPayloadResolvers<ContextType>;
  UploadTicket?: GqlUploadTicketResolvers<ContextType>;
};

export type GqlDirectiveResolvers<ContextType = CatalogContext> = {
  defer?: GqlDeferDirectiveResolver<any, any, ContextType>;
};

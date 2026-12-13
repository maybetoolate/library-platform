/**
 * Members subgraph SDL.
 */
export const membersTypeDefs = /* GraphQL */ `
  enum AccountRole {
    MEMBER
    LIBRARIAN
    ADMIN
    SERVICE
  }

  enum AccountStatus {
    ACTIVE
    SUSPENDED
    CLOSED
  }

  enum MembershipTier {
    BASIC
    STUDENT
    PREMIUM
  }

  type Account @key(fields: "id") {
    id: ID!
    email: EmailAddress!
    displayName: String!
    role: AccountRole!
    status: AccountStatus!
    emailVerified: Boolean!
    "Present for library members; staff accounts have no member profile."
    member: Member
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type Member @key(fields: "id") {
    id: ID!
    membershipNumber: String!
    tier: MembershipTier!
    joinedAt: DateTime!
    phone: String
    address: Address
    maxActiveLoans: Int!
    maxHolds: Int!
    account: Account!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type Address {
    line1: String
    line2: String
    city: String
    region: String
    postalCode: String
    country: String
  }

  input AddressInput {
    line1: String
    line2: String
    city: String
    region: String
    postalCode: String
    "ISO 3166-1 alpha-2 country code."
    country: String
  }

  type AuthPayload {
    accessToken: String!
    refreshToken: String!
    "Access token lifetime in seconds."
    expiresIn: Int!
    account: Account!
  }

  input RegisterMemberInput {
    email: EmailAddress!
    password: String!
    displayName: String!
    tier: MembershipTier = BASIC
    phone: String
    address: AddressInput
    "Cloudflare Turnstile token; required when CAPTCHA is configured."
    captchaToken: String
  }

  input LoginInput {
    email: EmailAddress!
    password: String!
  }

  input UpdateProfileInput {
    displayName: String
    phone: String
    address: AddressInput
  }

  type MemberPageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type MemberEdge {
    cursor: String!
    node: Member!
  }

  type MemberConnection {
    edges: [MemberEdge!]!
    pageInfo: MemberPageInfo!
    totalCount: Int!
  }

  extend type Query {
    "The authenticated account."
    me: Account
    account(id: ID!): Account
    member(id: ID!): Member
    "Staff directory search (librarian/admin only)."
    members(first: Int, after: String, search: String, status: AccountStatus): MemberConnection!
  }

  extend type Mutation {
    registerMember(input: RegisterMemberInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    "Rotates the refresh token and returns a fresh token pair."
    refreshSession(refreshToken: String!): AuthPayload!
    logout(refreshToken: String!): Boolean!
    "Redeems an emailed verification token and returns a fresh token pair."
    verifyEmail(token: String!): AuthPayload!
    resendEmailVerification: Boolean!
    "Irreversibly anonymizes the authenticated account (GDPR erasure)."
    closeMyAccount: Boolean!
    "Irreversibly anonymizes an account (administrators only)."
    eraseAccount(accountId: ID!): Boolean!
    updateProfile(input: UpdateProfileInput!): Account!
    setAccountStatus(accountId: ID!, status: AccountStatus!, reason: String): Account!
    setMemberLimits(memberId: ID!, maxActiveLoans: Int!, maxHolds: Int!): Member!
  }
`;

# Frontend API guide

Everything a browser or mobile client needs to use the Library Platform API:
authentication, error handling, pagination, uploads, and the authorization rules
for each area. The machine-readable schema is committed at
[`schema.graphql`](./schema.graphql); use it for code generation and editor
autocomplete.

- **Endpoint:** `POST /graphql` on the edge (development:
  <http://localhost:8080/graphql>)
- **Protocol:** GraphQL over HTTP, JSON request bodies
- **Playground:** <http://localhost:8080/graphql> in the browser when
  `GRAPHQL_SANDBOX=true` (development only)
- **Schema artifact:** [`docs/api/schema.graphql`](./schema.graphql), regenerate
  with `pnpm docs:schema`
- **Health checks:** `GET /healthz` (edge) and `GET /readyz` (edge → router →
  schema)

Only `POST` is used. Every request must send
`Content-Type: application/json`:

```json
{ "query": "...", "variables": { "id": "..." }, "operationName": "BookDetail" }
```

## Authentication

Access tokens are short-lived JWTs (15 minutes by default). Refresh tokens are
opaque, single-use, and stored in `httpOnly` cookies only if your own backend
handles them; this API returns them in the JSON payload, so **the client is
responsible for storing them safely** (in-memory for access tokens, a secure
store for refresh tokens). Never put them in `localStorage` on a shared origin.

Send the access token on every authenticated operation:

```http
Authorization: Bearer <accessToken>
```

Public catalog reads (`books`, `book`, `authors`, `genres`, `publishers`) work
without a token. Everything else requires one.

### Register

```graphql
mutation Register {
  registerMember(
    input: {
      email: "reader@example.com"
      password: "correct horse battery staple"
      displayName: "Ada Reader"
      captchaToken: "<turnstile token, only if CAPTCHA is enabled>"
    }
  ) {
    accessToken
    refreshToken
    expiresIn
    account {
      id
      email
      role
      status
      emailVerified
    }
  }
}
```

Passwords are 10–200 characters and must contain at least one letter and one
number. `RegisterMemberInput.tier` is accepted for schema compatibility but
ignored: self-registration always starts on `BASIC`, and clients cannot change a
member's tier.

Registration returns a usable token pair, but the account starts with
`emailVerified: false`. Unverified members can read their profile and resend the
verification email, but **cannot borrow, place holds, renew loans, or upload
files**. Show a persistent "verify your email" banner and link.

The verification email points at `PUBLIC_APP_URL/verify-email?token=...`. The
frontend collects the token and calls:

```graphql
mutation VerifyEmail($token: String!) {
  verifyEmail(token: $token) {
    accessToken
    refreshToken
    expiresIn
  }
}
```

`verifyEmail` returns a fresh token pair with `emailVerified: true`; replace the
stored tokens. Verification links are single-use and expire after 24 hours by
default. To resend (authenticated, 60-second cooldown):

```graphql
mutation ResendVerification {
  resendEmailVerification
}
```

The mutation is idempotent: it also returns `true` when the account is already
verified or a resend was rate-limited, so the UI should show a generic "check
your inbox" message rather than leaking account state.

### Log in

```graphql
mutation Login($email: EmailAddress!, $password: String!) {
  login(input: { email: $email, password: $password }) {
    accessToken
    refreshToken
    expiresIn
    account {
      id
      email
      displayName
      role
      status
      emailVerified
      member {
        id
        membershipNumber
        tier
      }
    }
  }
}
```

Repeated failures against one account return `RATE_LIMITED` (5 failures per 15
minutes by default) even for the correct password. Handle `RATE_LIMITED` by
disabling the form for a while; do not retry aggressively, and do not tell the
user whether the email exists.

Suspended and closed accounts return `FORBIDDEN`.

### Refresh, logout, and erasure

```graphql
mutation Refresh($refreshToken: String!) {
  refreshSession(refreshToken: $refreshToken) {
    accessToken
    refreshToken
    expiresIn
  }
}

mutation Logout($refreshToken: String!) {
  logout(refreshToken: $refreshToken)
}

mutation CloseMyAccount {
  closeMyAccount
}
```

- `refreshSession` **rotates** the refresh token: the old token is revoked, so
  store the new one atomically. A retry with the old token fails.
- Refresh tokens live 7 days by default; refresh proactively (for example when
  an access token is rejected with `UNAUTHENTICATED`, or a minute before
  `expiresIn` elapses).
- `closeMyAccount` irreversibly anonymizes the account (email, display name,
  password, contact details) and closes it. Treat it as a destructive action
  that requires an explicit confirmation dialog, then discard all tokens.

## Errors

Errors use the standard GraphQL envelope. Partial data can be present when only
one field fails, so check `errors` **and** `data`:

```json
{
  "data": { "book": { "title": "Dune", "copies": null } },
  "errors": [
    {
      "message": "You are not allowed to perform this action",
      "path": ["book", "copies"],
      "extensions": { "code": "FORBIDDEN" }
    }
  ]
}
```

Branch on `extensions.code`, never on the message text:

| Code                        | Meaning / UI response                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| `UNAUTHENTICATED`           | Missing/expired token. Refresh, then retry once; else redirect to login.                  |
| `FORBIDDEN`                 | Wrong role, suspended account, unverified email, or not the owner. Show the message.      |
| `BAD_USER_INPUT`            | Validation or business rule failure (invalid enum, loan limit, bad barcode). Show inline. |
| `NOT_FOUND`                 | Unknown id. Render an empty state.                                                        |
| `CONFLICT`                  | State changed (copy already loaned, overdue renewal, duplicate hold). Refresh the view.   |
| `RATE_LIMITED`              | Login throttle or edge rate limit. Back off and show a countdown.                         |
| `DEPENDENCY_UNAVAILABLE`    | A downstream service is down. Offer a retry.                                              |
| `INTERNAL_SERVER_ERROR`     | Unexpected failure; details are masked. Report the `X-Request-Id` and retry.              |
| `GRAPHQL_VALIDATION_FAILED` | Client query bug (unknown field, bad variable coercion). Fix the query; do not retry.     |

GraphQL errors normally arrive in an **HTTP 200** response; only transport
failures use another status:

- `429` — nginx rate limit. Honour `Retry-After`.
- `400` — malformed JSON body.
- `413` — request body over 2 MB.

Apollo Router also emits gateway-level codes such as `PARSING_ERROR`,
`GRAPHQL_VALIDATION_FAILED` (document rejected before execution), and
`SUBREQUEST_HTTP_ERROR` (a subgraph returned an error the gateway cannot
unwrap). The latter usually means a backend problem: retry, then surface a
generic outage message.

Unexpected failures are masked; the API never returns stack traces outside
development. Every response carries an `X-Request-Id` header mirrored in the
services' logs — include it in bug reports.

## Pagination

List queries use opaque cursor pagination. Pass `first` (page size, 1–100,
default 20) and the previous page's `pageInfo.endCursor` as `after`. There is no
offset or page-number pagination.

```graphql
query Books($first: Int, $after: String) {
  books(first: $first, after: $after) {
    totalCount
    pageInfo {
      hasNextPage
      hasPreviousPage
      startCursor
      endCursor
    }
    edges {
      cursor
      node {
        id
        title
      }
    }
  }
}
```

- `edges[].cursor` identifies the row (do not parse it).
- Fetch the next page with `after: pageInfo.endCursor`.
- `hasNextPage: false` means you are done. `totalCount` is a filtered count and
  can be expensive on large catalogs; prefer it for "N results" labels only.
- Changing filters or sort order invalidates the cursor: restart from `after:
null`.

## Authorization at a glance

Roles: `MEMBER`, `LIBRARIAN`, `ADMIN`. Internal services use a separate
`SERVICE` role that frontends never see (service tokens are rejected for
contact-detail fields and cannot be obtained through this API).

| Area                                              | Anonymous | Member             | Librarian / Admin    |
| ------------------------------------------------- | --------- | ------------------ | -------------------- |
| Catalog reads (`book`, `books`, `authors`, ...)   | ✅        | ✅                 | ✅                   |
| Catalog writes (books/authors/genres/publishers)  | ❌        | ❌                 | ✅                   |
| `me`, own profile, own member record              | ❌        | ✅                 | ✅                   |
| `account` / `member` of someone else              | ❌        | ❌ (SERVICE only)  | ✅                   |
| `members` directory                               | ❌        | ❌                 | ✅                   |
| Own loans/holds/fines (`myLoans`, ...)            | ❌        | ✅                 | ✅                   |
| Any member's loans/holds/fines (staff lists)      | ❌        | ❌                 | ✅                   |
| `borrowBook`                                      | ❌        | ✅ (verified)      | ✅ (for any member)  |
| `renewLoan`, `placeHold`, `cancelHold`            | ❌        | ✅ (own, verified) | ✅                   |
| `returnLoan` (own loan)                           | ❌        | ✅                 | ✅ (any loan)        |
| `returnLoan` by barcode, `payFine`, `waiveFine`   | ❌        | ❌                 | ✅                   |
| Copy CRUD (`addCopy`, `updateCopy`, `deleteCopy`) | ❌        | ❌                 | ✅                   |
| Uploads (`requestUpload`, `completeUpload`)       | ❌        | ✅ (verified, own) | ✅                   |
| `files` staff listing                             | ❌        | ❌                 | ✅                   |
| Own notifications and preferences                 | ❌        | ✅                 | ✅                   |
| `notifications` staff listing                     | ❌        | ❌                 | ✅                   |
| `updateProfile`, `resendEmailVerification`        | ❌        | ✅ (own)           | ✅ (own)             |
| `setAccountStatus`, `eraseAccount`                | ❌        | ❌                 | ✅ (admin for erase) |
| `setMemberLimits`                                 | ❌        | ❌                 | ✅                   |

`MEMBER` rows in this table assume a verified email wherever the mutation
touches circulation or storage. Catalog reads remain public so the storefront
works before login.

## File uploads

Uploads never pass through the API. They use a three-step, direct-to-storage
flow with short-lived presigned URLs:

1. **Request a ticket** (verified account):

   ```graphql
   mutation RequestUpload($input: RequestUploadInput!) {
     requestUpload(input: $input) {
       file {
         id
         originalName
         contentType
         sizeBytes
         status
       }
       uploadUrl
       expiresAt
       contentType
     }
   }
   ```

   ```json
   {
     "input": {
       "purpose": "AVATAR",
       "fileName": "avatar.png",
       "contentType": "image/png",
       "sizeBytes": 48123
     }
   }
   ```

2. **PUT the bytes** to `uploadUrl` with the **same `Content-Type`** and exactly
   `sizeBytes` bytes. The URL expires after 15 minutes. Do not add auth headers;
   the signature is in the URL.

3. **Complete the upload**:

   ```graphql
   mutation CompleteUpload($fileId: ID!) {
     completeUpload(fileId: $fileId) {
       id
       status
       url
     }
   }
   ```

The service verifies the object's size and magic bytes, scans it for malware,
then marks it `READY`. `completeUpload` fails if the object is missing,
oversized, of the wrong type, or infected. Deleted/rejected objects never become
readable.

Purpose limits and accepted types:

| Purpose      | Accepted `contentType`                                                               | Max size |
| ------------ | ------------------------------------------------------------------------------------ | -------- |
| `BOOK_COVER` | `image/jpeg`, `image/png`, `image/webp`, `image/avif`                                | 5 MiB    |
| `AVATAR`     | `image/jpeg`, `image/png`, `image/webp`, `image/avif`                                | 2 MiB    |
| `EBOOK`      | `application/pdf`, `application/epub+zip`                                            | 25 MiB   |
| `ATTACHMENT` | PDF, `text/plain`, `text/csv`, `application/zip`, images, `application/octet-stream` | 25 MiB   |

Display files with `url` or `downloadUrl(expiresInSeconds: 60..3600)`. Both are
presigned and expire (15 minutes by default); re-fetch the field when a URL is
about to expire rather than caching it long-term. Images render inline;
e-books and attachments download as attachments. Deleting metadata:

```graphql
mutation DeleteFile($fileId: ID!) {
  deleteFile(fileId: $fileId)
}
```

Attach a completed file to a book by setting `coverFileId` via `updateBook`
(librarians). Owners can list their uploads with `myFiles`. Other members'
file metadata is not readable.

## Common operations

### Browse and search the catalog

```graphql
query Catalog($first: Int, $after: String, $filter: BookFilterInput) {
  books(first: $first, after: $after, filter: $filter) {
    totalCount
    pageInfo {
      hasNextPage
      endCursor
    }
    edges {
      node {
        id
        title
        subtitle
        isbn13
        language
        publishedYear
        cover {
          id
          url
        }
        authors {
          role
          author {
            id
            name
          }
        }
        genres {
          id
          name
          slug
        }
        publisher {
          id
          name
        }
        availableCopyCount
      }
    }
  }
}
```

`BookFilterInput` supports `search` (title/subtitle/description), `authorId`,
`genreId`, `publisherId`, `language`, `publishedFrom`, and `publishedTo`. Genre,
publisher, and author list queries support `search` too.

### Book detail with availability

```graphql
query BookDetail($id: ID!) {
  book(id: $id) {
    id
    title
    description
    cover {
      url
    }
    authors {
      author {
        name
      }
    }
    totalCopyCount
    availableCopyCount
    onLoanCopyCount
    activeHoldCount
    copies {
      id
      barcode
      status
      condition
    }
  }
}
```

`Book.copies` exposes inventory to everyone who can read the book. Barcodes are
operational identifiers; if you show them, make them copyable for staff
workflows only.

### Member dashboard

One round trip for the signed-in member:

```graphql
query Dashboard {
  me {
    id
    displayName
    emailVerified
    member {
      id
      membershipNumber
      tier
      maxActiveLoans
      maxHolds
      canBorrow
      activeLoanCount
      activeHoldCount
      unpaidFineTotalCents
      loans(first: 5, status: ACTIVE) {
        edges {
          node {
            id
            dueAt
            isOverdue
            daysRemaining
            book {
              id
              title
              cover {
                url
              }
            }
            copy {
              barcode
            }
          }
        }
      }
      holds(first: 5, status: READY) {
        edges {
          node {
            id
            position
            expiresAt
            book {
              id
              title
            }
          }
        }
      }
      fines(first: 5, status: UNPAID) {
        edges {
          node {
            id
            amountCents
            reason
            assessedAt
            loan {
              id
              book {
                title
              }
            }
          }
        }
      }
    }
  }
}
```

`canBorrow` is the single field to drive the "Borrow" button: it is `false`
when the account is suspended, at its loan limit, or blocked by unpaid fines.
Money is always integer cents (`amountCents`, `unpaidFineTotalCents`); format it
in the client.

### Borrow, renew, return

```graphql
mutation Borrow($barcode: String!) {
  borrowBook(input: { barcode: $barcode }) {
    id
    dueAt
    status
    book {
      title
    }
    copy {
      barcode
    }
  }
}

mutation Renew($loanId: ID!) {
  renewLoan(loanId: $loanId) {
    id
    dueAt
    renewedCount
    status
  }
}

mutation Return($loanId: ID!) {
  returnLoan(input: { loanId: $loanId }) {
    loan {
      id
      returnedAt
      status
    }
    fine {
      id
      amountCents
      reason
    }
  }
}
```

- Members borrow for themselves; sending another `memberId` is `FORBIDDEN`.
  Staff must send `memberId` when checking out on someone's behalf.
- `borrowBook` requires a verified email and reports `CONFLICT` when the copy is
  already on loan, lost, or damaged, and `BAD_USER_INPUT` at the loan limit.
- `renewLoan` fails with `CONFLICT` for overdue loans, when the renewal limit is
  reached, or when another member has a hold.
- `returnLoan` accepts `loanId` or `barcode`; the latter is for staff scanners.
  A late return creates a `Fine` in the payload.

### Holds

```graphql
mutation PlaceHold($bookId: ID!) {
  placeHold(bookId: $bookId) {
    id
    status
    position
    placedAt
  }
}

mutation CancelHold($holdId: ID!) {
  cancelHold(holdId: $holdId)
}
```

`position` is the 1-based queue position while `PENDING` (0 otherwise). Poll
`myHolds` or use notifications; when a hold becomes `READY`, `expiresAt` tells
the member how long the copy is held.

### Notifications

```graphql
query Inbox($first: Int, $after: String) {
  me {
    member {
      unreadNotificationCount
    }
  }
  myNotifications(first: $first, after: $after) {
    totalCount
    pageInfo {
      hasNextPage
      endCursor
    }
    edges {
      node {
        id
        type
        title
        body
        channel
        status
        data
        readAt
        createdAt
      }
    }
  }
}
```

`myNotifications(unreadOnly: true)` filters unread messages. Mark one or all as
read with `markNotificationRead(id)` / `markAllNotificationsRead` (returns the
number updated). `Member.unreadNotificationCount` and
`Member.notificationPreferences` are also available from `me.member`.
Preferences:

```graphql
mutation Preferences($input: NotificationPreferencesInput!) {
  updateNotificationPreferences(input: $input) {
    emailEnabled
    loanReminders
    holdAlerts
    fineAlerts
  }
}
```

`Notification.data` is arbitrary JSON for client-rendered messages. Treat it as
untrusted and render text, not HTML.

### Profile

```graphql
mutation UpdateProfile($input: UpdateProfileInput!) {
  updateProfile(input: $input) {
    id
    displayName
    member {
      phone
      address {
        line1
        line2
        city
        region
        postalCode
        country
      }
    }
  }
}
```

Only `displayName`, `phone`, and `address` are editable. Email and role changes
are not exposed to clients. Use `AddressInput` with the same fields.

## Limits and operational behavior

- **Request body:** 2 MB at both nginx and the subgraphs.
- **Edge rate limit:** 20 req/s per IP with a burst of 40, and 20 concurrent
  connections per IP (defaults; the deployment may tune them). Over-limit
  requests return HTTP 429 with `Retry-After` where available.
- **Operation shape:** maximum depth 15, 100 aliases, and 20 root fields per
  operation. Deep or aliased queries fail validation — split them into multiple
  requests.
- **Login throttle:** 5 failed attempts per account per 15 minutes.
- **Upload URLs:** 15 minutes; **download URLs:** 15 minutes (tunable 1–60
  minutes per request).
- **CORS:** only origins matching the deployment's `CORS_ORIGIN_REGEX` are
  allowed. Preflights are answered at the edge; no credentials/cookies are
  accepted by the API itself.
- **Introspection/Sandbox:** disabled in production. Ship against the committed
  `schema.graphql` rather than relying on runtime introspection.
- **Enum casing:** query fields such as `BookFilterInput` use GraphQL enum
  casing (`ON_LOAN`), while some input fields use mixed casing by design. Follow
  the schema artifact; do not infer.

## Code generation

The committed schema is the contract. A minimal GraphQL Code Generator setup:

```yaml
# codegen.ts (frontend repo)
import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'path/to/library-platform/docs/api/schema.graphql',
  documents: ['src/**/*.graphql'],
  generates: {
    'src/generated/graphql.ts': {
      plugins: ['typescript', 'typescript-operations', 'typed-document-node'],
    },
  },
};

export default config;
```

In this repository:

```bash
pnpm docs:schema        # regenerate docs/api/schema.graphql from the running edge
pnpm docs:schema:check  # verify the committed schema is current (CI)
```

Both commands introspect `EDGE_URL` (default `http://localhost:8080`), so the
target deployment must have `GRAPHQL_INTROSPECTION=true`. Use development or a
dedicated schema-export environment; production keeps introspection off.

After changing a subgraph schema, recompose the supergraph before regenerating:

```bash
docker compose --profile full run --rm supergraph
docker compose restart router
pnpm docs:schema
```

## Local development

Start the stack as described in the root [README](../../README.md), then use the
seeded administrator:

```
POST http://localhost:8080/graphql
admin@library.local / ChangeMe_Admin123
```

`GET /readyz` returning HTTP 200 means the edge, router, and composed schema are
all healthy. `GET /healthz` only checks nginx; do not gate the UI on it.

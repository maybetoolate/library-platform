/**
 * Relay-style cursor pagination helpers.
 *
 * Ordering is always by `(createdAt DESC, id DESC)`. The cursor encodes both
 * values so keyset pagination stays stable even when many rows share a
 * timestamp. Services build their own Drizzle `WHERE` clause from
 * `decodeCursor()` and pass `limit + 1` rows to `buildConnection()`.
 */
import { Errors } from '../errors.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PageArgs {
  first?: number | null;
  after?: string | null;
}

/**
 * Picks the Relay pagination fields from a resolver's arguments object.
 *
 * GraphQL argument objects also carry filter and entity-specific fields. When a
 * resolver forwards pagination to a service it should forward only these two,
 * so the service receives the same shape as every other page query.
 */
export function pageArgs(args: PageArgs): PageArgs {
  return { first: args.first, after: args.after };
}

export interface PageInfo {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
}

export interface Edge<T> {
  cursor: string;
  node: T;
}

export interface Connection<T> {
  edges: Edge<T>[];
  pageInfo: PageInfo;
  totalCount: number;
}

export interface CursorPayload {
  createdAt: Date;
  id: string;
}

/** Clamps the requested page size into a safe range. */
export function normalizeFirst(first: number | null | undefined): number {
  if (first === null || first === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(first) || first < 1) {
    throw Errors.badInput('`first` must be a positive integer');
  }
  return Math.min(first, MAX_PAGE_SIZE);
}

/** Encodes the sort key of a row into an opaque cursor. */
export function encodeCursor(input: { createdAt: Date | string; id: string }): string {
  const createdAt = input.createdAt instanceof Date ? input.createdAt : new Date(input.createdAt);
  if (Number.isNaN(createdAt.getTime())) throw Errors.badInput('Invalid cursor timestamp');
  return Buffer.from(JSON.stringify({ c: createdAt.toISOString(), i: input.id })).toString(
    'base64url',
  );
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Decodes a cursor, throwing a client-safe error for malformed input. */
export function decodeCursor(cursor: string): CursorPayload {
  try {
    const raw = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      c?: unknown;
      i?: unknown;
    };
    if (typeof raw.c !== 'string' || typeof raw.i !== 'string') {
      throw new Error('Malformed cursor');
    }
    // The id is fed to a UUID column; validating its shape here keeps a
    // tampered cursor from surfacing as a database error (HTTP 500).
    if (!UUID_PATTERN.test(raw.i)) throw new Error('Malformed cursor id');
    const createdAt = new Date(raw.c);
    if (Number.isNaN(createdAt.getTime())) throw new Error('Malformed cursor date');
    return { createdAt, id: raw.i };
  } catch {
    throw Errors.badInput('Invalid pagination cursor');
  }
}

export interface BuildConnectionInput<T extends { createdAt: Date; id: string }> {
  /** Rows fetched with `limit + 1` entries so `hasNextPage` is reliable. */
  rows: T[];
  requested: number;
  totalCount: number;
  /** Optional mapper, e.g. row -> GraphQL view model. */
  map?: (row: T) => T;
}

/** Converts a `limit + 1` row window into a Relay connection. */
export function buildConnection<T extends { createdAt: Date; id: string }>(
  input: BuildConnectionInput<T>,
): Connection<T> {
  const hasNextPage = input.rows.length > input.requested;
  const nodes = hasNextPage ? input.rows.slice(0, input.requested) : input.rows;
  const map = input.map ?? ((row: T) => row);
  const edges = nodes.map((row) => ({
    cursor: encodeCursor({ createdAt: row.createdAt, id: row.id }),
    node: map(row),
  }));

  return {
    edges,
    totalCount: input.totalCount,
    pageInfo: {
      hasNextPage,
      // Backwards pagination is intentionally not supported; clients page forward.
      hasPreviousPage: false,
      startCursor: edges[0]?.cursor ?? null,
      endCursor: edges.at(-1)?.cursor ?? null,
    },
  };
}

/**
 * SQL-free helper describing the keyset condition. Services translate it into
 * Drizzle predicates, keeping this package free of database dependencies.
 */
export interface KeysetBoundary {
  createdAt: Date;
  id: string;
}

export function keysetBoundary(after: string | null | undefined): KeysetBoundary | null {
  if (!after) return null;
  const { createdAt, id } = decodeCursor(after);
  return { createdAt, id };
}

/** The decoded query window handed to a repository's page fetcher. */
export interface PageQuery {
  first: number;
  boundary: KeysetBoundary | null;
}

/** Rows fetched for one page, plus the unpaginated total. */
export interface PageResult<T> {
  rows: T[];
  totalCount: number;
}

/**
 * Fetches one keyset page and wraps it in a Relay connection.
 *
 * Services describe only how to read a page; cursor decoding, page-size
 * clamping and the `limit + 1` / `hasNextPage` bookkeeping stay here.
 */
export async function paginate<T extends { createdAt: Date; id: string }>(
  args: PageArgs,
  fetchPage: (page: PageQuery) => Promise<PageResult<T>>,
): Promise<Connection<T>> {
  const first = normalizeFirst(args.first);
  const boundary = keysetBoundary(args.after);
  const { rows, totalCount } = await fetchPage({ first, boundary });
  return buildConnection({ rows, requested: first, totalCount });
}

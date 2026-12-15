import { describe, expect, it, vi } from 'vitest';
import { MINUTE_MS } from '@lib/core';
import type { CirculationRepository } from '../repository/circulation.repository.js';
import type { MemberSnapshotRow } from '../db/schema.js';
import { MemberDirectory, type MemberDirectoryOptions } from './member-directory.js';

const MEMBER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';

function snapshot(memberId: string, overrides: Partial<MemberSnapshotRow> = {}): MemberSnapshotRow {
  return {
    memberId,
    email: `${memberId}@example.com`,
    displayName: 'Reader',
    membershipNumber: null,
    status: 'active',
    tier: 'basic',
    maxActiveLoans: 5,
    maxHolds: 3,
    syncedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function remoteMember(memberId: string) {
  return {
    member: {
      id: memberId,
      tier: 'premium',
      maxActiveLoans: 10,
      maxHolds: 6,
      account: {
        email: 'remote@example.com',
        displayName: 'Remote Reader',
        status: 'active',
      },
    },
  };
}

function fakeLogger() {
  return {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    child: vi.fn(),
  };
}

function setup(
  overrides: {
    cacheTtlSeconds?: number;
    findMemberSnapshot?: (memberId: string) => Promise<MemberSnapshotRow | null>;
    findSnapshotsByIds?: (ids: string[]) => Promise<MemberSnapshotRow[]>;
    query?: (memberId: string) => Promise<unknown>;
  } = {},
) {
  const logger = fakeLogger();
  const repository = {
    findMemberSnapshot: vi.fn(
      overrides.findMemberSnapshot ?? (async () => null as MemberSnapshotRow | null),
    ),
    findSnapshotsByIds: vi.fn(overrides.findSnapshotsByIds ?? (async () => [])),
    upsertMemberSnapshot: vi.fn(async (values: MemberSnapshotRow) =>
      snapshot(values.memberId, { ...values, syncedAt: new Date() }),
    ),
  };
  const client = {
    query: vi.fn(async (_query: string, variables: { id: string }) =>
      (overrides.query ?? (async () => remoteMember(variables.id)))(variables.id),
    ),
  };
  const options: MemberDirectoryOptions = {
    client: client as never,
    repository: repository as unknown as CirculationRepository,
    logger: logger as never,
    cacheTtlSeconds: overrides.cacheTtlSeconds ?? 60,
  };

  return { directory: new MemberDirectory(options), logger, repository, client };
}

describe('MemberDirectory.get', () => {
  it('returns a fresh cached snapshot without calling the members service', async () => {
    const cached = snapshot(MEMBER_ID);
    const { directory, client } = setup({ findMemberSnapshot: async () => cached });

    await expect(directory.get(MEMBER_ID)).resolves.toBe(cached);
    expect(client.query).not.toHaveBeenCalled();
  });

  it('refreshes a stale snapshot from the members service', async () => {
    const stale = snapshot(MEMBER_ID, { syncedAt: new Date(Date.now() - 5 * MINUTE_MS) });
    const { directory, repository, client } = setup({ findMemberSnapshot: async () => stale });

    const member = await directory.get(MEMBER_ID);

    expect(client.query).toHaveBeenCalledOnce();
    expect(repository.upsertMemberSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: MEMBER_ID, tier: 'premium' }),
    );
    expect(member?.tier).toBe('premium');
  });

  it('forces a refresh even for a fresh snapshot', async () => {
    const cached = snapshot(MEMBER_ID);
    const { directory, client } = setup({ findMemberSnapshot: async () => cached });

    await directory.get(MEMBER_ID, { forceRefresh: true });

    expect(client.query).toHaveBeenCalledOnce();
  });

  it('falls back to a stale snapshot when the refresh fails', async () => {
    const stale = snapshot(MEMBER_ID, { syncedAt: new Date(Date.now() - 5 * MINUTE_MS) });
    const failure = new Error('members down');
    const { directory, logger } = setup({
      findMemberSnapshot: async () => stale,
      query: async () => {
        throw failure;
      },
    });

    await expect(directory.get(MEMBER_ID)).resolves.toBe(stale);
    expect(logger.warn).toHaveBeenCalledWith(
      { err: failure, memberId: MEMBER_ID },
      'member refresh failed; using stale snapshot',
    );
  });

  it('rethrows when there is no snapshot to fall back to', async () => {
    const failure = new Error('members down');
    const { directory } = setup({
      query: async () => {
        throw failure;
      },
    });

    await expect(directory.get(MEMBER_ID)).rejects.toBe(failure);
  });

  it('returns the cached snapshot when the member no longer exists remotely', async () => {
    const stale = snapshot(MEMBER_ID, { syncedAt: new Date(Date.now() - 5 * MINUTE_MS) });
    const { directory, repository } = setup({
      findMemberSnapshot: async () => stale,
      query: async () => ({ member: null }),
    });

    await expect(directory.get(MEMBER_ID)).resolves.toBe(stale);
    expect(repository.upsertMemberSnapshot).not.toHaveBeenCalled();
  });
});

describe('MemberDirectory.getMany', () => {
  it('returns an empty map without querying when no ids are given', async () => {
    const { directory, repository } = setup();

    await expect(directory.getMany([])).resolves.toEqual(new Map());
    expect(repository.findSnapshotsByIds).not.toHaveBeenCalled();
  });

  it('dedupes ids and reuses fresh snapshots without a second lookup', async () => {
    const fresh = snapshot(MEMBER_ID);
    const { directory, repository, client } = setup({
      findSnapshotsByIds: async () => [fresh],
    });

    const members = await directory.getMany([MEMBER_ID, MEMBER_ID]);

    expect(repository.findSnapshotsByIds).toHaveBeenCalledWith([MEMBER_ID]);
    expect(repository.findMemberSnapshot).not.toHaveBeenCalled();
    expect(client.query).not.toHaveBeenCalled();
    expect(members.get(MEMBER_ID)).toBe(fresh);
  });

  it('refreshes stale and missing members in one batch', async () => {
    const stale = snapshot(MEMBER_ID, { syncedAt: new Date(Date.now() - 5 * MINUTE_MS) });
    const { directory, repository, client } = setup({
      findSnapshotsByIds: async () => [stale],
    });

    const members = await directory.getMany([MEMBER_ID, OTHER_ID]);

    expect(repository.findSnapshotsByIds).toHaveBeenCalledWith([MEMBER_ID, OTHER_ID]);
    expect(repository.findMemberSnapshot).not.toHaveBeenCalled();
    expect(client.query).toHaveBeenCalledTimes(2);
    expect(members.get(MEMBER_ID)?.tier).toBe('premium');
    expect(members.get(OTHER_ID)?.tier).toBe('premium');
  });

  it('keeps stale snapshots and warns when individual refreshes fail', async () => {
    const stale = snapshot(MEMBER_ID, { syncedAt: new Date(Date.now() - 5 * MINUTE_MS) });
    const failure = new Error('members down');
    const { directory, logger } = setup({
      findSnapshotsByIds: async () => [stale],
      query: async () => {
        throw failure;
      },
    });

    const members = await directory.getMany([MEMBER_ID, OTHER_ID]);

    expect(members.get(MEMBER_ID)).toBe(stale);
    expect(members.has(OTHER_ID)).toBe(false);
    expect(logger.warn).toHaveBeenCalledWith(
      { err: failure, memberId: MEMBER_ID },
      'member refresh failed; using stale snapshot',
    );
    expect(logger.warn).toHaveBeenCalledWith(
      { err: failure, memberId: OTHER_ID },
      'member lookup failed',
    );
  });
});

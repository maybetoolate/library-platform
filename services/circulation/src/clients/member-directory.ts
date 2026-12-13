/**
 * Member directory client and local projection.
 *
 * Circulation validates entitlements (status, loan/hold limits) before every
 * write. The members service remains the source of truth; its data is mirrored
 * into `member_snapshots` by RabbitMQ events and refreshed lazily when a
 * snapshot is missing or stale. If the members service is unavailable and a
 * stale snapshot exists, the stale values are used so an outage degrades
 * freshness rather than stopping circulation.
 */
import type { Logger, ServiceClient } from '@lib/core';
import { Errors, SECOND_MS } from '@lib/core';
import type { MembershipStatus, MembershipTier } from '@lib/messaging';
import type { CirculationRepository } from '../repository/circulation.repository.js';
import type { MemberSnapshotRow, NewMemberSnapshotRow } from '../db/schema.js';

interface MemberResponse {
  member: {
    id: string;
    tier: string;
    maxActiveLoans: number;
    maxHolds: number;
    account: {
      email: string;
      displayName: string;
      status: string;
    };
  } | null;
}

const MEMBER_QUERY = /* GraphQL */ `
  query MemberSnapshot($id: ID!) {
    member(id: $id) {
      id
      tier
      maxActiveLoans
      maxHolds
      account {
        email
        displayName
        status
      }
    }
  }
`;

/** Mirrors the members service tier defaults for the `member.registered` event. */
const TIER_LIMITS: Record<MembershipTier, { maxActiveLoans: number; maxHolds: number }> = {
  basic: { maxActiveLoans: 5, maxHolds: 3 },
  student: { maxActiveLoans: 10, maxHolds: 5 },
  premium: { maxActiveLoans: 20, maxHolds: 10 },
};

const STATUS_MAP: Record<string, MembershipStatus> = {
  active: 'active',
  suspended: 'suspended',
  closed: 'closed',
};

const TIER_MAP: Record<string, MembershipTier> = {
  basic: 'basic',
  student: 'student',
  premium: 'premium',
};

function normalizeStatus(value: string): MembershipStatus {
  return STATUS_MAP[value.toLowerCase()] ?? 'active';
}

function normalizeTier(value: string): MembershipTier {
  return TIER_MAP[value.toLowerCase()] ?? 'basic';
}

export interface MemberDirectoryOptions {
  client: ServiceClient;
  repository: CirculationRepository;
  logger: Logger;
  /** How long a projected snapshot is trusted before a refresh is attempted. */
  cacheTtlSeconds: number;
}

export class MemberDirectory {
  constructor(private readonly options: MemberDirectoryOptions) {}

  private isFresh(snapshot: MemberSnapshotRow): boolean {
    if (this.options.cacheTtlSeconds <= 0) return false;
    const ageMs = Date.now() - snapshot.syncedAt.getTime();
    return ageMs < this.options.cacheTtlSeconds * SECOND_MS;
  }

  /** Returns the freshest snapshot available for a member. */
  async get(
    memberId: string,
    options: { forceRefresh?: boolean } = {},
  ): Promise<MemberSnapshotRow | null> {
    const { repository, logger } = this.options;
    const cached = await repository.findMemberSnapshot(memberId);
    if (cached && !options.forceRefresh && this.isFresh(cached)) return cached;

    try {
      const remote = await this.fetchMember(memberId);
      if (!remote) return cached;
      return await repository.upsertMemberSnapshot(remote);
    } catch (error) {
      if (cached) {
        logger.warn({ err: error, memberId }, 'member refresh failed; using stale snapshot');
        return cached;
      }
      throw error;
    }
  }

  /**
   * Batched variant for scheduled scans: one query loads all known snapshots,
   * then only missing/stale members hit the members service.
   */
  async getMany(memberIds: string[]): Promise<Map<string, MemberSnapshotRow>> {
    const unique = [...new Set(memberIds)];
    const result = new Map<string, MemberSnapshotRow>();
    if (unique.length === 0) return result;

    const snapshots = await this.options.repository.findSnapshotsByIds(unique);
    const known = new Set(snapshots.map((snapshot) => snapshot.memberId));
    const toFetch: string[] = [];
    for (const snapshot of snapshots) {
      if (this.isFresh(snapshot)) result.set(snapshot.memberId, snapshot);
      else toFetch.push(snapshot.memberId);
    }
    for (const id of unique) {
      if (!known.has(id)) toFetch.push(id);
    }

    const fetched = await Promise.all(
      toFetch.map(async (id) => {
        try {
          return [id, await this.get(id)] as const;
        } catch (error) {
          this.options.logger.warn({ err: error, memberId: id }, 'member lookup failed');
          return [id, null] as const;
        }
      }),
    );
    for (const [id, member] of fetched) {
      if (member) result.set(id, member);
    }
    return result;
  }

  /** Requires an active membership and returns its entitlements. */
  async requireActiveMember(memberId: string): Promise<MemberSnapshotRow> {
    const member = await this.get(memberId);
    if (!member) throw Errors.notFound('Member', memberId);
    if (member.status !== 'active') {
      throw Errors.forbidden(`Membership is ${member.status}`);
    }
    return member;
  }

  private async fetchMember(memberId: string): Promise<NewMemberSnapshotRow | null> {
    const data = await this.options.client.query<MemberResponse>(MEMBER_QUERY, { id: memberId });
    if (!data.member) return null;

    return {
      memberId: data.member.id,
      email: data.member.account.email,
      displayName: data.member.account.displayName,
      membershipNumber: null,
      status: normalizeStatus(data.member.account.status),
      tier: normalizeTier(data.member.tier),
      maxActiveLoans: data.member.maxActiveLoans,
      maxHolds: data.member.maxHolds,
    };
  }

  /** Applies a `member.registered` event. */
  async onRegistered(payload: {
    memberId: string;
    email: string;
    displayName: string;
    membershipNumber: string;
    tier: MembershipTier;
  }): Promise<void> {
    const limits = TIER_LIMITS[payload.tier];
    await this.options.repository.upsertMemberSnapshot({
      memberId: payload.memberId,
      email: payload.email,
      displayName: payload.displayName,
      membershipNumber: payload.membershipNumber,
      status: 'active',
      tier: payload.tier,
      maxActiveLoans: limits.maxActiveLoans,
      maxHolds: limits.maxHolds,
    });
  }

  /** Applies a `member.updated` event without clobbering the status. */
  async onUpdated(payload: {
    memberId: string;
    email: string;
    displayName: string;
    tier: MembershipTier;
    maxActiveLoans: number;
    maxHolds: number;
  }): Promise<void> {
    const existing = await this.options.repository.findMemberSnapshot(payload.memberId);
    await this.options.repository.upsertMemberSnapshot({
      memberId: payload.memberId,
      email: payload.email,
      displayName: payload.displayName,
      membershipNumber: existing?.membershipNumber ?? null,
      status: existing?.status ?? 'active',
      tier: payload.tier,
      maxActiveLoans: payload.maxActiveLoans,
      maxHolds: payload.maxHolds,
    });
  }

  /** Applies a `member.status_changed` event to an existing projection. */
  async onStatusChanged(memberId: string, status: MembershipStatus): Promise<void> {
    // Without a snapshot there is nothing to update; the next lazy fetch will
    // project the current status from the members service.
    await this.options.repository.updateMemberSnapshotStatus(memberId, status);
  }
}

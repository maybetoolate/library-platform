/**
 * Domain event catalogue.
 *
 * This module is the contract between producers and consumers. Payload changes
 * must stay backwards compatible (add optional fields, never rename or remove
 * them) and, when semantics change, bump the event `version`.
 *
 * Naming convention: `<aggregate>.<past-tense fact>`.
 */
import { randomUUID } from 'node:crypto';
import type { Logger } from '@lib/core';

export type MembershipStatus = 'active' | 'suspended' | 'closed';
export type MembershipTier = 'basic' | 'student' | 'premium';

export interface DomainEventMap {
  'member.registered': {
    memberId: string;
    email: string;
    displayName: string;
    membershipNumber: string;
    tier: MembershipTier;
  };
  'member.updated': {
    memberId: string;
    email: string;
    displayName: string;
    tier: MembershipTier;
    maxActiveLoans: number;
    maxHolds: number;
  };
  'member.status_changed': {
    memberId: string;
    status: MembershipStatus;
    reason?: string;
  };
  'member.verification_requested': {
    memberId: string;
    email: string;
    displayName: string;
    verificationUrl: string;
    expiresAt: string;
  };
  /** PII was irreversibly anonymized; the account id is retained. */
  'member.erased': {
    memberId: string;
  };
  'loan.created': {
    loanId: string;
    memberId: string;
    memberEmail: string;
    memberName: string;
    bookId: string;
    bookTitle: string;
    copyBarcode: string;
    borrowedAt: string;
    dueAt: string;
  };
  'loan.renewed': {
    loanId: string;
    memberId: string;
    bookTitle: string;
    dueAt: string;
    renewedCount: number;
  };
  'loan.returned': {
    loanId: string;
    memberId: string;
    memberEmail: string;
    memberName: string;
    bookTitle: string;
    returnedAt: string;
    lateDays: number;
    fineCents: number;
  };
  'loan.due_soon': {
    loanId: string;
    memberId: string;
    memberEmail: string;
    memberName: string;
    bookTitle: string;
    dueAt: string;
    daysRemaining: number;
  };
  'loan.overdue': {
    loanId: string;
    memberId: string;
    memberEmail: string;
    memberName: string;
    bookTitle: string;
    dueAt: string;
    daysOverdue: number;
  };
  'hold.ready': {
    holdId: string;
    memberId: string;
    memberEmail: string;
    memberName: string;
    bookTitle: string;
    expiresAt: string;
  };
  'hold.expired': {
    holdId: string;
    memberId: string;
    memberEmail: string;
    memberName: string;
    bookTitle: string;
  };
  'fine.created': {
    fineId: string;
    memberId: string;
    memberEmail: string;
    memberName: string;
    amountCents: number;
    reason: string;
  };
  'file.ready': {
    fileId: string;
    ownerAccountId: string;
    purpose: string;
  };
  /** Internal control event: a pending upload was garbage collected. */
  'file.upload_expired': {
    fileId: string;
  };
}

export type EventName = keyof DomainEventMap;

export interface DomainEvent<K extends EventName = EventName> {
  id: string;
  name: K;
  version: number;
  occurredAt: string;
  producer: string;
  payload: DomainEventMap[K];
}

/**
 * Discriminated union of every event.
 *
 * Consumers switch on `name`; TypeScript then narrows `payload` to the matching
 * shape, so a template cannot read a field from the wrong event by accident.
 */
export type AnyDomainEvent = {
  [K in EventName]: DomainEvent<K>;
}[EventName];

/** Builds a versioned event envelope. */
export function createDomainEvent<K extends EventName>(
  producer: string,
  name: K,
  payload: DomainEventMap[K],
): DomainEvent<K> {
  return {
    id: randomUUID(),
    name,
    version: 1,
    occurredAt: new Date().toISOString(),
    producer,
    payload,
  };
}

export interface SubscriptionOptions {
  /** Durable queue owned by the consuming service. */
  queue: string;
  /** RabbitMQ topic patterns, e.g. `['loan.*', 'hold.ready']`. */
  patterns: string[];
  prefetch?: number;
  handler: (event: AnyDomainEvent) => Promise<void>;
}

/**
 * Broker-agnostic event bus. RabbitMQ is the production implementation; the
 * interface keeps consumers testable with an in-memory fake.
 */
export interface EventBus {
  connect(): Promise<void>;
  publish<K extends EventName>(name: K, payload: DomainEventMap[K]): Promise<void>;
  subscribe(options: SubscriptionOptions): Promise<void>;
  close(): Promise<void>;
}

/**
 * Publishes events without letting a broker outage fail the use-case.
 *
 * Domain event publishers own payload construction; this owns the failure
 * policy. A failed publish is logged with the event name so ops can replay it,
 * while the already-committed business transaction still returns success.
 */
export class BestEffortPublisher {
  constructor(
    private readonly bus: EventBus,
    private readonly logger: Logger,
    private readonly label: string,
  ) {}

  async publish<K extends EventName>(name: K, payload: DomainEventMap[K]): Promise<void> {
    try {
      await this.bus.publish(name, payload);
    } catch (error) {
      this.logger.error({ err: error, event: name }, `failed to publish ${this.label} event`);
    }
  }
}

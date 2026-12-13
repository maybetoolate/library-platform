import { describe, expect, it } from 'vitest';
import {
  COPY_CONDITION_FROM_GRAPHQL,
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

describe('circulation enums', () => {
  it('round-trips copy statuses', () => {
    for (const [status, graphql] of Object.entries(COPY_STATUS_TO_GRAPHQL)) {
      expect(COPY_STATUS_FROM_GRAPHQL[graphql]).toBe(status);
    }
  });

  it('round-trips copy conditions', () => {
    for (const [condition, graphql] of Object.entries(COPY_CONDITION_TO_GRAPHQL)) {
      expect(COPY_CONDITION_FROM_GRAPHQL[graphql]).toBe(condition);
    }
  });

  it('round-trips loan statuses', () => {
    for (const [status, graphql] of Object.entries(LOAN_STATUS_TO_GRAPHQL)) {
      expect(LOAN_STATUS_FROM_GRAPHQL[graphql]).toBe(status);
    }
  });

  it('round-trips hold statuses', () => {
    for (const [status, graphql] of Object.entries(HOLD_STATUS_TO_GRAPHQL)) {
      expect(HOLD_STATUS_FROM_GRAPHQL[graphql]).toBe(status);
    }
  });

  it('round-trips fine statuses', () => {
    for (const [status, graphql] of Object.entries(FINE_STATUS_TO_GRAPHQL)) {
      expect(FINE_STATUS_FROM_GRAPHQL[graphql]).toBe(status);
    }
  });

  it('maps every fine reason to the upper-case API value', () => {
    for (const [reason, graphql] of Object.entries(FINE_REASON_TO_GRAPHQL)) {
      expect(graphql).toBe(reason.toUpperCase());
    }
  });
});

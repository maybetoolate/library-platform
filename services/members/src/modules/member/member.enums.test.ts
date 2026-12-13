import { describe, expect, it } from 'vitest';
import {
  ROLE_TO_GRAPHQL,
  STATUS_FROM_GRAPHQL,
  STATUS_TO_GRAPHQL,
  TIER_TO_GRAPHQL,
} from './member.enums.js';

describe('member enums', () => {
  it('maps every role to the upper-case API value', () => {
    for (const [role, graphql] of Object.entries(ROLE_TO_GRAPHQL)) {
      expect(graphql).toBe(role.toUpperCase());
    }
  });

  it('maps every status to the upper-case API value', () => {
    for (const [status, graphql] of Object.entries(STATUS_TO_GRAPHQL)) {
      expect(graphql).toBe(status.toUpperCase());
    }
  });

  it('round-trips every status', () => {
    for (const [status, graphql] of Object.entries(STATUS_TO_GRAPHQL)) {
      expect(STATUS_FROM_GRAPHQL[graphql]).toBe(status);
    }
  });

  it('maps every tier to the upper-case API value', () => {
    for (const [tier, graphql] of Object.entries(TIER_TO_GRAPHQL)) {
      expect(graphql).toBe(tier.toUpperCase());
    }
  });
});

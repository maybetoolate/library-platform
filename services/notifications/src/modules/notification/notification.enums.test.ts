import { describe, expect, it } from 'vitest';
import {
  CHANNEL_TO_GRAPHQL,
  STATUS_FROM_GRAPHQL,
  STATUS_TO_GRAPHQL,
} from './notification.enums.js';

describe('notification enums', () => {
  it('round-trips every status', () => {
    for (const [status, graphql] of Object.entries(STATUS_TO_GRAPHQL)) {
      expect(STATUS_FROM_GRAPHQL[graphql]).toBe(status);
    }
  });

  it('maps every channel to the upper-case API value', () => {
    for (const [channel, graphql] of Object.entries(CHANNEL_TO_GRAPHQL)) {
      expect(graphql).toBe(channel.toUpperCase());
    }
  });
});

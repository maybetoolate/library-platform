import { describe, expect, it } from 'vitest';
import {
  PURPOSE_FROM_GRAPHQL,
  PURPOSE_TO_GRAPHQL,
  STATUS_FROM_GRAPHQL,
  STATUS_TO_GRAPHQL,
} from './file.enums.js';

describe('file enums', () => {
  it('round-trips every purpose', () => {
    for (const [purpose, graphql] of Object.entries(PURPOSE_TO_GRAPHQL)) {
      expect(PURPOSE_FROM_GRAPHQL[graphql]).toBe(purpose);
    }
  });

  it('round-trips every status', () => {
    for (const [status, graphql] of Object.entries(STATUS_TO_GRAPHQL)) {
      expect(STATUS_FROM_GRAPHQL[graphql]).toBe(status);
    }
  });
});

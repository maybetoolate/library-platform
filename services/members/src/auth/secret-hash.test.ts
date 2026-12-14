import { describe, expect, it } from 'vitest';
import { hashSecret } from './secret-hash.js';

describe('hashSecret', () => {
  it('uses the SHA-256 hex digest', () => {
    expect(hashSecret('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('is deterministic and separates different values', () => {
    expect(hashSecret('token-a')).toBe(hashSecret('token-a'));
    expect(hashSecret('token-a')).not.toBe(hashSecret('token-b'));
  });
});

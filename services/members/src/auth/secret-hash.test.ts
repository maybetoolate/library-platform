import { describe, expect, it } from 'vitest';
import { generateToken, hashSecret } from './secret-hash.js';

describe('generateToken', () => {
  it('encodes the requested entropy as URL-safe base64', () => {
    const token = generateToken(32);

    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token).toHaveLength(43);
  });

  it('produces a different token each time', () => {
    expect(generateToken(32)).not.toBe(generateToken(32));
  });
});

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

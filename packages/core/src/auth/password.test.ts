import { describe, expect, it } from 'vitest';
import { assertStrongPassword, hashPassword, needsRehash, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('hashes and verifies a password', async () => {
    const hash = await hashPassword('correct horse 1');

    await expect(verifyPassword('correct horse 1', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong password 2', hash)).resolves.toBe(false);
    expect(needsRehash(hash)).toBe(false);
  });

  it('rejects malformed and incomplete hashes', async () => {
    await expect(verifyPassword('password 1', 'not-a-hash')).resolves.toBe(false);
    await expect(verifyPassword('password 1', 'scrypt$65536$8$1$c2FsdA$')).resolves.toBe(false);
    await expect(verifyPassword('password 1', 'scrypt$65536$8$1$$aGFzaA')).resolves.toBe(false);
    await expect(verifyPassword('password 1', 'scrypt$bad$8$1$c2FsdA$aGFzaA')).resolves.toBe(false);
  });

  it('treats malformed or weaker hashes as needing a rehash', () => {
    expect(needsRehash('not-a-hash')).toBe(true);
    expect(needsRehash('scrypt$65536$8$1$c2FsdA')).toBe(true);
    expect(needsRehash('scrypt$1024$8$1$c2FsdA$aGFzaA')).toBe(true);
    expect(needsRehash('scrypt$65536$4$1$c2FsdA$aGFzaA')).toBe(true);
    expect(needsRehash('scrypt$65536$8$1$c2FsdA$aGFzaA')).toBe(false);
  });

  it('enforces the password policy', () => {
    expect(() => assertStrongPassword('short1')).toThrow(/at least 10/);
    expect(() => assertStrongPassword('allletterspassword')).toThrow(/letter and one number/);
    expect(() => assertStrongPassword('12345678901')).toThrow(/letter and one number/);
    expect(() => assertStrongPassword('a1'.repeat(101))).toThrow(/at most 200/);
    expect(() => assertStrongPassword('strongpass1')).not.toThrow();
  });
});

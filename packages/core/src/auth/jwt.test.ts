import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  decodePem,
  signAccessToken,
  signServiceToken,
  tokenConfigFromEnv,
  verifyAccessToken,
  type TokenConfig,
} from './jwt.js';

function createConfig(): TokenConfig {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return tokenConfigFromEnv({
    JWT_ISSUER: 'library-platform',
    JWT_AUDIENCE: 'library-api',
    JWT_PUBLIC_KEY: Buffer.from(
      publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    ).toString('base64'),
    JWT_PRIVATE_KEY: Buffer.from(
      privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    ).toString('base64'),
    SERVICE_JWT_SECRET: 'test-service-secret-that-is-at-least-32-bytes',
    SERVICE_JWT_AUDIENCE: 'library-internal',
  });
}

describe('access tokens', () => {
  it('round-trips user identity through EdDSA', async () => {
    const config = createConfig();
    const token = await signAccessToken(
      {
        accountId: '11111111-1111-4111-8111-111111111111',
        email: 'reader@example.com',
        role: 'MEMBER',
        emailVerified: true,
      },
      config,
      60,
    );

    await expect(verifyAccessToken(token, config)).resolves.toEqual({
      accountId: '11111111-1111-4111-8111-111111111111',
      email: 'reader@example.com',
      role: 'MEMBER',
      emailVerified: true,
    });
  });

  it('rejects a token issued for another audience', async () => {
    const config = createConfig();
    const token = await signAccessToken(
      {
        accountId: '11111111-1111-4111-8111-111111111111',
        email: 'reader@example.com',
        role: 'MEMBER',
        emailVerified: true,
      },
      { ...config, audience: 'another-api' },
      60,
    );

    await expect(verifyAccessToken(token, config)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('refuses to sign user tokens for the service role', async () => {
    const config = createConfig();
    await expect(
      signAccessToken(
        {
          accountId: 'service:someone',
          email: 'service@internal',
          role: 'SERVICE',
          emailVerified: true,
        },
        config,
        60,
      ),
    ).rejects.toThrow(/Service identities/);
  });

  it('does not accept a user token as a service token or vice versa', async () => {
    const config = createConfig();
    const user = await signAccessToken(
      {
        accountId: '11111111-1111-4111-8111-111111111111',
        email: 'reader@example.com',
        role: 'MEMBER',
        emailVerified: true,
      },
      config,
      60,
    );
    const service = await signServiceToken('circulation', config, '60s');

    await expect(
      verifyAccessToken(service, { ...config, serviceAudience: 'library-api' }),
    ).rejects.toThrow(/Invalid or expired/);
    await expect(
      verifyAccessToken(user, { ...config, audience: config.serviceAudience }),
    ).rejects.toThrow(/Invalid or expired/);
  });
});

describe('service tokens', () => {
  it('mints a SERVICE identity with a service-prefixed subject', async () => {
    const config = createConfig();
    const token = await signServiceToken('circulation', config, '60s');

    await expect(verifyAccessToken(token, config)).resolves.toEqual({
      accountId: 'service:circulation',
      email: 'circulation@internal',
      role: 'SERVICE',
      emailVerified: true,
    });
  });
});

describe('key rotation', () => {
  function pemPair() {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    return {
      publicPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
      privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    };
  }

  it('signs with the selected kid and verifies with overlapping keys', async () => {
    const current = pemPair();
    const previous = pemPair();
    const config = tokenConfigFromEnv({
      JWT_ISSUER: 'library-platform',
      JWT_AUDIENCE: 'library-api',
      JWT_PUBLIC_KEY: Buffer.from(current.publicPem).toString('base64'),
      JWT_PUBLIC_KEYS: JSON.stringify({
        current: Buffer.from(current.publicPem).toString('base64'),
        previous: Buffer.from(previous.publicPem).toString('base64'),
      }),
      JWT_PRIVATE_KEYS: JSON.stringify({
        current: Buffer.from(current.privatePem).toString('base64'),
        previous: Buffer.from(previous.privatePem).toString('base64'),
      }),
      JWT_SIGNING_KID: 'current',
      SERVICE_JWT_SECRET: 'test-service-secret-that-is-at-least-32-bytes',
      SERVICE_JWT_AUDIENCE: 'library-internal',
    });

    const token = await signAccessToken(
      {
        accountId: '11111111-1111-4111-8111-111111111111',
        email: 'reader@example.com',
        role: 'MEMBER',
        emailVerified: false,
      },
      config,
      60,
    );
    await expect(verifyAccessToken(token, config)).resolves.toMatchObject({
      emailVerified: false,
    });
  });

  it('accepts the previous service secret during rotation', async () => {
    const config = tokenConfigFromEnv({
      ...createConfig(),
      SERVICE_JWT_SECRET: 'new-service-secret-that-is-at-least-32-bytes',
      SERVICE_JWT_SECRETS:
        'new-service-secret-that-is-at-least-32-bytes,test-service-secret-that-is-at-least-32-bytes',
    } as never);
    const oldConfig = createConfig();
    const token = await signServiceToken('circulation', oldConfig, '60s');

    await expect(verifyAccessToken(token, config)).resolves.toMatchObject({ role: 'SERVICE' });
  });
});

describe('decodePem', () => {
  it('accepts raw and base64-encoded PEM', () => {
    const pem = '-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----\n';
    expect(decodePem(pem)).toBe(pem);
    expect(decodePem(Buffer.from(pem).toString('base64'))).toBe(pem);
  });

  it('rejects values that are not PEM', () => {
    expect(() => decodePem('not-a-key')).toThrow(/Invalid key/);
  });
});

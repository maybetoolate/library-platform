import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { optionalEnv, serviceEnv } from './env.js';

describe('optionalEnv', () => {
  const schema = optionalEnv(z.string().email().optional());

  it('treats empty and whitespace-only values as unset', () => {
    expect(schema.parse('')).toBeUndefined();
    expect(schema.parse('   ')).toBeUndefined();
    expect(schema.parse(undefined)).toBeUndefined();
  });

  it('validates non-empty values normally', () => {
    expect(schema.parse('admin@example.com')).toBe('admin@example.com');
    expect(schema.safeParse('not-an-email').success).toBe(false);
  });
});

describe('serviceEnv', () => {
  it('exposes the prefixed port and database URL under their short names', () => {
    const parsed = {
      CATALOG_PORT: 4001,
      CATALOG_DATABASE_URL: 'postgres://localhost/catalog',
      LOG_LEVEL: 'info',
    };

    expect(serviceEnv(parsed, 'CATALOG_PORT', 'CATALOG_DATABASE_URL')).toMatchObject({
      port: 4001,
      databaseUrl: 'postgres://localhost/catalog',
      LOG_LEVEL: 'info',
    });
  });
});

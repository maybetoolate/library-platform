import { describe, expect, it } from 'vitest';
import { serviceEnv } from './env.js';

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

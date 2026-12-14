/**
 * Shared drizzle-kit configuration for the subgraphs.
 *
 * Each service owns its database, so the schema and migrations stay local; only
 * the dialect, credentials fallback and verbosity are common.
 */
export function serviceDrizzleConfig(service: string) {
  return {
    schema: './src/db/schema.ts',
    out: './drizzle',
    dialect: 'postgresql',
    dbCredentials: {
      url:
        process.env[`${service.toUpperCase()}_DATABASE_URL`] ??
        `postgres://library:library@localhost:5432/library_${service}`,
    },
    verbose: true,
    strict: true,
  };
}

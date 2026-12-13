/**
 * PostgreSQL connection factory.
 *
 * Each service owns its database (separate logical database, separate role in
 * production) and creates exactly one pool per process.
 */
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';

export type Database<TSchema extends Record<string, unknown>> = PostgresJsDatabase<TSchema>;

export interface DatabaseHandle<TSchema extends Record<string, unknown>> {
  db: PostgresJsDatabase<TSchema>;
  /** Raw tagged-template client for health checks and rare raw SQL. */
  sql: Sql;
  /** Lightweight connectivity probe used by readiness checks. */
  ping: () => Promise<void>;
  /** Closes the pool; safe to call during shutdown. */
  close: () => Promise<void>;
}

export interface CreateDatabaseOptions {
  /** Maximum pool size. Keep it in sync with the deployment's replica count. */
  max?: number;
  /** Log every query (development only). */
  debug?: boolean;
}

export function createDatabase<TSchema extends Record<string, unknown>>(
  url: string,
  schema: TSchema,
  options: CreateDatabaseOptions = {},
): DatabaseHandle<TSchema> {
  const sql = postgres(url, {
    max: options.max ?? 10,
    idle_timeout: 20,
    connect_timeout: 10,
    max_lifetime: 60 * 30,
    onnotice: () => undefined,
    debug: options.debug
      ? (connection, query, parameters) => {
          // eslint-disable-next-line no-console -- explicit opt-in SQL tracing
          console.debug('[sql]', query, parameters);
        }
      : undefined,
  });

  const db = drizzle(sql, { schema });

  return {
    db,
    sql,
    ping: async () => {
      await sql`select 1`;
    },
    close: async () => {
      await sql.end({ timeout: 5 });
    },
  };
}

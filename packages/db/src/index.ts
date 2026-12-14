/**
 * @lib/db — Drizzle/PostgreSQL primitives shared by the services.
 *
 * Table definitions intentionally live inside each service: a shared ORM schema
 * would couple bounded contexts and turn the database into a distributed
 * monolith. Only conventions and connection plumbing are shared here.
 */
export * from './client.js';
export * from './columns.js';
export * from './aggregates.js';
export * from './errors.js';
export * from './migrations.js';
export * from './keyset.js';
export * from './lookup.js';
export * from './mutations.js';

/**
 * Notifications database handle.
 */
import { createDatabase } from '@lib/db';
import { env } from '../env.js';
import * as schema from './schema.js';

export const database = createDatabase(env.databaseUrl, schema);
export const { db } = database;
export type Db = typeof db;

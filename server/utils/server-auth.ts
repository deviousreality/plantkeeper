import type Database from 'better-sqlite3';
import { createAuthFromEnv } from './auth';

let instance: ReturnType<typeof createAuthFromEnv> | undefined;

export function getServerAuth(db: Database.Database) {
  if (!instance) instance = createAuthFromEnv(db);
  return instance;
}

import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildTables, createDatabase, getDbPath } from '../utils/db_build';
import { assertForeignKeys, runMigrations } from '../utils/migrations';
import { seedPlantData } from '../utils/db_seed_development';

const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--reset-data' && arg !== '--fresh-auth')) {
  throw new Error('Unknown argument. Use --fresh-auth or --reset-data.');
}
if (args.includes('--reset-data') && args.includes('--fresh-auth')) {
  throw new Error('A fresh authentication database cannot be initialized with sample-data reset');
}

const dbPath = getDbPath();
if (args.includes('--fresh-auth')) {
  if (dbPath === ':memory:') throw new Error('Fresh authentication initialization requires a persistent database path');
  mkdirSync(dirname(dbPath), { recursive: true });
  closeSync(openSync(dbPath, 'wx', 0o600));
}
const db = createDatabase(dbPath);

try {
  assertForeignKeys(db);
  buildTables(db);
  await runMigrations(db, 'up');

  if (args.includes('--fresh-auth')) {
    db.prepare('INSERT INTO database_metadata (key, value) VALUES (?, ?)').run('auth_database', 'fresh-v1');
    console.log('Initialized a new, empty database for Better Auth.');
  } else if (args.includes('--reset-data')) {
    console.log('Replacing plant and taxonomy data with sample data...');
    db.transaction(() => seedPlantData(db, 1))();
  } else {
    console.log('Database initialized and migrated without resetting sample data.');
  }
} finally {
  db.close();
}

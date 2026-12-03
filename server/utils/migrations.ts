import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { type Migrations } from '../../types/database';

const MIGRATIONS_DIR = path.join(process.cwd(), 'server/migrations');

export interface Migration {
  name: string;
  up: (db: Database.Database) => void;
  down: (db: Database.Database) => void;
  foreignKeysOff?: boolean;
}

export const loadMigrations = async (): Promise<Migration[]> => {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.ts') || f.endsWith('.js'))
    .sort();
  const migrations = await Promise.all(
    files.map(async (file) => {
      const name = path.basename(file, path.extname(file));
      const filePath = path.join(MIGRATIONS_DIR, file);
      const fileUrl = pathToFileURL(filePath).href;
      const module = await import(fileUrl);
      return { name, up: module.up, down: module.down, foreignKeysOff: module.foreignKeysOff };
    })
  );
  return migrations;
};

export const getAppliedMigrations = (db: Database.Database): string[] => {
  return db
    .prepare<unknown[], Migrations>('SELECT name FROM migrations ORDER BY id')
    .all()
    .map((row) => row.name);
};

export const runMigrations = async (db: Database.Database, direction: 'up' | 'down' = 'up') => {
  const migrations = await loadMigrations();
  const applied = getAppliedMigrations(db);

  let toRun: Migration[];
  if (direction === 'up') {
    toRun = migrations.filter((m) => !applied.includes(m.name));
  } else {
    const lastApplied = applied[applied.length - 1];
    const lastMigration = migrations.find((m) => m.name === lastApplied);
    if (lastApplied && !lastMigration) {
      throw new Error(`Cannot roll back missing migration: ${lastApplied}`);
    }
    toRun = lastMigration ? [lastMigration] : [];
  }

  if (toRun.some((migration) => migration.foreignKeysOff)) assertForeignKeys(db);

  for (const migration of toRun) {
    console.log(`Running ${direction}: ${migration.name}`);
    const foreignKeysEnabled = db.pragma('foreign_keys', { simple: true }) === 1;
    if (migration.foreignKeysOff && db.inTransaction) {
      throw new Error('Cannot rebuild tables inside an existing transaction');
    }

    try {
      if (migration.foreignKeysOff && foreignKeysEnabled) db.pragma('foreign_keys = OFF');
      db.transaction(() => {
        if (migration.foreignKeysOff) assertForeignKeys(db);
        migration[direction](db);
        if (migration.foreignKeysOff) assertForeignKeys(db);
        if (direction === 'up') {
          db.prepare('INSERT INTO migrations (name) VALUES (?)').run(migration.name);
        } else {
          db.prepare('DELETE FROM migrations WHERE name = ?').run(migration.name);
        }
      })();
    } finally {
      if (migration.foreignKeysOff && foreignKeysEnabled) db.pragma('foreign_keys = ON');
    }
  }
};

export function assertForeignKeys(db: Database.Database): void {
  const violations = db.pragma('foreign_key_check');
  if (Array.isArray(violations) && violations.length > 0) {
    throw new Error(`Foreign key violations prevent migration: ${JSON.stringify(violations)}`);
  }
}

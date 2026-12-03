import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { getMigrations } from 'better-auth/db/migration';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTables } from '~/server/utils/db_build';
import { runMigrations } from '~/server/utils/migrations';
import { createAuth } from '~/server/utils/auth';
import { down, up } from '../002_better_auth';

describe('002_better_auth migration', () => {
  const databases: Database.Database[] = [];

  function createDb(): Database.Database {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    buildTables(db);
    databases.push(db);
    return db;
  }

  afterEach(() => {
    for (const db of databases.splice(0)) db.close();
  });

  it('creates the schema expected by Better Auth on a fresh database', async () => {
    const db = createDb();
    await runMigrations(db, 'up');
    expect(db.prepare('SELECT COUNT(*) AS count FROM users').get()).toEqual({ count: 0 });
    const auth = createAuth(db, randomBytes(32).toString('base64'), 'https://plantkeeper.example.test');

    const migrations = await getMigrations(auth.options);
    expect(migrations.toBeCreated).toEqual([]);
    expect(migrations.toBeAdded).toEqual([]);
  });

  it('preserves existing users, sessions, plants, and migration history', async () => {
    const db = createDb();
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('existing', 'legacy-hash');
    db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(
      'existing-session',
      1,
      2000000000
    );
    db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(1, 'Existing plant');
    db.prepare('INSERT INTO migrations (name) VALUES (?)').run('001_seed_admin');

    await runMigrations(db, 'up');

    expect(db.prepare('SELECT username, password FROM users').get()).toEqual({
      username: 'existing',
      password: 'legacy-hash',
    });
    expect(db.prepare('SELECT id, user_id FROM sessions').get()).toEqual({ id: 'existing-session', user_id: 1 });
    expect(db.prepare('SELECT user_id, name FROM plants').get()).toEqual({ user_id: 1, name: 'Existing plant' });
    expect(db.prepare('SELECT name FROM migrations ORDER BY id').all()).toEqual([
      { name: '001_seed_admin' },
      { name: '002_better_auth' },
      { name: '003_plant_creators' },
      { name: '004_database_metadata' },
    ]);
  });

  it('preserves an existing database across migration and reopen', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plantkeeper-auth-migration-'));
    const filename = join(dir, 'existing.db');
    let db = new Database(filename);
    try {
      buildTables(db);
      db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('existing', 'legacy-hash');
      db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(1, 'Existing plant');
      db.prepare('INSERT INTO migrations (name) VALUES (?)').run('001_seed_admin');
      db.close();
      db = new Database(filename);

      await runMigrations(db, 'up');
      db.close();
      db = new Database(filename);

      expect(db.prepare('SELECT username, password FROM users').get()).toEqual({
        username: 'existing',
        password: 'legacy-hash',
      });
      expect(db.prepare('SELECT user_id, name FROM plants').get()).toEqual({ user_id: 1, name: 'Existing plant' });
      expect(db.prepare('SELECT name FROM migrations ORDER BY id').all()).toEqual([
        { name: '001_seed_admin' },
        { name: '002_better_auth' },
        { name: '003_plant_creators' },
        { name: '004_database_metadata' },
      ]);
    } finally {
      if (db.open) db.close();
      unlinkSync(filename);
      rmdirSync(dir);
    }
  });

  it('refuses to roll back populated authentication data', () => {
    const db = createDb();
    up(db);
    db.prepare(
      'INSERT INTO auth_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('user-1', 'User', 'user@example.test', 0, 0, 0);

    expect(() => down(db)).toThrow('Cannot remove populated auth_user');
    expect(db.prepare('SELECT id FROM auth_user').get()).toEqual({ id: 'user-1' });
  });

  it('rolls back only the latest migration and preserves existing users', async () => {
    const db = createDb();
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('existing', 'legacy-hash');
    db.prepare('INSERT INTO migrations (name) VALUES (?)').run('001_seed_admin');
    up(db);
    db.prepare('INSERT INTO migrations (name) VALUES (?)').run('002_better_auth');

    await runMigrations(db, 'down');

    expect(db.prepare('SELECT username FROM users').get()).toEqual({ username: 'existing' });
    expect(db.prepare('SELECT name FROM migrations').all()).toEqual([{ name: '001_seed_admin' }]);
    expect(
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'auth_user'").get()
    ).toBeUndefined();
  });
});

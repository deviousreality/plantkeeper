import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTables } from '~/server/utils/db_build';

describe('database deployment script', () => {
  const dirs: string[] = [];

  function createDirectory(): string {
    const dir = mkdtempSync(join(tmpdir(), 'plantkeeper-db-deploy-'));
    dirs.push(dir);
    return dir;
  }

  function runScript(dir: string, args: string[] = []) {
    return spawnSync(
      process.execPath,
      [
        join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'),
        join('server', 'scripts', 'db_reset.ts'),
        ...args,
      ],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'development',
          NODE_OPTIONS: '--trace-deprecation',
          VITEST: '',
          DATABASE_DIR: dir,
          DATABASE_NAME: 'test.db',
        },
      }
    );
  }

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      const file = join(dir, 'test.db');
      if (existsSync(file)) unlinkSync(file);
      rmdirSync(dir);
    }
  });

  it('initializes a fresh database without legacy administrator credentials', () => {
    const dir = createDirectory();
    const result = runScript(dir, ['--fresh-auth']);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain('DEP0205');
    const db = new Database(join(dir, 'test.db'));
    expect(db.prepare('SELECT COUNT(*) AS count FROM users').get()).toEqual({ count: 0 });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'auth_user'").get()).toEqual({ name: 'auth_user' });
    expect(db.prepare("SELECT value FROM database_metadata WHERE key = 'auth_database'").get()).toEqual({
      value: 'fresh-v1',
    });
    db.close();
  });

  it('refuses to initialize an existing database as fresh', () => {
    const dir = createDirectory();
    let db = new Database(join(dir, 'test.db'));
    buildTables(db);
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('existing', 'legacy-hash');
    db.close();

    const result = runScript(dir, ['--fresh-auth']);
    expect(result.status).not.toBe(0);
    db = new Database(join(dir, 'test.db'));
    expect(db.prepare('SELECT username FROM users').get()).toEqual({ username: 'existing' });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'database_metadata'").get()).toBeUndefined();
    db.close();
  });

  it('preserves existing plants unless an explicit reset is requested', () => {
    const dir = createDirectory();
    let db = new Database(join(dir, 'test.db'));
    buildTables(db);
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('existing', 'legacy-hash');
    db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(1, 'Existing plant');
    db.prepare('INSERT INTO care_logs (plant_id, action_type) VALUES (?, ?)').run(1, 'water');
    db.close();

    const initialize = runScript(dir);
    expect(initialize.status, initialize.stderr).toBe(0);
    db = new Database(join(dir, 'test.db'));
    expect(db.prepare('SELECT name FROM plants').all()).toEqual([{ name: 'Existing plant' }]);
    expect(db.prepare('SELECT action_type FROM care_logs').all()).toEqual([{ action_type: 'water' }]);
    db.close();

    const reset = runScript(dir, ['--reset-data']);
    expect(reset.status, reset.stderr).toBe(0);
    db = new Database(join(dir, 'test.db'));
    expect(db.prepare("SELECT name FROM plants WHERE name = 'Existing plant'").get()).toBeUndefined();
    expect(db.prepare('SELECT COUNT(*) AS count FROM plants').get()).not.toEqual({ count: 0 });
    expect(db.pragma('foreign_key_check')).toEqual([]);
    expect(db.prepare('SELECT COUNT(*) AS count FROM care_logs').get()).toEqual({ count: 0 });
    db.close();
  });
});

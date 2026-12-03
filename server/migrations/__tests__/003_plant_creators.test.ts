import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTables } from '~/server/utils/db_build';
import { runMigrations } from '~/server/utils/migrations';
import { up as createAuthSchema } from '../002_better_auth';

describe('003_plant_creators migration', () => {
  const databases: Database.Database[] = [];

  function createDb(): Database.Database {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    buildTables(db);
    createAuthSchema(db);
    db.prepare('INSERT INTO migrations (name) VALUES (?)').run('001_seed_admin');
    db.prepare('INSERT INTO migrations (name) VALUES (?)').run('002_better_auth');
    databases.push(db);
    return db;
  }

  afterEach(() => {
    for (const db of databases.splice(0)) db.close();
  });

  it('preserves legacy ownership, related rows, indexes, triggers, and the ID sequence', async () => {
    const db = createDb();
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('legacy', 'legacy-hash');
    db.prepare('INSERT INTO plants (id, user_id, name) VALUES (?, ?, ?)').run(1, 1, 'Plant');
    db.prepare('INSERT INTO plants (id, user_id, name) VALUES (?, ?, ?)').run(50, 1, 'Deleted plant');
    db.prepare('DELETE FROM plants WHERE id = 50').run();
    db.prepare('INSERT INTO care_logs (plant_id, action_type) VALUES (?, ?)').run(1, 'water');
    db.exec(`
      CREATE TABLE plant_audit (plant_id INTEGER);
      CREATE INDEX custom_plant_name_idx ON plants(name);
      CREATE TRIGGER custom_plant_update AFTER UPDATE ON plants
      BEGIN INSERT INTO plant_audit (plant_id) VALUES (NEW.id); END;
    `);

    await runMigrations(db, 'up');

    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    expect(db.prepare('SELECT user_id, name FROM plants WHERE id = 1').get()).toEqual({ user_id: 1, name: 'Plant' });
    expect(db.prepare('SELECT plant_id, action_type FROM care_logs').get()).toEqual({
      plant_id: 1,
      action_type: 'water',
    });
    expect(db.prepare('SELECT id, legacy_user_id FROM plant_creators').get()).toEqual({ id: 1, legacy_user_id: 1 });
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'custom_plant_name_idx'").get()).toBeDefined();
    db.prepare('UPDATE plants SET name = ? WHERE id = 1').run('Updated');
    expect(db.prepare('SELECT plant_id FROM plant_audit').get()).toEqual({ plant_id: 1 });
    expect(db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(1, 'New').lastInsertRowid).toBe(51);
  });

  it('creates stable, distinct mappings for new authentication identities', async () => {
    const db = createDb();
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('legacy', 'legacy-hash');
    await runMigrations(db, 'up');
    db.prepare(
      'INSERT INTO auth_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('auth-user', 'New user', 'user@example.test', 0, 0, 0);

    const creator = db.prepare('SELECT id, auth_user_id FROM plant_creators WHERE auth_user_id = ?').get('auth-user');
    expect(creator).toEqual({ id: 2, auth_user_id: 'auth-user' });
    db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(2, 'New plant');
    expect(db.prepare('SELECT user_id FROM plants').get()).toEqual({ user_id: 2 });
    await runMigrations(db, 'down');
    await expect(runMigrations(db, 'down')).rejects.toThrow('Cannot remove creator mappings');
    expect(db.prepare('SELECT id FROM plant_creators WHERE auth_user_id = ?').get('auth-user')).toEqual({ id: 2 });
  });

  it('preserves the ID sequence when all previous plants were deleted', async () => {
    const db = createDb();
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('legacy', 'legacy-hash');
    db.prepare('INSERT INTO plants (id, user_id, name) VALUES (?, ?, ?)').run(50, 1, 'Deleted plant');
    db.prepare('DELETE FROM plants').run();

    await runMigrations(db, 'up');

    expect(db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(1, 'New plant').lastInsertRowid).toBe(51);
  });

  it('restores legacy ownership on rollback when no authentication identities exist', async () => {
    const db = createDb();
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('legacy', 'legacy-hash');
    db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(1, 'Plant');
    await runMigrations(db, 'up');

    await runMigrations(db, 'down');
    await runMigrations(db, 'down');

    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    expect(db.prepare('SELECT user_id, name FROM plants').get()).toEqual({ user_id: 1, name: 'Plant' });
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'plant_creators'").get()).toBeUndefined();
  });

  it('aborts on pre-existing foreign-key violations without altering the database', async () => {
    const db = createDb();
    db.pragma('foreign_keys = OFF');
    db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(999, 'Orphan');
    db.pragma('foreign_keys = ON');

    await expect(runMigrations(db, 'up')).rejects.toThrow('Foreign key violations prevent migration');
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'plant_creators'").get()).toBeUndefined();
    expect(db.prepare('SELECT user_id, name FROM plants').get()).toEqual({ user_id: 999, name: 'Orphan' });
    expect(db.prepare('SELECT name FROM migrations ORDER BY id').all()).toEqual([
      { name: '001_seed_admin' },
      { name: '002_better_auth' },
    ]);
  });

  it('checks for violations before running earlier pending migrations', async () => {
    const db = new Database(':memory:');
    databases.push(db);
    db.pragma('foreign_keys = OFF');
    buildTables(db);
    db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(999, 'Orphan');
    db.pragma('foreign_keys = ON');

    await expect(runMigrations(db, 'up')).rejects.toThrow('Foreign key violations prevent migration');
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'auth_user'").get()).toBeUndefined();
    expect(db.prepare('SELECT name FROM migrations').all()).toEqual([]);
    expect(db.prepare('SELECT user_id, name FROM plants').get()).toEqual({ user_id: 999, name: 'Orphan' });
  });
});

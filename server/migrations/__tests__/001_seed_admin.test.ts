import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { buildTables } from '~/server/utils/db_build';
import { seedPlantData } from '~/server/utils/db_seed_development';
import { down, up } from '../001_seed_admin';

describe('retired 001_seed_admin migration', () => {
  it('does not create a legacy account or require administrator credentials', () => {
    const db = new Database(':memory:');
    buildTables(db);

    up(db);

    expect(db.prepare('SELECT COUNT(*) AS count FROM users').get()).toEqual({ count: 0 });
    db.close();
  });

  it('does not delete previously seeded users on rollback', () => {
    const db = new Database(':memory:');
    buildTables(db);
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('admin', 'legacy-hash');

    down(db);

    expect(db.prepare('SELECT username FROM users').get()).toEqual({ username: 'admin' });
    db.close();
  });

  it('refuses to seed plants for a missing legacy creator without deleting existing data', () => {
    const db = new Database(':memory:');
    buildTables(db);
    db.prepare('INSERT INTO users (id, username, password) VALUES (?, ?, ?)').run(2, 'existing', 'legacy-hash');
    db.prepare('INSERT INTO plants (user_id, name) VALUES (?, ?)').run(2, 'Existing plant');

    expect(() => seedPlantData(db, 1)).toThrow('Cannot seed plants: the requested creator does not exist');
    expect(db.prepare('SELECT name FROM plants').get()).toEqual({ name: 'Existing plant' });
    db.close();
  });
});

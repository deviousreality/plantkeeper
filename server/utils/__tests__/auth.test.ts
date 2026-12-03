// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { up } from '~/server/migrations/002_better_auth';
import { up as createMetadata } from '~/server/migrations/004_database_metadata';
import { buildTables } from '~/server/utils/db_build';
import { runMigrations } from '~/server/utils/migrations';
import { createAuth, createAuthFromEnv } from '../auth';
import { hashPassword, verifyPassword } from '../password-hash';
import { MAX_PASSWORD_LENGTH, validatePassword } from '../password-policy';

describe('Better Auth configuration', () => {
  const databases: Database.Database[] = [];
  const origin = 'https://plantkeeper.example.test';
  const secret = randomBytes(32).toString('base64');

  function createDb(): Database.Database {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    buildTables(db);
    up(db);
    createMetadata(db);
    db.prepare('INSERT INTO database_metadata (key, value) VALUES (?, ?)').run('auth_database', 'fresh-v1');
    databases.push(db);
    return db;
  }

  afterEach(() => {
    for (const db of databases.splice(0)) db.close();
  });

  it('rejects missing secrets and invalid trusted origins', () => {
    const db = createDb();
    expect(() => createAuth(db, '', origin)).toThrow('BETTER_AUTH_SECRET');
    expect(() => createAuthFromEnv(db, {})).toThrow('BETTER_AUTH_SECRET');
    expect(() => createAuthFromEnv(db, { BETTER_AUTH_SECRET: secret })).toThrow('BETTER_AUTH_URL');
    expect(() => createAuth(db, secret, 'http://plantkeeper.example.test')).toThrow('BETTER_AUTH_URL');
    expect(() => createAuth(db, secret, `${origin}/path`)).toThrow('BETTER_AUTH_URL');
    for (const invalid of ['', '0', '-1', '1.5', '257', 'abc']) {
      expect(() =>
        createAuthFromEnv(db, { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: origin, PASSWORD_MIN_LENGTH: invalid })
      ).toThrow('PASSWORD_MIN_LENGTH');
    }
  });

  it('refuses to activate on an unmarked database or one containing legacy users', () => {
    const db = createDb();
    db.prepare("DELETE FROM database_metadata WHERE key = 'auth_database'").run();
    expect(() => createAuthFromEnv(db, { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: origin })).toThrow(
      'explicitly initialized fresh database'
    );
    db.prepare('INSERT INTO database_metadata (key, value) VALUES (?, ?)').run('auth_database', 'fresh-v1');
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('legacy', 'legacy-hash');
    expect(() => createAuthFromEnv(db, { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: origin })).toThrow(
      'containing legacy accounts'
    );
  });

  it('registers with an unverified email and signs in case-insensitively with secure cookies', async () => {
    const db = createDb();
    const auth = createAuth(db, secret, origin);
    const post = (path: string, body: object) =>
      auth.handler(
        new Request(`${origin}/api/auth/${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin },
          body: JSON.stringify(body),
        })
      );

    const registration = await post('sign-up/email', {
      name: 'Example',
      username: 'Example',
      email: 'example@example.test',
      password: 'a long test password',
    });
    expect(registration.status).toBe(200);
    expect(db.prepare('SELECT username, emailVerified FROM auth_user').get()).toEqual({
      username: 'example',
      emailVerified: 0,
    });
    expect(registration.headers.get('set-cookie')).toMatch(/httponly/i);
    expect(registration.headers.get('set-cookie')).toMatch(/secure/i);
    const cookie = registration.headers.get('set-cookie')?.split(';')[0];
    if (!cookie) throw new Error('Registration did not issue a session cookie');

    const restartedAuth = createAuthFromEnv(db, { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: origin });
    const request = new Request(`${origin}/api/auth/get-session`, { headers: { cookie } });
    const session = await restartedAuth.handler(request);
    expect((await session.json()).user.username).toBe('example');

    const login = await post('sign-in/username', { username: 'EXAMPLE', password: 'a long test password' });
    expect(login.status).toBe(200);
    expect(login.headers.get('set-cookie')).toMatch(/httponly/i);
    expect(login.headers.get('set-cookie')).toMatch(/secure/i);
    const emailLogin = await post('sign-in/email', {
      email: 'example@example.test',
      password: 'a long test password',
    });
    expect(emailLogin.status).toBe(404);
  });

  it('rejects registration without a username', async () => {
    const db = createDb();
    const auth = createAuth(db, secret, origin);
    const response = await auth.handler(
      new Request(`${origin}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ name: 'Example', email: 'example@example.test', password: 'a long test password' }),
      })
    );
    expect(response.status).toBe(400);
    expect(db.prepare('SELECT COUNT(*) AS count FROM auth_user').get()).toEqual({ count: 0 });
  });

  it('applies a raised minimum to new passwords without blocking existing sign-ins', async () => {
    const db = createDb();
    const oldAuth = createAuth(db, secret, origin);
    const request = (path: string, body: object, cookie?: string) =>
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) },
        body: JSON.stringify(body),
      });

    const registration = await oldAuth.handler(
      request('sign-up/email', {
        name: 'Example',
        username: 'example',
        email: 'example@example.test',
        password: 'short123',
      })
    );
    expect(registration.status).toBe(200);

    const updatedAuth = createAuth(db, secret, origin, 12);
    const login = await updatedAuth.handler(request('sign-in/username', { username: 'example', password: 'short123' }));
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')?.split(';')[0];
    if (!cookie) throw new Error('Login did not issue a session cookie');

    const change = await updatedAuth.handler(
      request('change-password', { currentPassword: 'short123', newPassword: 'short456' }, cookie)
    );
    expect(change.status).toBe(400);
    const rejected = await updatedAuth.handler(
      request('sign-up/email', {
        name: 'Other',
        username: 'other',
        email: 'other@example.test',
        password: 'short456',
      })
    );
    expect(rejected.status).toBe(400);
    const accepted = await updatedAuth.handler(
      request('sign-up/email', {
        name: 'Other',
        username: 'other',
        email: 'other@example.test',
        password: 'longenough12',
      })
    );
    expect(accepted.status).toBe(200);
    const commonChange = await updatedAuth.handler(
      request('change-password', { currentPassword: 'short123', newPassword: 'password1234' }, cookie)
    );
    expect(commonChange.status).toBe(400);
    const validChange = await updatedAuth.handler(
      request('change-password', { currentPassword: 'short123', newPassword: 'New secure 🌱 passphrase' }, cookie)
    );
    expect(validChange.status).toBe(200);
    expect(
      (
        await updatedAuth.handler(
          request('sign-in/username', { username: 'example', password: 'New secure 🌱 passphrase' })
        )
      ).status
    ).toBe(200);
  });

  it('rejects common passwords and preserves long Unicode passphrases without truncation', async () => {
    const db = createDb();
    const auth = createAuth(db, secret, origin);
    const post = (path: string, body: object) =>
      auth.handler(
        new Request(`${origin}/api/auth/${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin },
          body: JSON.stringify(body),
        })
      );
    const rejected = await post('sign-up/email', {
      username: 'example',
      name: 'Example',
      email: 'example@example.test',
      password: 'PASSWORD123',
    });

    expect(rejected.status).toBe(400);
    expect(db.prepare('SELECT COUNT(*) AS count FROM auth_user').get()).toEqual({ count: 0 });

    const password = `${'🌱 long phrase '.repeat(8)}one`;
    const registered = await post('sign-up/email', {
      username: 'example',
      name: 'Example',
      email: 'example@example.test',
      password,
    });
    expect(registered.status).toBe(200);
    const stored = db.prepare<[], { password: string }>('SELECT password FROM auth_account').get();
    expect(stored?.password).toMatch(/^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
    expect((await post('sign-in/username', { username: 'example', password })).status).toBe(200);
    expect(
      (await post('sign-in/username', { username: 'example', password: `${'🌱 long phrase '.repeat(8)}two` })).status
    ).toBe(401);
  });

  it('uses unique salts, supports the maximum password length, and rejects malformed hashes', async () => {
    const password = 'passphrase '.repeat(23) + 'abc';
    expect(password.length).toBe(MAX_PASSWORD_LENGTH);
    expect(() => validatePassword(password, 8)).not.toThrow();
    expect(() => validatePassword(`${password}x`, 8)).toThrow('at most 256');
    const first = await hashPassword(password);
    const second = await hashPassword(password);
    expect(first).not.toBe(second);
    expect(await verifyPassword({ hash: first, password })).toBe(true);
    await expect(verifyPassword({ hash: 'scrypt$32768$8$3$bad$bad', password })).rejects.toThrow(
      'Invalid stored password hash'
    );
  });

  it('retains the same creator identity across sessions and database reopen', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plantkeeper-creator-session-'));
    const filename = join(dir, 'test.db');
    let db = new Database(filename);
    try {
      db.pragma('foreign_keys = ON');
      buildTables(db);
      await runMigrations(db, 'up');
      const auth = createAuth(db, secret, origin);
      const registration = await auth.handler(
        new Request(`${origin}/api/auth/sign-up/email`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin },
          body: JSON.stringify({
            username: 'example',
            name: 'Example',
            email: 'example@example.test',
            password: 'a long test password',
          }),
        })
      );
      expect(registration.status).toBe(200);
      const creator = db
        .prepare<[], { id: number; auth_user_id: string }>('SELECT id, auth_user_id FROM plant_creators')
        .get();
      expect(creator).toBeDefined();
      db.close();
      db = new Database(filename);

      const restarted = createAuth(db, secret, origin);
      const login = await restarted.handler(
        new Request(`${origin}/api/auth/sign-in/username`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin },
          body: JSON.stringify({ username: 'EXAMPLE', password: 'a long test password' }),
        })
      );
      expect(login.status).toBe(200);
      const user = (await login.json()).user;
      expect(user.id).toBe(creator?.auth_user_id);
      expect(db.prepare('SELECT id, auth_user_id FROM plant_creators').get()).toEqual(creator);
    } finally {
      if (db.open) db.close();
      unlinkSync(filename);
      rmdirSync(dir);
    }
  });
});

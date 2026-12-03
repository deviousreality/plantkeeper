// @vitest-environment node
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { up } from '~/server/migrations/002_better_auth';
import { buildTables } from '~/server/utils/db_build';
import { createAuth } from '../auth';
import { bootstrapAdministrator } from '../auth-bootstrap';
import { handleAuthRequest } from '../auth-handler';

describe('authentication HTTP boundary', () => {
  it('only exposes approved routes and prevents restricted sessions from switching accounts', async () => {
    const db = new Database(':memory:');
    try {
      buildTables(db);
      up(db);
      const origin = 'https://plantkeeper.example.test';
      const auth = createAuth(db, randomBytes(32).toString('base64'), origin);
      const spoofedHost = await handleAuthRequest(db, auth, new Request('https://attacker.example/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin: 'https://attacker.example', 'x-plantkeeper-client-ip': '192.0.2.1' },
      }), '127.0.0.1');
      expect(spoofedHost.status).toBe(403);
      const call = (path: string, method: string, body?: object, cookie?: string) =>
        handleAuthRequest(
          db,
          auth,
          new Request(`${origin}/api/auth/${path}`, {
            method,
            headers: {
              origin,
              'content-type': 'application/json',
              'x-plantkeeper-client-ip': '192.0.2.1',
              ...(cookie ? { cookie } : {}),
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
          }),
          '127.0.0.1'
        );
      const elevated = await call('sign-up/email', 'POST', {
        username: 'example',
        name: 'Example',
        email: 'example@example.test',
        password: 'a secure original passphrase',
        role: 'admin',
      });
      expect(elevated.status).toBe(400);
      expect(db.prepare('SELECT COUNT(*) AS count FROM auth_user').get()).toEqual({ count: 0 });
      const registered = await call('sign-up/email', 'POST', {
        username: 'example',
        name: 'Example',
        email: 'example@example.test',
        password: 'a secure original passphrase',
      });
      expect(registered.status).toBe(200);
      expect(db.prepare('SELECT role FROM auth_user').get()).toEqual({ role: 'user' });
      const cookie = registered.headers.get('set-cookie')?.split(';')[0];
      if (!cookie) throw new Error('Registration did not issue a session cookie');
      for (const path of ['sign-in/email', 'change-password', 'admin/set-user-password', 'admin/set-role']) {
        expect((await call(path, 'POST', {}, cookie)).status).toBe(404);
      }
      expect((await call('get-session', 'POST', {}, cookie)).status).toBe(404);
      db.prepare('UPDATE auth_user SET mustChangePassword = 1').run();
      expect((await call('get-session', 'GET', undefined, cookie)).status).toBe(200);
      expect((await call('sign-in/username', 'POST', { username: 'example', password: 'x' }, cookie)).status).toBe(403);
      expect((await call('sign-up/email', 'POST', {}, cookie)).status).toBe(403);
      expect((await call('sign-out', 'POST', {}, cookie)).status).toBe(200);
      expect(() => bootstrapAdministrator(db, 'missing')).toThrow('User not found');
      bootstrapAdministrator(db, 'EXAMPLE');
      expect(db.prepare('SELECT role FROM auth_user').get()).toEqual({ role: 'admin' });
      expect(() => bootstrapAdministrator(db, 'example')).toThrow('administrator already exists');
    } finally {
      db.close();
    }
  });
});

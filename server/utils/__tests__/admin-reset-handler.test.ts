// @vitest-environment node
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { buildTables } from '~/server/utils/db_build';
import { runMigrations } from '~/server/utils/migrations';
import { handleAdminReset } from '../admin-reset-handler';
import { createAuth } from '../auth';
import { bootstrapAdministrator } from '../auth-bootstrap';
import { requireVerifiedSession } from '../auth-session';
import { createCsrfToken } from '../csrf';

describe('administrator password reset', () => {
  it('requires an administrator and CSRF before revoking the target sessions', async () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    try {
      buildTables(db);
      await runMigrations(db, 'up');
      const origin = 'https://plantkeeper.example.test';
      const secret = randomBytes(32).toString('base64');
      const auth = createAuth(db, secret, origin);
      const register = async (username: string) => {
        const response = await auth.handler(
          new Request(`${origin}/api/auth/sign-up/email`, {
            method: 'POST',
            headers: { origin, 'content-type': 'application/json' },
            body: JSON.stringify({
              username,
              name: username,
              email: `${username}@example.test`,
              password: `a secure ${username} passphrase`,
            }),
          })
        );
        expect(response.status).toBe(200);
        const cookie = response.headers.get('set-cookie')?.split(';')[0];
        if (!cookie) throw new Error('Registration did not issue a session cookie');
        return cookie;
      };
      const adminCookie = await register('administrator');
      const userCookie = await register('ordinary');
      bootstrapAdministrator(db, 'administrator');
      const admin = await requireVerifiedSession(db, auth, new Headers({ cookie: adminCookie }));
      const user = await requireVerifiedSession(db, auth, new Headers({ cookie: userCookie }));
      const before = db.prepare('SELECT password FROM auth_account WHERE userId = ?').get(user.authUserId);
      const request = (cookie: string, csrf?: string, requestOrigin = origin) =>
        new Request(`${origin}/api/admin/reset-password`, {
          method: 'POST',
          headers: {
            cookie,
            origin: requestOrigin,
            'content-type': 'application/json',
            ...(csrf ? { 'x-csrf-token': csrf } : {}),
          },
          body: JSON.stringify({ username: 'ordinary', newPassword: 'a temporary secure passphrase' }),
        });
      await expect(
        handleAdminReset(db, auth, request(userCookie, createCsrfToken(secret, user.sessionId)), secret, origin, 8)
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(handleAdminReset(db, auth, request(adminCookie), secret, origin, 8)).rejects.toMatchObject({
        statusCode: 403,
      });
      const token = createCsrfToken(secret, admin.sessionId);
      await expect(
        handleAdminReset(db, auth, request(adminCookie, token, 'https://attacker.example'), secret, origin, 8)
      ).rejects.toMatchObject({ statusCode: 403 });
      expect(db.prepare('SELECT password FROM auth_account WHERE userId = ?').get(user.authUserId)).toEqual(before);
      expect((await handleAdminReset(db, auth, request(adminCookie, token), secret, origin, 8)).status).toBe(200);
      await expect(requireVerifiedSession(db, auth, new Headers({ cookie: userCookie }))).rejects.toMatchObject({
        statusCode: 401,
      });
      expect(db.prepare('SELECT mustChangePassword FROM auth_user WHERE id = ?').get(user.authUserId)).toEqual({
        mustChangePassword: 1,
      });
    } finally {
      db.close();
    }
  }, 15_000);
});

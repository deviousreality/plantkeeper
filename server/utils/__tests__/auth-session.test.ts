// @vitest-environment node
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { buildTables } from '~/server/utils/db_build';
import { runMigrations } from '~/server/utils/migrations';
import { createAuth } from '../auth';
import { resetUserPassword } from '../auth-recovery';
import { requireVerifiedSession } from '../auth-session';
import { signInWithCredentialRecheck } from '../auth-sign-in';
import { createCsrfToken, requireCsrf } from '../csrf';
import { handlePasswordChange } from '../password-change-handler';

describe('verified application sessions', () => {
  it('enforces revocation and must-change state using the persistent creator mapping', async () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    try {
      buildTables(db);
      await runMigrations(db, 'up');
      const origin = 'https://plantkeeper.example.test';
      const secret = randomBytes(32).toString('base64');
      const auth = createAuth(db, secret, origin);
      const request = (path: string, body: object) =>
        new Request(`${origin}/api/auth/${path}`, {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
      const register = await auth.handler(
        request('sign-up/email', {
          username: 'example',
          name: 'Example',
          email: 'example@example.test',
          password: 'a secure original passphrase',
        })
      );
      expect(register.status).toBe(200);
      const oldCookie = register.headers.get('set-cookie')?.split(';')[0];
      if (!oldCookie) throw new Error('Registration did not issue a session cookie');
      const original = await requireVerifiedSession(db, auth, new Headers({ cookie: oldCookie }));
      const token = createCsrfToken(secret, original.sessionId);
      expect(() =>
        requireCsrf(
          new Request(`${origin}/api/plants`, { method: 'POST', headers: { origin, 'x-csrf-token': token } }),
          secret,
          original.sessionId,
          origin
        )
      ).not.toThrow();

      await resetUserPassword(db, original.authUserId, 'temporary secure passphrase', 8);
      await expect(requireVerifiedSession(db, auth, new Headers({ cookie: oldCookie }))).rejects.toMatchObject({
        statusCode: 401,
      });
      const login = await signInWithCredentialRecheck(
        db,
        auth,
        request('sign-in/username', { username: 'example', password: 'temporary secure passphrase' })
      );
      expect(login.status).toBe(200);
      const newCookie = login.headers.get('set-cookie')?.split(';')[0];
      if (!newCookie) throw new Error('Login did not issue a session cookie');
      const headers = new Headers({ cookie: newCookie });
      await expect(requireVerifiedSession(db, auth, headers)).rejects.toMatchObject({ statusCode: 403 });
      const temporary = await requireVerifiedSession(db, auth, headers, true);
      expect(temporary.id).toBe(original.id);
      expect(temporary.mustChangePassword).toBe(true);
      expect(() =>
        requireCsrf(
          new Request(`${origin}/api/plants`, { method: 'POST', headers: { origin, 'x-csrf-token': token } }),
          secret,
          temporary.sessionId,
          origin
        )
      ).toThrow('Invalid CSRF token');
      const change = (csrf?: string, requestOrigin = origin) =>
        new Request(`${origin}/api/password/change`, {
          method: 'POST',
          headers: {
            cookie: newCookie,
            origin: requestOrigin,
            'content-type': 'application/json',
            ...(csrf ? { 'x-csrf-token': csrf } : {}),
          },
          body: JSON.stringify({
            currentPassword: 'temporary secure passphrase',
            newPassword: 'a replacement secure passphrase',
          }),
        });
      await expect(handlePasswordChange(db, auth, change(), secret, origin, 8)).rejects.toMatchObject({
        statusCode: 403,
      });
      const csrf = createCsrfToken(secret, temporary.sessionId);
      await expect(
        handlePasswordChange(db, auth, change(csrf, 'https://attacker.example'), secret, origin, 8)
      ).rejects.toMatchObject({ statusCode: 403 });
      expect((await requireVerifiedSession(db, auth, headers, true)).mustChangePassword).toBe(true);
      expect((await handlePasswordChange(db, auth, change(csrf), secret, origin, 8)).status).toBe(200);
      expect((await requireVerifiedSession(db, auth, headers)).mustChangePassword).toBe(false);
      db.prepare('UPDATE auth_user SET mustChangePassword = NULL WHERE id = ?').run(original.authUserId);
      await expect(requireVerifiedSession(db, auth, headers)).rejects.toThrow('invalid password-change state');
    } finally {
      db.close();
    }
  }, 15_000);
});

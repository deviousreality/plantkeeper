// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import { up } from '~/server/migrations/002_better_auth';
import { buildTables } from '~/server/utils/db_build';
import { createAuth } from '../auth';
import { bootstrapAdministrator } from '../auth-bootstrap';
import { changeUserPassword, resetUserPassword } from '../auth-recovery';
import { signInWithCredentialRecheck } from '../auth-sign-in';

const gate = vi.hoisted(() => ({
  afterVerification: undefined as (() => Promise<void>) | undefined,
  afterHash: undefined as (() => Promise<void>) | undefined,
}));
vi.mock('../password-hash', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../password-hash')>();
  return {
    ...actual,
    hashPassword: async (password: string) => {
      const hash = await actual.hashPassword(password);
      if (gate.afterHash) await gate.afterHash();
      return hash;
    },
    verifyPassword: async (input: { hash: string; password: string }) => {
      const verified = await actual.verifyPassword(input);
      if (gate.afterVerification) await gate.afterVerification();
      return verified;
    },
  };
});

describe('password recovery transaction', () => {
  const origin = 'https://plantkeeper.example.test';
  const secret = randomBytes(32).toString('base64');
  const oldPassword = 'Old secure passphrase 🌱';
  const newPassword = 'Temporary secure passphrase 🌱';

  function request(path: string, body: object): Request {
    return new Request(`${origin}/api/auth/${path}`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  it('revokes an old-password sign-in that finishes after a reset from another connection', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plantkeeper-auth-reset-'));
    const filename = join(dir, 'test.db');
    const db = new Database(filename);
    let operator: Database.Database | undefined;
    try {
      buildTables(db);
      up(db);
      const auth = createAuth(db, secret, origin);
      const registration = await auth.handler(
        request('sign-up/email', {
          username: 'example',
          name: 'Example',
          email: 'example@example.test',
          password: oldPassword,
        })
      );
      expect(registration.status).toBe(200);
      const registered = await registration.json();
      const userId: string = registered.user.id;
      const oldCookie = registration.headers.get('set-cookie')?.split(';')[0];
      if (!oldCookie) throw new Error('Registration did not issue a session cookie');

      let markVerified = () => {};
      let resume = () => {};
      const verified = new Promise<void>((resolve) => {
        markVerified = resolve;
      });
      const paused = new Promise<void>((resolve) => {
        resume = resolve;
      });
      gate.afterVerification = async () => {
        markVerified();
        await paused;
      };
      const login = signInWithCredentialRecheck(
        db,
        auth,
        request('sign-in/username', { username: 'EXAMPLE', password: oldPassword })
      );
      await verified;
      operator = new Database(filename);
      await resetUserPassword(operator, userId, newPassword, 8);
      gate.afterVerification = undefined;
      resume();

      const staleLogin = await login;
      expect(staleLogin.status).toBe(401);
      expect(staleLogin.headers.has('set-cookie')).toBe(false);
      expect(db.prepare('SELECT COUNT(*) AS count FROM auth_session').get()).toEqual({ count: 0 });
      expect(db.prepare('SELECT mustChangePassword FROM auth_user WHERE id = ?').get(userId)).toEqual({
        mustChangePassword: 1,
      });
      const oldSession = await auth.handler(
        new Request(`${origin}/api/auth/get-session`, { headers: { cookie: oldCookie } })
      );
      expect(await oldSession.json()).toBeNull();
      const rejectedOldPassword = await signInWithCredentialRecheck(
        db,
        auth,
        request('sign-in/username', { username: 'example', password: oldPassword })
      );
      expect(rejectedOldPassword.status).toBe(401);
      const newLogin = await signInWithCredentialRecheck(
        db,
        auth,
        request('sign-in/username', { username: 'example', password: newPassword })
      );
      expect(newLogin.status).toBe(200);
      const newSession: { token: string } = await newLogin.json();
      await expect(
        changeUserPassword(db, userId, 'invalid', newPassword, 'Another secure passphrase', 8)
      ).rejects.toThrow('Invalid or expired session');
      await expect(
        changeUserPassword(db, userId, newSession.token, 'incorrect password', 'Another secure passphrase', 8)
      ).rejects.toThrow('Current password is incorrect');
      expect(db.prepare('SELECT mustChangePassword FROM auth_user WHERE id = ?').get(userId)).toEqual({
        mustChangePassword: 1,
      });
      await changeUserPassword(db, userId, newSession.token, newPassword, 'Another secure passphrase', 8);
      expect(db.prepare('SELECT mustChangePassword FROM auth_user WHERE id = ?').get(userId)).toEqual({
        mustChangePassword: 0,
      });
      expect(
        (
          await signInWithCredentialRecheck(
            db,
            auth,
            request('sign-in/username', { username: 'example', password: 'Another secure passphrase' })
          )
        ).status
      ).toBe(200);
    } finally {
      gate.afterVerification = undefined;
      operator?.close();
      db.close();
      unlinkSync(filename);
      rmdirSync(dir);
    }
  }, 15_000);

  it('rolls back the password and must-change flag if session revocation fails', async () => {
    const db = new Database(':memory:');
    try {
      buildTables(db);
      up(db);
      const auth = createAuth(db, secret, origin);
      const registration = await auth.handler(
        request('sign-up/email', {
          username: 'example',
          name: 'Example',
          email: 'example@example.test',
          password: oldPassword,
        })
      );
      expect(registration.status).toBe(200);
      const userId: string = (await registration.json()).user.id;
      const accountBefore = db.prepare('SELECT password FROM auth_account WHERE userId = ?').get(userId);
      await expect(resetUserPassword(db, userId, 'password123', 8)).rejects.toThrow('too common');
      expect(db.prepare('SELECT password FROM auth_account WHERE userId = ?').get(userId)).toEqual(accountBefore);
      db.exec(`CREATE TRIGGER reject_session_delete BEFORE DELETE ON auth_session BEGIN
        SELECT RAISE(ABORT, 'revocation failed');
      END`);

      await expect(resetUserPassword(db, userId, newPassword, 8)).rejects.toThrow('revocation failed');
      expect(db.prepare('SELECT password FROM auth_account WHERE userId = ?').get(userId)).toEqual(accountBefore);
      expect(db.prepare('SELECT mustChangePassword FROM auth_user WHERE id = ?').get(userId)).toEqual({
        mustChangePassword: 0,
      });
      expect(db.prepare('SELECT COUNT(*) AS count FROM auth_session').get()).toEqual({ count: 1 });
      db.exec('DROP TRIGGER reject_session_delete');
      await resetUserPassword(db, userId, newPassword, 8);
      expect(db.prepare('SELECT mustChangePassword FROM auth_user WHERE id = ?').get(userId)).toEqual({
        mustChangePassword: 1,
      });
      expect(db.prepare('SELECT COUNT(*) AS count FROM auth_session').get()).toEqual({ count: 0 });
    } finally {
      db.close();
    }
  });

  it('cannot overwrite a reset that occurs during a user password change', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plantkeeper-auth-change-'));
    const filename = join(dir, 'test.db');
    const db = new Database(filename);
    let operator: Database.Database | undefined;
    let resume = () => {};
    try {
      buildTables(db);
      up(db);
      const auth = createAuth(db, secret, origin);
      const registration = await auth.handler(
        request('sign-up/email', {
          username: 'example',
          name: 'Example',
          email: 'example@example.test',
          password: oldPassword,
        })
      );

      expect(registration.status).toBe(200);
      const registered: { user: { id: string }; token: string } = await registration.json();
      let markVerified = () => {};
      const verified = new Promise<void>((resolve) => {
        markVerified = resolve;
      });
      const paused = new Promise<void>((resolve) => {
        resume = resolve;
      });
      gate.afterVerification = async () => {
        markVerified();
        await paused;
      };
      const change = changeUserPassword(
        db,
        registered.user.id,
        registered.token,
        oldPassword,
        'Changed secure passphrase',
        8
      );
      await verified;
      operator = new Database(filename);
      await resetUserPassword(operator, registered.user.id, newPassword, 8);
      gate.afterVerification = undefined;
      resume();
      await expect(change).rejects.toThrow('Session or password changed');
      expect(db.prepare('SELECT mustChangePassword FROM auth_user WHERE id = ?').get(registered.user.id)).toEqual({
        mustChangePassword: 1,
      });
      expect(db.prepare('SELECT COUNT(*) AS count FROM auth_session').get()).toEqual({ count: 0 });
      expect(
        (
          await signInWithCredentialRecheck(
            db,
            auth,
            request('sign-in/username', { username: 'example', password: newPassword })
          )
        ).status
      ).toBe(200);
    } finally {
      gate.afterVerification = undefined;
      resume();
      operator?.close();
      db.close();
      unlinkSync(filename);
      rmdirSync(dir);
    }
  }, 15_000);

  it('rejects a reset if the administrator loses authorization while hashing', async () => {
    const db = new Database(':memory:');
    let resume = () => {};
    try {
      buildTables(db);
      up(db);
      const auth = createAuth(db, secret, origin);
      const register = async (username: string) => {
        const response = await auth.handler(
          request('sign-up/email', {
            username,
            name: username,
            email: `${username}@example.test`,
            password: `a secure ${username} passphrase`,
          })
        );
        expect(response.status).toBe(200);
        const result: { user: { id: string }; token: string } = await response.json();
        return result;
      };
      const admin = await register('administrator');
      const target = await register('target');
      bootstrapAdministrator(db, 'administrator');
      const before = db.prepare('SELECT password FROM auth_account WHERE userId = ?').get(target.user.id);
      let markHashed = () => {};
      const hashed = new Promise<void>((resolve) => {
        markHashed = resolve;
      });
      const paused = new Promise<void>((resolve) => {
        resume = resolve;
      });
      gate.afterHash = async () => {
        markHashed();
        await paused;
      };
      const reset = resetUserPassword(db, target.user.id, newPassword, 8, {
        adminUserId: admin.user.id,
        sessionToken: admin.token,
      });
      await hashed;
      db.prepare("UPDATE auth_user SET role = 'user' WHERE id = ?").run(admin.user.id);
      gate.afterHash = undefined;
      resume();
      await expect(reset).rejects.toThrow('Administrator session is no longer authorized');
      expect(db.prepare('SELECT password FROM auth_account WHERE userId = ?').get(target.user.id)).toEqual(before);
    } finally {
      gate.afterHash = undefined;
      resume();
      db.close();
    }
  }, 15_000);
});

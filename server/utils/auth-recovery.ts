import type Database from 'better-sqlite3';
import { hashPassword, verifyPassword } from './password-hash';
import { validatePassword } from './password-policy';

export class PasswordChangeError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 400 | 401
  ) {
    super(message);
  }
}

export class RecoveryAuthorizationError extends Error {}

interface RecoveryAuthorization {
  adminUserId: string;
  sessionToken: string;
}

export async function resetUserPassword(
  db: Database.Database,
  userId: string,
  password: string,
  minimumPasswordLength: number,
  authorization?: RecoveryAuthorization
): Promise<void> {
  validatePassword(password, minimumPasswordLength);
  const hash = await hashPassword(password);
  db.transaction(() => {
    if (authorization) {
      const admin = db
        .prepare(
          `SELECT 1 FROM auth_user AS user
           JOIN auth_session AS session ON session.userId = user.id
           WHERE user.id = ? AND user.role = 'admin' AND user.mustChangePassword = 0
             AND session.token = ? AND session.expiresAt > ?`
        )
        .get(authorization.adminUserId, authorization.sessionToken, Date.now());
      if (!admin) throw new RecoveryAuthorizationError('Administrator session is no longer authorized');
    }
    const accounts = db
      .prepare<[string], { id: string }>("SELECT id FROM auth_account WHERE userId = ? AND providerId = 'credential'")
      .all(userId);
    if (accounts.length !== 1) throw new Error('User must have exactly one password account');
    const account = accounts[0];
    if (!account) throw new Error('Password account not found');
    db.prepare('UPDATE auth_account SET password = ?, updatedAt = ? WHERE id = ?').run(hash, Date.now(), account.id);
    const updated = db
      .prepare('UPDATE auth_user SET mustChangePassword = 1, updatedAt = ? WHERE id = ?')
      .run(Date.now(), userId);
    if (updated.changes !== 1) throw new Error('User not found');
    db.prepare('DELETE FROM auth_session WHERE userId = ?').run(userId);
  }).immediate();
}

export async function changeUserPassword(
  db: Database.Database,
  userId: string,
  sessionToken: string,
  currentPassword: string,
  newPassword: string,
  minimumPasswordLength: number
): Promise<void> {
  validatePassword(newPassword, minimumPasswordLength);
  const account = db
    .prepare<[string, string, number], { id: string; password: string | null }>(
      `SELECT account.id, account.password FROM auth_account AS account
       JOIN auth_session AS session ON session.userId = account.userId
       WHERE account.userId = ? AND account.providerId = 'credential'
         AND session.token = ? AND session.expiresAt > ?`
    )
    .get(userId, sessionToken, Date.now());
  if (!account?.password) throw new PasswordChangeError('Invalid or expired session', 401);
  if (!(await verifyPassword({ hash: account.password, password: currentPassword }))) {
    throw new PasswordChangeError('Current password is incorrect', 400);
  }
  const newHash = await hashPassword(newPassword);

  db.transaction(() => {
    const updated = db
      .prepare(
        `UPDATE auth_account SET password = ?, updatedAt = ?
         WHERE id = ? AND userId = ? AND password = ?
           AND EXISTS (
             SELECT 1 FROM auth_session WHERE token = ? AND userId = ? AND expiresAt > ?
           )`
      )
      .run(newHash, Date.now(), account.id, userId, account.password, sessionToken, userId, Date.now());
    if (updated.changes !== 1) throw new PasswordChangeError('Session or password changed; sign in again', 401);
    const user = db
      .prepare('UPDATE auth_user SET mustChangePassword = 0, updatedAt = ? WHERE id = ?')
      .run(Date.now(), userId);
    if (user.changes !== 1) throw new Error('User not found');
  }).immediate();
}

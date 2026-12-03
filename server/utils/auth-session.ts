import { createError } from 'h3';
import type Database from 'better-sqlite3';
import type { createAuth } from './auth';

export async function requireVerifiedSession(
  db: Database.Database,
  auth: ReturnType<typeof createAuth>,
  headers: Headers,
  allowPasswordChange = false
) {
  const result = await auth.api.getSession({ headers });
  if (!result) throw createError({ statusCode: 401, statusMessage: 'Unauthorized - Please log in' });
  if (typeof result.user.mustChangePassword !== 'boolean') {
    throw new Error('Authenticated user has an invalid password-change state');
  }
  if (result.user.mustChangePassword && !allowPasswordChange) {
    throw createError({ statusCode: 403, statusMessage: 'Password change required' });
  }
  const creator = db
    .prepare<[string], { id: number }>('SELECT id FROM plant_creators WHERE auth_user_id = ?')
    .get(result.user.id);
  if (!creator) throw new Error('Authenticated user has no plant creator mapping');
  if (!result.user.username) throw new Error('Authenticated user has no username');
  return {
    id: creator.id,
    authUserId: result.user.id,
    username: result.user.username,
    email: result.user.email,
    role: result.user.role,
    mustChangePassword: result.user.mustChangePassword,
    sessionId: result.session.id,
    sessionToken: result.session.token,
  };
}

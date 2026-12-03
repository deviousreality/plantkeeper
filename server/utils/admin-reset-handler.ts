import { createError } from 'h3';
import type Database from 'better-sqlite3';
import type { createAuth } from './auth';
import { RecoveryAuthorizationError, resetUserPassword } from './auth-recovery';
import { requireVerifiedSession } from './auth-session';
import { requireCsrf } from './csrf';
import { PasswordPolicyError } from './password-policy';

export async function handleAdminReset(
  db: Database.Database,
  auth: ReturnType<typeof createAuth>,
  request: Request,
  secret: string,
  origin: string,
  minimumPasswordLength: number
): Promise<Response> {
  if (request.method !== 'POST') throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  const session = await requireVerifiedSession(db, auth, request.headers);
  if (session.role !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Administrator required' });
  requireCsrf(request, secret, session.sessionId, origin);
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) throw createError({ statusCode: 400, statusMessage: 'Invalid request body' });
    throw error;
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('username' in body) ||
    typeof body.username !== 'string' ||
    !('newPassword' in body) ||
    typeof body.newPassword !== 'string'
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Username and temporary password are required' });
  }
  const user = db
    .prepare<[string], { id: string }>('SELECT id FROM auth_user WHERE username = ?')
    .get(body.username.toLowerCase());
  if (!user) throw createError({ statusCode: 404, statusMessage: 'User not found' });
  try {
    await resetUserPassword(db, user.id, body.newPassword, minimumPasswordLength, {
      adminUserId: session.authUserId,
      sessionToken: session.sessionToken,
    });
  } catch (error) {
    if (error instanceof PasswordPolicyError) throw createError({ statusCode: 400, statusMessage: error.message });
    if (error instanceof RecoveryAuthorizationError) {
      throw createError({ statusCode: 403, statusMessage: error.message });
    }
    throw error;
  }
  return Response.json({ success: true });
}

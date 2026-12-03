import { createError } from 'h3';
import type Database from 'better-sqlite3';
import type { createAuth } from './auth';
import { changeUserPassword, PasswordChangeError } from './auth-recovery';
import { requireVerifiedSession } from './auth-session';
import { requireCsrf } from './csrf';
import { PasswordPolicyError } from './password-policy';

export async function handlePasswordChange(
  db: Database.Database,
  auth: ReturnType<typeof createAuth>,
  request: Request,
  secret: string,
  origin: string,
  minimumPasswordLength: number
): Promise<Response> {
  if (request.method !== 'POST') throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  const session = await requireVerifiedSession(db, auth, request.headers, true);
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
    !('currentPassword' in body) ||
    typeof body.currentPassword !== 'string' ||
    !('newPassword' in body) ||
    typeof body.newPassword !== 'string'
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Current and new passwords are required' });
  }
  try {
    await changeUserPassword(
      db,
      session.authUserId,
      session.sessionToken,
      body.currentPassword,
      body.newPassword,
      minimumPasswordLength
    );
  } catch (error) {
    if (error instanceof PasswordPolicyError) throw createError({ statusCode: 400, statusMessage: error.message });
    if (error instanceof PasswordChangeError) {
      throw createError({ statusCode: error.statusCode, statusMessage: error.message });
    }
    throw error;
  }
  return Response.json({ success: true });
}

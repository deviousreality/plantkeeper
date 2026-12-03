import type Database from 'better-sqlite3';
import type { createAuth } from './auth';

interface Credential {
  userId: string;
  password: string | null;
}

export async function signInWithCredentialRecheck(
  db: Database.Database,
  auth: ReturnType<typeof createAuth>,
  request: Request
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.clone().json();
  } catch (error) {
    if (error instanceof SyntaxError) return auth.handler(request);
    throw error;
  }
  const username =
    typeof body === 'object' && body !== null && 'username' in body && typeof body.username === 'string'
      ? body.username.toLowerCase()
      : '';
  const credential = db
    .prepare<[string], Credential>(
      `SELECT account.userId, account.password FROM auth_user AS user
       JOIN auth_account AS account ON account.userId = user.id AND account.providerId = 'credential'
       WHERE user.username = ?`
    )
    .get(username);

  const response = await auth.handler(request);
  if (!response.ok) return response;
  const result: unknown = await response.clone().json();
  if (
    typeof result !== 'object' ||
    result === null ||
    !('token' in result) ||
    typeof result.token !== 'string' ||
    !('user' in result) ||
    typeof result.user !== 'object' ||
    result.user === null ||
    !('id' in result.user) ||
    typeof result.user.id !== 'string'
  ) {
    throw new Error('Username sign-in returned an invalid session response');
  }

  const { token } = result;
  const userId = result.user.id;
  const unchanged = db
    .transaction(() => {
      const current = db
        .prepare<
          [string],
          Credential
        >("SELECT userId, password FROM auth_account WHERE userId = ? AND providerId = 'credential'")
        .get(userId);
      if (credential?.userId === userId && credential.password !== null && current?.password === credential.password) {
        return true;
      }
      db.prepare('DELETE FROM auth_session WHERE token = ? AND userId = ?').run(token, userId);
      return false;
    })
    .immediate();

  if (!unchanged) {
    return Response.json({ message: 'Invalid username or password' }, { status: 401 });
  }
  return response;
}

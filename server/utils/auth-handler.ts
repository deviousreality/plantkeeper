import type Database from 'better-sqlite3';
import type { createAuth } from './auth';
import { createProxyAuthRequest } from './auth-proxy';
import { signInWithCredentialRecheck } from './auth-sign-in';

const allowedRoutes = new Map([
  ['/api/auth/sign-up/email', 'POST'],
  ['/api/auth/sign-in/username', 'POST'],
  ['/api/auth/get-session', 'GET'],
  ['/api/auth/sign-out', 'POST'],
]);

export async function handleAuthRequest(
  db: Database.Database,
  auth: ReturnType<typeof createAuth>,
  request: Request,
  remoteAddress: string | undefined
): Promise<Response> {
  const proxied = createProxyAuthRequest(request, remoteAddress);
  const path = new URL(proxied.url).pathname;
  if (allowedRoutes.get(path) !== proxied.method) {
    return Response.json({ message: 'Not found' }, { status: 404 });
  }
  if (proxied.method === 'POST' && proxied.headers.get('origin') !== auth.options.baseURL) {
    return Response.json({ message: 'Invalid request origin' }, { status: 403 });
  }
  if (path !== '/api/auth/get-session' && path !== '/api/auth/sign-out') {
    const session = await auth.api.getSession({ headers: proxied.headers });
    if (session && typeof session.user.mustChangePassword !== 'boolean') {
      throw new Error('Authenticated user has an invalid password-change state');
    }
    if (session?.user.mustChangePassword) {
      return Response.json({ message: 'Password change required' }, { status: 403 });
    }
  }
  if (path === '/api/auth/sign-in/username') return signInWithCredentialRecheck(db, auth, proxied);
  return auth.handler(proxied);
}

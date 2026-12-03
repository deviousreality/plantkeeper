import { getRequestURL } from 'h3';
import { db } from '../utils/db';
import { getServerAuth } from '../utils/server-auth';
import { requireVerifiedSession } from '../utils/auth-session';
import { requireCsrf } from '../utils/csrf';

export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname;
  if (!path.startsWith('/api/') || path.startsWith('/api/auth/')) return;
  if (['/api/security/session', '/api/security/csrf', '/api/security/policy'].includes(path)) return;
  if (event.method === 'OPTIONS') return;

  const headers = event.headers;
  const session = await requireVerifiedSession(
    db,
    getServerAuth(db),
    headers,
    path === '/api/security/password'
  );
  if (['GET', 'HEAD'].includes(event.method)) return;
  const request = new Request(process.env['BETTER_AUTH_URL']!, { method: event.method, headers });
  requireCsrf(request, process.env['BETTER_AUTH_SECRET']!, session.sessionId, process.env['BETTER_AUTH_URL']!);
});

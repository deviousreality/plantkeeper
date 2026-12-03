import { setResponseHeader } from 'h3';
import { db } from '~/server/utils/db';
import { getServerAuth } from '~/server/utils/server-auth';
import { requireVerifiedSession } from '~/server/utils/auth-session';
import { createCsrfToken } from '~/server/utils/csrf';

export default defineEventHandler(async (event) => {
  const session = await requireVerifiedSession(db, getServerAuth(db), event.headers, true);
  setResponseHeader(event, 'Cache-Control', 'no-store');
  return { token: createCsrfToken(process.env['BETTER_AUTH_SECRET']!, session.sessionId) };
});

import { setResponseHeader } from 'h3';
import { db } from '~/server/utils/db';
import { getServerAuth } from '~/server/utils/server-auth';
import { requireVerifiedSession } from '~/server/utils/auth-session';

export default defineEventHandler(async (event) => {
  const session = await requireVerifiedSession(db, getServerAuth(db), event.headers, true);
  setResponseHeader(event, 'Cache-Control', 'no-store');
  return {
    id: session.id,
    username: session.username,
    email: session.email,
    role: session.role,
    mustChangePassword: session.mustChangePassword,
  };
});

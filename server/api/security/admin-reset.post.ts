import { sendWebResponse, toWebRequest } from 'h3';
import { db } from '~/server/utils/db';
import { getServerAuth } from '~/server/utils/server-auth';
import { handleAdminReset } from '~/server/utils/admin-reset-handler';
import { getPasswordMinimum } from '~/server/utils/password-policy';

export default defineEventHandler(async (event) => {
  const response = await handleAdminReset(
    db, getServerAuth(db), toWebRequest(event), process.env['BETTER_AUTH_SECRET']!,
    process.env['BETTER_AUTH_URL']!, getPasswordMinimum()
  );
  return sendWebResponse(event, response);
});

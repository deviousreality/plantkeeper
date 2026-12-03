import { sendWebResponse, toWebRequest } from 'h3';
import { db } from '~/server/utils/db';
import { getServerAuth } from '~/server/utils/server-auth';
import { handlePasswordChange } from '~/server/utils/password-change-handler';
import { getPasswordMinimum } from '~/server/utils/password-policy';

export default defineEventHandler(async (event) => {
  const response = await handlePasswordChange(
    db, getServerAuth(db), toWebRequest(event), process.env['BETTER_AUTH_SECRET']!,
    process.env['BETTER_AUTH_URL']!, getPasswordMinimum()
  );
  return sendWebResponse(event, response);
});

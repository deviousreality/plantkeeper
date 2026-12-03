import { sendWebResponse, toWebRequest } from 'h3';
import { db } from '~/server/utils/db';
import { getServerAuth } from '~/server/utils/server-auth';
import { handleAuthRequest } from '~/server/utils/auth-handler';

export default defineEventHandler(async (event) => {
  const response = await handleAuthRequest(db, getServerAuth(db), toWebRequest(event), event.node.req.socket.remoteAddress);
  return sendWebResponse(event, response);
});

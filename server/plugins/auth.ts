import { db } from '../utils/db';
import { getServerAuth } from '../utils/server-auth';

export default defineNitroPlugin(() => {
  const host = process.env['NITRO_HOST'] || process.env['HOST'];
  if (process.env['NODE_ENV'] === 'production' && !['127.0.0.1', '::1', 'localhost'].includes(host || '')) {
    throw new Error('Production Nitro must bind to a loopback host');
  }
  getServerAuth(db);
});

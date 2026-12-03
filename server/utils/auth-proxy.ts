import { isIP } from 'node:net';
import { createError } from 'h3';

const clientIpHeader = 'x-plantkeeper-client-ip';
const loopbackAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function createProxyAuthRequest(request: Request, remoteAddress: string | undefined): Request {
  // The Nuxt dev server has no reverse proxy; trust the direct connection locally only.
  if (process.env.NODE_ENV === 'development') {
    const headers = new Headers(request.headers);
    headers.delete('x-forwarded-for');
    headers.delete('x-real-ip');
    const supplied = headers.get(clientIpHeader);
    headers.set(clientIpHeader, supplied && isIP(supplied) ? supplied : '127.0.0.1');
    return new Request(request, { headers });
  }
  if (!remoteAddress || !loopbackAddresses.has(remoteAddress)) {
    throw createError({ statusCode: 403, statusMessage: 'Authentication requires the local reverse proxy' });
  }
  const clientIp = request.headers.get(clientIpHeader);
  if (!clientIp || !isIP(clientIp)) {
    throw createError({ statusCode: 403, statusMessage: 'Reverse proxy did not supply a valid client address' });
  }
  const headers = new Headers(request.headers);
  headers.delete('x-forwarded-for');
  headers.delete('x-real-ip');
  headers.set(clientIpHeader, clientIp);
  return new Request(request, { headers });
}

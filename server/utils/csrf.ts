import { createHmac, timingSafeEqual } from 'node:crypto';
import { createError } from 'h3';

export function createCsrfToken(secret: string, sessionId: string): string {
  if (secret.length < 32 || !sessionId) throw new Error('CSRF token requires a valid secret and session');
  return createHmac('sha256', secret).update('plantkeeper-csrf-v1\0').update(sessionId).digest('hex');
}

export function requireCsrf(request: Request, secret: string, sessionId: string, origin: string): void {
  if (request.headers.get('origin') !== origin) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' });
  }
  const token = request.headers.get('x-csrf-token');
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid CSRF token' });
  }
  const expected = Buffer.from(createCsrfToken(secret, sessionId), 'hex');
  if (!timingSafeEqual(expected, Buffer.from(token, 'hex'))) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid CSRF token' });
  }
}

// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createCsrfToken, requireCsrf } from '../csrf';

describe('session-bound CSRF protection', () => {
  const secret = randomBytes(32).toString('base64');
  const origin = 'https://plantkeeper.example.test';
  const sessionId = 'server-side-session-id';
  const token = createCsrfToken(secret, sessionId);

  function write(headers: Record<string, string>): Request {
    return new Request(`${origin}/api/plants`, { method: 'POST', headers });
  }

  it('accepts a valid token from the trusted origin, including multipart requests', () => {
    expect(() =>
      requireCsrf(
        write({ origin, 'x-csrf-token': token, 'content-type': 'multipart/form-data' }),
        secret,
        sessionId,
        origin
      )
    ).not.toThrow();
  });

  it('rejects missing, invalid, cross-session, and cross-origin tokens', () => {
    expect(() => requireCsrf(write({ origin }), secret, sessionId, origin)).toThrow('Invalid CSRF token');
    expect(() => requireCsrf(write({ origin, 'x-csrf-token': 'invalid' }), secret, sessionId, origin)).toThrow(
      'Invalid CSRF token'
    );
    expect(() => requireCsrf(write({ origin, 'x-csrf-token': token }), secret, 'another-session', origin)).toThrow(
      'Invalid CSRF token'
    );
    expect(() =>
      requireCsrf(write({ origin: 'https://attacker.example', 'x-csrf-token': token }), secret, sessionId, origin)
    ).toThrow('Invalid request origin');
    expect(() => requireCsrf(write({ 'x-csrf-token': token }), secret, sessionId, origin)).toThrow(
      'Invalid request origin'
    );
  });
});

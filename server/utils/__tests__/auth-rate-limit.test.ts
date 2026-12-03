// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import { up } from '~/server/migrations/002_better_auth';
import { buildTables } from '~/server/utils/db_build';
import { createAuth } from '../auth';
import { handleAuthRequest } from '../auth-handler';
import { createProxyAuthRequest } from '../auth-proxy';

describe('username sign-in throttling', () => {
  const origin = 'https://plantkeeper.example.test';
  const secret = randomBytes(32).toString('base64');

  function signIn(clientIp: string, forwardedFor = '203.0.113.99'): Request {
    return new Request(`${origin}/api/auth/sign-in/username`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-plantkeeper-client-ip': clientIp,
        'x-forwarded-for': forwardedFor,
      },
      body: '{}',
    });
  }

  it('only accepts a valid address from a loopback proxy and removes untrusted forwarding headers', () => {
    expect(() => createProxyAuthRequest(signIn('192.0.2.1'), '198.51.100.1')).toThrow(
      'Authentication requires the local reverse proxy'
    );
    expect(() => createProxyAuthRequest(signIn('192.0.2.1, 198.51.100.1'), '127.0.0.1')).toThrow(
      'valid client address'
    );
    const request = createProxyAuthRequest(signIn('192.0.2.1'), '::1');
    expect(request.headers.get('x-plantkeeper-client-ip')).toBe('192.0.2.1');
    expect(request.headers.has('x-forwarded-for')).toBe(false);
  });

  it('enforces ten concurrent requests per client and retains limits after reopening SQLite', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plantkeeper-auth-limit-'));
    const filename = join(dir, 'test.db');
    const now = 1_800_000_000_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    let db = new Database(filename);
    try {
      buildTables(db);
      up(db);
      const auth = createAuth(db, secret, origin);
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          handleAuthRequest(db, auth, signIn('192.0.2.1', `203.0.113.${i}`), '127.0.0.1')
        )
      );
      expect(results.filter((response) => response.status === 400)).toHaveLength(10);
      const blocked = results.filter((response) => response.status === 429);
      expect(blocked).toHaveLength(10);
      const retryAfter = Number(blocked[0]?.headers.get('x-retry-after'));
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(900);

      expect((await handleAuthRequest(db, auth, signIn('192.0.2.2'), '127.0.0.1')).status).toBe(400);
      db.close();
      db = new Database(filename);
      const restarted = createAuth(db, secret, origin);
      expect((await handleAuthRequest(db, restarted, signIn('192.0.2.1'), '127.0.0.1')).status).toBe(429);
      clock.mockReturnValue(now + 899_000);
      expect((await handleAuthRequest(db, restarted, signIn('192.0.2.1'), '127.0.0.1')).status).toBe(429);
      clock.mockReturnValue(now + 900_000);
      expect((await handleAuthRequest(db, restarted, signIn('192.0.2.1'), '127.0.0.1')).status).toBe(400);
    } finally {
      clock.mockRestore();
      if (db.open) db.close();
      unlinkSync(filename);
      rmdirSync(dir);
    }
  });
});

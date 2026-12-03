// @vitest-environment node
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { createApp, createError, createRouter, defineEventHandler, readBody, readMultipartFormData, toNodeListener } from 'h3';
import { describe, expect, it, vi } from 'vitest';
import { buildTables } from '~/server/utils/db_build';
import { runMigrations } from '~/server/utils/migrations';
import { bootstrapAdministrator } from '~/server/utils/auth-bootstrap';

describe('mounted authentication and application security', () => {
  it('protects real HTTP routes, writes, uploads, recovery, and logout', async () => {
    const origin = 'https://plantkeeper.example.test';
    const secret = randomBytes(32).toString('base64');
    vi.stubEnv('BETTER_AUTH_URL', origin);
    vi.stubEnv('BETTER_AUTH_SECRET', secret);
    vi.stubEnv('PASSWORD_MIN_LENGTH', '8');
    vi.stubGlobal('defineEventHandler', defineEventHandler);
    vi.stubGlobal('readBody', readBody);
    vi.stubGlobal('readMultipartFormData', readMultipartFormData);
    vi.stubGlobal('createError', createError);

    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    buildTables(db);
    await runMigrations(db, 'up');
    db.prepare("INSERT INTO database_metadata (key, value) VALUES ('auth_database', 'fresh-v1')").run();
    vi.stubGlobal('db', db);
    const auth = (await import('../[...all]')).default;
    const csrfMiddleware = (await import('~/server/middleware/csrf')).default;
    const session = (await import('~/server/api/security/session.get')).default;
    const csrf = (await import('~/server/api/security/csrf.get')).default;
    const password = (await import('~/server/api/security/password.post')).default;
    const adminReset = (await import('~/server/api/security/admin-reset.post')).default;
    const createPlant = (await import('~/server/api/plants/index.post')).default;
    const updatePlant = (await import('~/server/api/plants/[id].put')).default;
    const deletePlant = (await import('~/server/api/plants/[id].delete')).default;
    const uploadPhoto = (await import('~/server/api/plant_photos/index.post')).default;

    const app = createApp();
    const router = createRouter();
    router.use('/api/auth/**', auth);
    router.get('/api/security/session', session);
    router.get('/api/security/csrf', csrf);
    router.post('/api/security/password', password);
    router.post('/api/security/admin-reset', adminReset);
    router.post('/api/plants', createPlant);
    router.put('/api/plants/:id', updatePlant);
    router.delete('/api/plants/:id', deletePlant);
    router.post('/api/plant_photos', uploadPhoto);
    app.use(csrfMiddleware);
    app.use(router);
    const server = createServer(toNodeListener(app));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start');
    const base = `http://127.0.0.1:${address.port}`;
    const call = (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set('host', 'plantkeeper.example.test');
      headers.set('x-forwarded-proto', 'https');
      headers.set('x-plantkeeper-client-ip', '192.0.2.1');
      return fetch(`${base}${path}`, { ...init, headers });
    };
    const jsonHeaders = (cookie?: string, token?: string, requestOrigin = origin) => ({
      origin: requestOrigin,
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...(token ? { 'x-csrf-token': token } : {}),
    });
    async function register(username: string) {
      const result = await call('/api/auth/sign-up/email', {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ username, name: username, email: `${username}@example.test`, password: 'a secure passphrase' }),
      });
      expect(result.status).toBe(200);
      const cookie = result.headers.get('set-cookie')?.split(';')[0];
      if (!cookie) throw new Error('Missing session cookie');
      return cookie;
    }
    async function token(cookie: string): Promise<string> {
      const response = await call('/api/security/csrf', { headers: { cookie } });
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      return (await response.json() as { token: string }).token;
    }
    try {
      for (const path of ['login', 'register', 'logout', 'session', 'change-password', 'admin/set-user-password']) {
        expect((await call(`/api/auth/${path}`, { method: 'POST', headers: jsonHeaders(), body: '{}' })).status).toBe(404);
      }
      expect((await call('/api/security/session')).status).toBe(401);
      expect((await call('/api/security/session', { headers: { cookie: 'plantkeeper_session=legacy' } })).status).toBe(401);
      expect((await call('/api/auth/sign-up/email', {
        method: 'POST',
        headers: jsonHeaders(undefined, undefined, 'https://attacker.example'),
        body: JSON.stringify({ username: 'attacker', name: 'attacker', email: 'attacker@example.test', password: 'a secure passphrase' }),
      })).status).toBe(403);
      const owner = await register('owner');
      const other = await register('other');
      const ownerToken = await token(owner);
      const otherToken = await token(other);
      const body = JSON.stringify({ name: 'Shared plant' });
      for (const headers of [jsonHeaders(owner), jsonHeaders(owner, otherToken), jsonHeaders(owner, ownerToken, 'https://attacker.example')]) {
        expect((await call('/api/plants', { method: 'POST', headers, body })).status).toBe(403);
      }
      expect(db.prepare('SELECT COUNT(*) AS count FROM plants').get()).toEqual({ count: 0 });
      const created = await call('/api/plants', { method: 'POST', headers: jsonHeaders(owner, ownerToken), body });
      expect(created.status).toBe(200);
      const plant = await created.json() as { id: number; user_id: number };
      expect((await call(`/api/plants/${plant.id}`, {
        method: 'PUT', headers: jsonHeaders(other, otherToken), body: JSON.stringify({ name: 'Edited plant' }),
      })).status).toBe(200);
      expect(db.prepare('SELECT name, user_id FROM plants WHERE id = ?').get(plant.id)).toEqual({
        name: 'Edited plant', user_id: plant.user_id,
      });
      expect((await call(`/api/plants/${plant.id}`, { method: 'DELETE', headers: jsonHeaders(other, otherToken) })).status).toBe(403);

      const sharp = (await import('sharp')).default;
      const image = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#00ff00' } }).png().toBuffer();
      const makeForm = () => {
        const form = new FormData();
        form.append('plant_id', String(plant.id));
        form.append('image', new Blob([new Uint8Array(image)], { type: 'image/png' }), 'plant.png');
        return form;
      };
      expect((await call('/api/plant_photos', {
        method: 'POST', headers: { cookie: other, origin }, body: makeForm(),
      })).status).toBe(403);
      expect((await call('/api/plant_photos', {
        method: 'POST', headers: { cookie: other, origin, 'x-csrf-token': otherToken }, body: makeForm(),
      })).status).toBe(200);
      expect(db.prepare('SELECT COUNT(*) AS count FROM plant_photos WHERE plant_id = ?').get(plant.id)).toEqual({ count: 3 });

      expect((await call('/api/security/admin-reset', {
        method: 'POST', headers: jsonHeaders(other, otherToken), body: JSON.stringify({ username: 'owner', newPassword: 'a temporary passphrase' }),
      })).status).toBe(403);
      bootstrapAdministrator(db, 'owner');
      expect((await call('/api/security/admin-reset', {
        method: 'POST', headers: jsonHeaders(owner, ownerToken),
        body: JSON.stringify({ username: 'other', newPassword: 'a temporary passphrase' }),
      })).status).toBe(200);
      expect((await call('/api/security/session', { headers: { cookie: other } })).status).toBe(401);
      const login = await call('/api/auth/sign-in/username', {
        method: 'POST', headers: jsonHeaders(), body: JSON.stringify({ username: 'OTHER', password: 'a temporary passphrase' }),
      });
      expect(login.status).toBe(200);
      const restricted = login.headers.get('set-cookie')?.split(';')[0];
      if (!restricted) throw new Error('Missing login cookie');
      expect((await call('/api/security/session', { headers: { cookie: restricted } }).then((response) => response.json())).mustChangePassword).toBe(true);
      expect((await call('/api/plants', {
        method: 'POST', headers: jsonHeaders(restricted, await token(restricted)), body,
      })).status).toBe(403);
      expect((await call('/api/security/password', {
        method: 'POST', headers: jsonHeaders(restricted, await token(restricted)),
        body: JSON.stringify({ currentPassword: 'a temporary passphrase', newPassword: 'short' }),
      })).status).toBe(400);
      const changed = await call('/api/security/password', {
        method: 'POST', headers: jsonHeaders(restricted, await token(restricted)),
        body: JSON.stringify({ currentPassword: 'a temporary passphrase', newPassword: 'a replacement passphrase' }),
      });
      expect(changed.status).toBe(200);
      expect((await call('/api/security/session', { headers: { cookie: restricted } }).then((response) => response.json())).mustChangePassword).toBe(false);
      expect((await call(`/api/plants/${plant.id}`, { method: 'DELETE', headers: jsonHeaders(owner, ownerToken) })).status).toBe(200);
      expect((await call('/api/auth/sign-out', {
        method: 'POST', headers: jsonHeaders(owner, undefined, 'https://attacker.example'), body: '{}',
      })).status).toBe(403);
      expect((await call('/api/auth/sign-out', { method: 'POST', headers: jsonHeaders(owner), body: '{}' })).status).toBe(200);
      expect((await call('/api/security/session', { headers: { cookie: owner } })).status).toBe(401);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      db.close();
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  }, 30_000);
});

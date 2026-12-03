// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { buildTables } from '~/server/utils/db_build';
import { runMigrations } from '~/server/utils/migrations';
import { createAuth } from '~/server/utils/auth';
import { verifyPassword } from '~/server/utils/password-hash';

describe('password reset console arguments', () => {
  it('rejects password arguments without displaying them', () => {
    const password = 'not-a-real-password';
    const result = spawnSync(
      process.execPath,
      [
        join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'),
        join('server', 'scripts', 'reset_password.ts'),
        'example',
        password,
      ],
      { cwd: process.cwd(), encoding: 'utf8' }
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('passwords cannot be passed as arguments');
    expect(result.stdout + result.stderr).not.toContain(password);
  }, 30_000);

  it('resets an administrator through the console path without echoing the temporary password', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plantkeeper-console-reset-'));
    const filename = join(dir, 'test.db');
    let db = new Database(filename);
    try {
      buildTables(db);
      await runMigrations(db, 'up');
      db.prepare("INSERT INTO database_metadata (key, value) VALUES ('auth_database', 'fresh-v1')").run();
      const origin = 'https://plantkeeper.example.test';
      const auth = createAuth(db, randomBytes(32).toString('base64'), origin);
      const register = await auth.handler(
        new Request(`${origin}/api/auth/sign-up/email`, {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'admin',
            name: 'Admin',
            email: 'admin@example.test',
            password: 'a secure original passphrase',
          }),
        })
      );
      expect(register.status).toBe(200);
      expect(db.prepare('SELECT COUNT(*) AS count FROM auth_session').get()).toEqual({ count: 1 });
      db.close();
      const env = {
        ...process.env,
        NODE_ENV: 'development',
        VITEST: '',
        DATABASE_DIR: dir,
        DATABASE_NAME: 'test.db',
      };
      const bootstrap = spawnSync(
        process.execPath,
        [
          join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'),
          join('server', 'scripts', 'bootstrap_admin.ts'),
          'ADMIN',
        ],
        { cwd: process.cwd(), encoding: 'utf8', env, timeout: 30_000 }
      );
      expect(bootstrap.status, bootstrap.stderr).toBe(0);

      const simulatedTerminal = `
        import { PassThrough } from 'node:stream';
        const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode() {} });
        Object.defineProperty(process, 'stdin', { value: input });
        process.stdout.isTTY = true;
        const write = process.stdout.write.bind(process.stdout);
        process.stdout.write = (chunk, ...args) => {
          const result = write(chunk, ...args);
          if (String(chunk).includes('password: ')) {
            setImmediate(() => input.write('temporary secure passphrase\\r'));
          }
          return result;
        };
        process.argv = [process.execPath, 'reset_password.ts', 'ADMIN'];
        await import('./server/scripts/reset_password.ts');
      `;
      const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', simulatedTerminal], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 30_000,
        env,
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain('Password reset.');
      expect(result.stdout + result.stderr).not.toContain('temporary secure passphrase');

      db = new Database(filename);
      expect(db.prepare("SELECT role, mustChangePassword FROM auth_user WHERE username = 'admin'").get()).toEqual({
        role: 'admin',
        mustChangePassword: 1,
      });
      expect(db.prepare('SELECT COUNT(*) AS count FROM auth_session').get()).toEqual({ count: 0 });
      const account = db.prepare("SELECT password FROM auth_account WHERE providerId = 'credential'").get() as {
        password: string;
      };
      expect(await verifyPassword({ hash: account.password, password: 'temporary secure passphrase' })).toBe(true);
    } finally {
      if (db.open) db.close();
      unlinkSync(filename);
      rmdirSync(dir);
    }
  }, 30_000);
});

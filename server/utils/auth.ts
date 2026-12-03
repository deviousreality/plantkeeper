import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { admin, username } from 'better-auth/plugins';
import type Database from 'better-sqlite3';
import { getPasswordMinimum, MAX_PASSWORD_LENGTH, PasswordPolicyError, validatePassword } from './password-policy';
import { hashPassword, verifyPassword } from './password-hash';

export function createAuth(database: Database.Database, secret: string, origin: string, minimumPasswordLength = 8) {
  if (secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters');
  }

  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error('BETTER_AUTH_URL must be an HTTPS origin');
  }
  const allowHttp = process.env.NODE_ENV === 'development' && url.protocol === 'http:';
  if ((url.protocol !== 'https:' && !allowHttp) || url.origin !== origin || url.username || url.password) {
    throw new Error('BETTER_AUTH_URL must be an HTTPS origin without a path, credentials, query, or fragment');
  }

  return betterAuth({
    database,
    secret,
    baseURL: origin,
    trustedOrigins: [origin],
    advanced: {
      useSecureCookies: url.protocol === 'https:',
      ipAddress: { ipAddressHeaders: ['x-plantkeeper-client-ip'] },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: minimumPasswordLength,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const password = ['/sign-up/email', '/admin/create-user'].includes(ctx.path)
          ? ctx.body?.password
          : ['/change-password', '/reset-password', '/set-password', '/admin/set-user-password'].includes(ctx.path)
            ? ctx.body?.newPassword
            : undefined;
        if (typeof password === 'string') {
          try {
            validatePassword(password, minimumPasswordLength);
          } catch (error) {
            if (error instanceof PasswordPolicyError) throw new APIError('BAD_REQUEST', { message: error.message });
            throw error;
          }
        }
      }),
    },
    disabledPaths: ['/sign-in/email'],
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!('username' in user) || typeof user.username !== 'string' || !user.username) {
              throw new APIError('BAD_REQUEST', { message: 'Username is required' });
            }
          },
        },
      },
    },
    user: {
      modelName: 'auth_user',
      additionalFields: { mustChangePassword: { type: 'boolean', required: false, defaultValue: false, input: false } },
    },
    session: { modelName: 'auth_session', cookieCache: { enabled: false } },
    account: { modelName: 'auth_account' },
    verification: { modelName: 'auth_verification' },
    rateLimit: {
      enabled: true,
      storage: 'database',
      modelName: 'auth_rate_limit',
      customRules: { '/sign-in/username': { window: 15 * 60, max: 10 } },
    },
    plugins: [username(), admin()],
  });
}

export function assertFreshAuthDatabase(database: Database.Database): void {
  const table = database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'database_metadata'")
    .get();
  if (!table) throw new Error('Better Auth requires an explicitly initialized fresh database');
  const metadata = database
    .prepare<[], { value: string }>("SELECT value FROM database_metadata WHERE key = 'auth_database'")
    .get();
  if (metadata?.value !== 'fresh-v1') {
    throw new Error('Better Auth requires an explicitly initialized fresh database');
  }
  const legacyUsers = database.prepare<[], { present: number }>('SELECT EXISTS(SELECT 1 FROM users) AS present').get();
  if (legacyUsers?.present) {
    throw new Error('Better Auth cannot be enabled on a database containing legacy accounts');
  }
}

export function createAuthFromEnv(database: Database.Database, env: NodeJS.ProcessEnv = process.env) {
  assertFreshAuthDatabase(database);
  return createAuth(database, env['BETTER_AUTH_SECRET'] ?? '', env['BETTER_AUTH_URL'] ?? '', getPasswordMinimum(env));
}

import type Database from 'better-sqlite3';

export function up(db: Database.Database): void {
  db.exec(`
    CREATE TABLE auth_user (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      emailVerified INTEGER NOT NULL,
      image TEXT,
      createdAt DATE NOT NULL,
      updatedAt DATE NOT NULL,
      username TEXT UNIQUE,
      displayUsername TEXT,
      role TEXT,
      banned INTEGER,
      banReason TEXT,
      banExpires DATE,
      mustChangePassword INTEGER
    );

    CREATE TABLE auth_session (
      id TEXT PRIMARY KEY NOT NULL,
      expiresAt DATE NOT NULL,
      token TEXT NOT NULL UNIQUE,
      createdAt DATE NOT NULL,
      updatedAt DATE NOT NULL,
      ipAddress TEXT,
      userAgent TEXT,
      userId TEXT NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
      impersonatedBy TEXT
    );
    CREATE INDEX auth_session_userId_idx ON auth_session(userId);

    CREATE TABLE auth_account (
      id TEXT PRIMARY KEY NOT NULL,
      accountId TEXT NOT NULL,
      providerId TEXT NOT NULL,
      userId TEXT NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
      accessToken TEXT,
      refreshToken TEXT,
      idToken TEXT,
      accessTokenExpiresAt DATE,
      refreshTokenExpiresAt DATE,
      scope TEXT,
      password TEXT,
      createdAt DATE NOT NULL,
      updatedAt DATE NOT NULL
    );
    CREATE INDEX auth_account_userId_idx ON auth_account(userId);

    CREATE TABLE auth_verification (
      id TEXT PRIMARY KEY NOT NULL,
      identifier TEXT NOT NULL,
      value TEXT NOT NULL,
      expiresAt DATE NOT NULL,
      createdAt DATE NOT NULL,
      updatedAt DATE NOT NULL
    );
    CREATE INDEX auth_verification_identifier_idx ON auth_verification(identifier);

    CREATE TABLE auth_rate_limit (
      id TEXT PRIMARY KEY NOT NULL,
      key TEXT NOT NULL UNIQUE,
      count INTEGER NOT NULL,
      lastRequest BIGINT NOT NULL
    );
  `);
}

export function down(db: Database.Database): void {
  const tables = ['auth_user', 'auth_session', 'auth_account', 'auth_verification', 'auth_rate_limit'] as const;
  for (const table of tables) {
    const row = db.prepare<[], { populated: number }>(`SELECT EXISTS(SELECT 1 FROM ${table}) AS populated`).get();
    if (row?.populated) {
      throw new Error(`Cannot remove populated ${table}; restore a backup or choose a fresh database instead`);
    }
  }

  db.exec(`
    DROP TABLE auth_rate_limit;
    DROP TABLE auth_verification;
    DROP TABLE auth_account;
    DROP TABLE auth_session;
    DROP TABLE auth_user;
  `);
}

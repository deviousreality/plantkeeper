import type Database from 'better-sqlite3';

// Historical migration: administrators are now provisioned separately.
export function up(_db: Database.Database): void {}

export function down(_db: Database.Database): void {}

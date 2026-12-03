import type Database from 'better-sqlite3';

export function up(db: Database.Database): void {
  db.exec('CREATE TABLE database_metadata (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)');
}

export function down(db: Database.Database): void {
  const populated = db
    .prepare<[], { present: number }>('SELECT EXISTS(SELECT 1 FROM database_metadata) AS present')
    .get();
  if (populated?.present) {
    throw new Error('Cannot remove populated database metadata; restore a backup instead');
  }
  db.exec('DROP TABLE database_metadata');
}

import type Database from 'better-sqlite3';

export function bootstrapAdministrator(db: Database.Database, username: string): void {
  db.transaction(() => {
    const existing = db.prepare("SELECT 1 FROM auth_user WHERE role = 'admin' LIMIT 1").get();
    if (existing) throw new Error('An administrator already exists');
    const user = db
      .prepare<[string], { id: string }>('SELECT id FROM auth_user WHERE username = ?')
      .get(username.toLowerCase());
    if (!user) throw new Error('User not found');
    db.prepare("UPDATE auth_user SET role = 'admin', updatedAt = ? WHERE id = ?").run(Date.now(), user.id);
  }).immediate();
}

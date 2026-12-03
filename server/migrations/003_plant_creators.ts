import type Database from 'better-sqlite3';

export const foreignKeysOff = true;

type SchemaRow = { sql: string };
type ForeignKey = { table: string; from: string; to: string };
type Column = { name: string; hidden: number };

function rebuildPlants(db: Database.Database, oldOwnerTable: string, newOwnerTable: string): void {
  const foreignKeys = db.pragma('foreign_key_list(plants)') as ForeignKey[];
  if (!foreignKeys.some((key) => key.table === oldOwnerTable && key.from === 'user_id' && key.to === 'id')) {
    throw new Error(`Unexpected plants ownership foreign key; expected ${oldOwnerTable}(id)`);
  }

  const schema = db
    .prepare<[], SchemaRow>("SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 'plants'")
    .get();
  if (!schema) throw new Error('Cannot rebuild missing plants table');

  const tableName = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"plants"|`plants`|\[plants\]|plants)\s*\(/i;
  const ownerReference = new RegExp(
    `\\bREFERENCES\\s+(?:"${oldOwnerTable}"|\`${oldOwnerTable}\`|\\[${oldOwnerTable}\\]|${oldOwnerTable})\\s*\\(\\s*(?:"id"|\`id\`|\\[id\\]|id)\\s*\\)`,
    'gi'
  );
  if (!tableName.test(schema.sql) || [...schema.sql.matchAll(ownerReference)].length !== 1) {
    throw new Error('Cannot safely rebuild the existing plants table definition');
  }

  const objects = db
    .prepare<
      [],
      SchemaRow
    >("SELECT sql FROM sqlite_schema WHERE tbl_name = 'plants' AND type IN ('index', 'trigger') AND sql IS NOT NULL")
    .all();
  const externalObjects = db
    .prepare<
      [],
      { name: string }
    >("SELECT name FROM sqlite_schema WHERE (type = 'view' OR (type = 'trigger' AND tbl_name <> 'plants')) AND lower(sql) LIKE '%plants%'")
    .all();
  if (externalObjects.length > 0) {
    throw new Error(
      `Cannot safely rebuild plants while dependent views or triggers exist: ${externalObjects.map((o) => o.name).join(', ')}`
    );
  }

  const columns = (db.pragma('table_xinfo(plants)') as Column[])
    .filter((column) => column.hidden === 0)
    .map((column) => `"${column.name.replaceAll('"', '""')}"`)
    .join(', ');
  if (!columns) throw new Error('Cannot rebuild plants without writable columns');
  const sequence = db.prepare<[], { seq: number }>("SELECT seq FROM sqlite_sequence WHERE name = 'plants'").get();

  const createSql = schema.sql
    .replace(tableName, 'CREATE TABLE "plants_rebuild" (')
    .replace(ownerReference, `REFERENCES "${newOwnerTable}"(id)`);
  db.exec(createSql);
  db.exec(`INSERT INTO plants_rebuild (${columns}) SELECT ${columns} FROM plants`);
  db.exec('DROP TABLE plants; ALTER TABLE plants_rebuild RENAME TO plants;');
  if (sequence) {
    const restored = db.prepare("UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = 'plants'").run(sequence.seq);
    if (restored.changes === 0)
      db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('plants', ?)").run(sequence.seq);
  }
  for (const object of objects) db.exec(object.sql);
}

export function up(db: Database.Database): void {
  db.exec(`
    CREATE TABLE plant_creators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      auth_user_id TEXT UNIQUE REFERENCES auth_user(id),
      legacy_user_id INTEGER UNIQUE REFERENCES users(id)
    );
    INSERT INTO plant_creators (id, legacy_user_id) SELECT id, id FROM users;
    INSERT INTO plant_creators (auth_user_id) SELECT id FROM auth_user;
  `);
  rebuildPlants(db, 'users', 'plant_creators');
  db.exec(`
    CREATE TRIGGER plant_creators_legacy_user_insert AFTER INSERT ON users
    BEGIN
      INSERT INTO plant_creators (id, legacy_user_id) VALUES (NEW.id, NEW.id);
    END;
    CREATE TRIGGER plant_creators_auth_user_insert AFTER INSERT ON auth_user
    BEGIN
      INSERT INTO plant_creators (auth_user_id) VALUES (NEW.id);
    END;
  `);
}

export function down(db: Database.Database): void {
  const authCreators = db
    .prepare<
      [],
      { present: number }
    >('SELECT EXISTS(SELECT 1 FROM plant_creators WHERE auth_user_id IS NOT NULL) AS present')
    .get();
  if (authCreators?.present) {
    throw new Error('Cannot remove creator mappings for authentication identities; restore a backup instead');
  }
  db.exec('DROP TRIGGER plant_creators_legacy_user_insert; DROP TRIGGER plant_creators_auth_user_insert;');
  rebuildPlants(db, 'plant_creators', 'users');
  db.exec('DROP TABLE plant_creators');
}

import Database from 'better-sqlite3';
import { assertFreshAuthDatabase } from '../utils/auth';
import { bootstrapAdministrator } from '../utils/auth-bootstrap';
import { getDbPath } from '../utils/db_build';

const args = process.argv.slice(2);
const username = args[0];
if (args.length !== 1 || !username || username.startsWith('-')) {
  throw new Error('Usage: npm run auth-bootstrap-admin -- <username>');
}
const db = new Database(getDbPath(), { fileMustExist: true });
try {
  assertFreshAuthDatabase(db);
  bootstrapAdministrator(db, username);
  console.log('The first administrator has been designated.');
} finally {
  db.close();
}

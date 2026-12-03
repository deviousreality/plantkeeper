import Database from 'better-sqlite3';
import { assertFreshAuthDatabase } from '../utils/auth';
import { resetUserPassword } from '../utils/auth-recovery';
import { getDbPath } from '../utils/db_build';
import { getPasswordMinimum } from '../utils/password-policy';
import { readHiddenPassword } from '../utils/terminal-password';

const args = process.argv.slice(2);
const username = args[0];
if (args.length !== 1 || !username || username.startsWith('-')) {
  throw new Error('Usage: npm run auth-reset-password -- <username>; passwords cannot be passed as arguments');
}

const db = new Database(getDbPath(), { fileMustExist: true });
try {
  assertFreshAuthDatabase(db);
  const minimum = getPasswordMinimum();
  const user = db
    .prepare<[string], { id: string }>('SELECT id FROM auth_user WHERE username = ?')
    .get(username.toLowerCase());
  if (!user) throw new Error('User not found');
  const password = await readHiddenPassword('Temporary password: ', process.stdin, process.stdout);
  const confirmation = await readHiddenPassword('Confirm temporary password: ', process.stdin, process.stdout);
  if (password !== confirmation) throw new Error('Passwords do not match');
  await resetUserPassword(db, user.id, password, minimum);
  console.log('Password reset. Existing sessions were revoked and a password change is required.');
} finally {
  db.close();
}

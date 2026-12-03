import { dictionary } from '@zxcvbn-ts/language-common';

export const MAX_PASSWORD_LENGTH = 256;
const commonPasswords = new Set(dictionary['passwords-common']);
export class PasswordPolicyError extends Error {}

export function getPasswordMinimum(env: NodeJS.ProcessEnv = process.env): number {
  const configured = env['PASSWORD_MIN_LENGTH'];
  if (configured === undefined) return 8;
  if (!/^[0-9]+$/.test(configured)) {
    throw new Error('PASSWORD_MIN_LENGTH must be an integer between 1 and 256');
  }

  const minimum = Number(configured);
  if (!Number.isSafeInteger(minimum) || minimum < 1 || minimum > MAX_PASSWORD_LENGTH) {
    throw new Error('PASSWORD_MIN_LENGTH must be an integer between 1 and 256');
  }
  return minimum;
}

export function validatePassword(password: string, minimum: number): void {
  if (password.length < minimum) throw new PasswordPolicyError(`Password must be at least ${minimum} characters`);
  if (password.length > MAX_PASSWORD_LENGTH)
    throw new PasswordPolicyError(`Password must be at most ${MAX_PASSWORD_LENGTH} characters`);
  if (commonPasswords.has(password.normalize('NFKC').toLowerCase())) {
    throw new PasswordPolicyError('Password is too common; choose another password');
  }
}

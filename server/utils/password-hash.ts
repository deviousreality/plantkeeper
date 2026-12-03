import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const cost = 32768;
const blockSize = 8;
const parallelization = 3;
const keyLength = 64;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      keyLength,
      {
        N: cost,
        r: blockSize,
        p: parallelization,
        maxmem: 64 * 1024 * 1024,
      },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      }
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${cost}$${blockSize}$${parallelization}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }): Promise<boolean> {
  const fields = hash.split('$');
  const [algorithm, n, r, p, saltHex, keyHex] = fields;
  if (
    fields.length !== 6 ||
    algorithm !== 'scrypt' ||
    n !== String(cost) ||
    r !== String(blockSize) ||
    p !== String(parallelization) ||
    typeof saltHex !== 'string' ||
    typeof keyHex !== 'string' ||
    !/^[0-9a-f]{32}$/.test(saltHex) ||
    !/^[0-9a-f]{128}$/.test(keyHex)
  ) {
    throw new Error('Invalid stored password hash');
  }
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(keyHex, 'hex');
  return timingSafeEqual(await derive(password, salt), expected);
}

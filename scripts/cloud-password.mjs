import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';

const password = readFileSync(0, 'utf8');
if (password.length < 12 || password.length > 256) {
  throw new Error('Usa una password di 12–256 caratteri, fornita su stdin.');
}
const salt = randomBytes(16);
console.log(`${salt.toString('hex')}:${scryptSync(password, salt, 64).toString('hex')}`);

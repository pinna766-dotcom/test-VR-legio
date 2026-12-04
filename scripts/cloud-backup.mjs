import { closeSync, existsSync, openSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

const source = process.env.VRACU_DB_PATH;
const destination = process.argv[2];
if (!source || !destination || !existsSync(source) || resolve(source) === resolve(destination)) {
  throw new Error('Imposta VRACU_DB_PATH e indica un nuovo file di destinazione.');
}

const db = new DatabaseSync(source, { readOnly: true });
try {
  closeSync(openSync(destination, 'wx', 0o600));
  try {
    await backup(db, destination);
    const copy = new DatabaseSync(destination, { readOnly: true });
    try {
      if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') {
        throw new Error('La verifica di integrità del backup è fallita.');
      }
    } finally {
      copy.close();
    }
  } catch (error) {
    unlinkSync(destination);
    throw error;
  }
} finally {
  db.close();
}
console.log('Backup SQLite verificato.');

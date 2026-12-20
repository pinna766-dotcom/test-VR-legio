import { describe, expect, it } from 'vitest';
import {
  backupFilename,
  backupFilesToPrune,
  backupState,
  describeBackupAge,
  latestTimestamp,
  shouldWriteAutoBackup,
  sortBackupFiles
} from './vracu.backup-record';

const H = 60 * 60 * 1000;
const t0 = Date.parse('2026-12-20T10:00:00Z');

describe('stato del backup', () => {
  it('nessun dato: nessun promemoria', () => {
    expect(backupState({ lastChangeMs: 0, lastBackupAt: null, nowMs: t0 })).toBe('empty');
  });

  it('backup successivo all\'ultima modifica: ok', () => {
    expect(backupState({ lastChangeMs: t0, lastBackupAt: new Date(t0 + 1000).toISOString(), nowMs: t0 + 48 * H })).toBe('ok');
  });

  it('modifiche dopo il backup: in attesa entro un giorno, poi scaduto', () => {
    const lastBackupAt = new Date(t0).toISOString();
    expect(backupState({ lastChangeMs: t0 + H, lastBackupAt, nowMs: t0 + 2 * H })).toBe('pending');
    expect(backupState({ lastChangeMs: t0 + H, lastBackupAt, nowMs: t0 + 25 * H })).toBe('overdue');
  });

  it('mai fatto un backup: il ritardo parte dall\'ultima modifica', () => {
    expect(backupState({ lastChangeMs: t0, lastBackupAt: null, nowMs: t0 + 23 * H })).toBe('pending');
    expect(backupState({ lastChangeMs: t0, lastBackupAt: null, nowMs: t0 + 24 * H })).toBe('overdue');
  });

  it('data di backup illeggibile equivale a nessun backup', () => {
    expect(backupState({ lastChangeMs: t0, lastBackupAt: 'xx', nowMs: t0 + 30 * H })).toBe('overdue');
  });
});

describe('copia automatica nella cartella', () => {
  const lastBackupAt = new Date(t0).toISOString();

  it('non scrive senza modifiche nuove, nemmeno forzata', () => {
    expect(shouldWriteAutoBackup({ lastChangeMs: t0 - 1, lastBackupAt, nowMs: t0 + H, force: true })).toBe(false);
  });

  it('rispetta l\'intervallo minimo di 10 minuti, salvo chiusura dell\'app', () => {
    const lastChangeMs = t0 + 60_000;
    expect(shouldWriteAutoBackup({ lastChangeMs, lastBackupAt, nowMs: t0 + 5 * 60_000 })).toBe(false);
    expect(shouldWriteAutoBackup({ lastChangeMs, lastBackupAt, nowMs: t0 + 10 * 60_000 })).toBe(true);
    expect(shouldWriteAutoBackup({ lastChangeMs, lastBackupAt, nowMs: t0 + 2 * 60_000, force: true })).toBe(true);
  });

  it('primo backup subito', () => {
    expect(shouldWriteAutoBackup({ lastChangeMs: t0, lastBackupAt: null, nowMs: t0 })).toBe(true);
  });
});

describe('file di backup', () => {
  it('nome in ora locale ordinabile', () => {
    expect(backupFilename(new Date(2026, 11, 5, 9, 7, 3))).toBe('VRACU_BACKUP_2026-12-05_09-07-03.json');
  });

  it('elimina solo le copie automatiche più vecchie oltre il limite', () => {
    const names = [
      'VRACU_BACKUP_2026-12-01_10-00-00.json',
      'VRACU_BACKUP_2026-12-03_10-00-00.json',
      'VRACU_BACKUP_2026-12-02_10-00-00.json',
      'VRACU_ARCHIVIO_COMPLETO_2026-12-01.json',
      'appunti.txt'
    ];
    expect(sortBackupFiles(names)[0]).toBe('VRACU_BACKUP_2026-12-03_10-00-00.json');
    expect(backupFilesToPrune(names, 2)).toEqual(['VRACU_BACKUP_2026-12-01_10-00-00.json']);
    expect(backupFilesToPrune(names, 0)).toHaveLength(2);
  });

  it('ultima modifica = data più recente valida', () => {
    expect(latestTimestamp([null, '', 'x', '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z']))
      .toBe(Date.parse('2026-12-02T00:00:00Z'));
  });

  it('età leggibile', () => {
    const now = new Date(2026, 11, 20, 18, 0);
    expect(describeBackupAge(null, now)).toBe('mai');
    expect(describeBackupAge(new Date(2026, 11, 20, 9, 5).toISOString(), now)).toBe('oggi alle 09:05');
    expect(describeBackupAge(new Date(2026, 11, 19, 9, 5).toISOString(), now)).toBe('ieri alle 09:05');
    expect(describeBackupAge(new Date(2026, 11, 16, 9, 5).toISOString(), now)).toBe('4 giorni fa (16/12/2026)');
  });
});

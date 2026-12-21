/**
 * Backup bookkeeping shared by the manual export and the automatic backup.
 * Pure functions plus two small localStorage records: no Angular, so it can be unit-tested.
 */

export type VracuBackupMethod = 'download' | 'folder' | 'share';

export interface VracuBackupRecord {
  /** ISO time the backup file was completed. */
  at: string;
  filename: string;
  method: VracuBackupMethod;
}

export const BACKUP_RECORD_KEY = 'vracu_last_backup_v1';
export const MANAGEMENT_CHANGED_KEY = 'vracu_management_changed_at_v1';
export const BACKUP_FILE_PREFIX = 'VRACU_BACKUP_';
/** Copies kept in the backup folder; older automatic copies are removed. */
export const BACKUP_FILES_TO_KEEP = 15;
/** Minimum interval between two automatic copies in the folder while the user keeps working. */
export const AUTO_BACKUP_MIN_INTERVAL_MS = 10 * 60 * 1000;
/** Without an automatic folder, the reminder appears when unsaved changes are older than this. */
export const BACKUP_REMINDER_AFTER_MS = 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadBackupRecord(): VracuBackupRecord | null {
  try {
    const raw = storage()?.getItem(BACKUP_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VracuBackupRecord>;
    if (typeof parsed.at !== 'string' || Number.isNaN(Date.parse(parsed.at))) return null;
    const method: VracuBackupMethod = parsed.method === 'folder' || parsed.method === 'share' ? parsed.method : 'download';
    return { at: parsed.at, filename: typeof parsed.filename === 'string' ? parsed.filename : '', method };
  } catch {
    return null;
  }
}

export function saveBackupRecord(record: VracuBackupRecord): void {
  try {
    storage()?.setItem(BACKUP_RECORD_KEY, JSON.stringify(record));
  } catch {
    // Quota or private mode: the reminder will simply show again.
  }
}

export function markManagementChanged(at = new Date()): void {
  try {
    storage()?.setItem(MANAGEMENT_CHANGED_KEY, at.toISOString());
  } catch {
    // Ignore: survey timestamps still drive the reminder.
  }
}

export function loadManagementChangedAt(): string | null {
  try {
    return storage()?.getItem(MANAGEMENT_CHANGED_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Latest valid timestamp among the given ISO strings, in ms (0 when none). */
export function latestTimestamp(values: (string | null | undefined)[]): number {
  let max = 0;
  for (const value of values) {
    const ms = value ? Date.parse(value) : NaN;
    if (!Number.isNaN(ms) && ms > max) max = ms;
  }
  return max;
}

export type BackupState =
  /** Nothing saved yet: no reminder. */
  | 'empty'
  /** Last backup is newer than the last change. */
  | 'ok'
  /** Changes not in a backup yet, still within the tolerated delay. */
  | 'pending'
  /** Changes not in a backup for longer than the tolerated delay, or never backed up. */
  | 'overdue';

export function backupState(params: {
  lastChangeMs: number;
  lastBackupAt: string | null | undefined;
  nowMs: number;
  reminderAfterMs?: number;
}): BackupState {
  const { lastChangeMs, nowMs } = params;
  const reminderAfterMs = params.reminderAfterMs ?? BACKUP_REMINDER_AFTER_MS;
  if (!lastChangeMs) return 'empty';
  const backupMs = params.lastBackupAt ? Date.parse(params.lastBackupAt) : NaN;
  if (!Number.isNaN(backupMs) && backupMs >= lastChangeMs) return 'ok';
  // The delay runs from the first change not covered by a backup; we only know the last one,
  // so we measure from the last backup when there is one, otherwise from the last change.
  const since = Number.isNaN(backupMs) ? lastChangeMs : backupMs;
  return nowMs - since >= reminderAfterMs ? 'overdue' : 'pending';
}

/** Whether the automatic folder copy should run now. */
export function shouldWriteAutoBackup(params: {
  lastChangeMs: number;
  lastBackupAt: string | null | undefined;
  nowMs: number;
  force?: boolean;
  minIntervalMs?: number;
}): boolean {
  const { lastChangeMs, nowMs } = params;
  if (!lastChangeMs) return false;
  const backupMs = params.lastBackupAt ? Date.parse(params.lastBackupAt) : NaN;
  if (!Number.isNaN(backupMs) && backupMs >= lastChangeMs) return false;
  if (params.force || Number.isNaN(backupMs)) return true;
  return nowMs - backupMs >= (params.minIntervalMs ?? AUTO_BACKUP_MIN_INTERVAL_MS);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local-time file name that sorts chronologically: VRACU_BACKUP_2026-12-20_22-30-05.json */
export function backupFilename(date: Date): string {
  return `${BACKUP_FILE_PREFIX}${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_` +
    `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}.json`;
}

const BACKUP_NAME_RE = /^VRACU_BACKUP_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.json$/;

export function isAutoBackupFilename(name: string): boolean {
  return BACKUP_NAME_RE.test(name);
}

/** Automatic backup files sorted newest first; other files in the folder are ignored. */
export function sortBackupFiles(names: string[]): string[] {
  return names.filter(isAutoBackupFilename).sort((a, b) => b.localeCompare(a));
}

/** Automatic backup files to delete so that only the newest `keep` remain. Never touches other files. */
export function backupFilesToPrune(names: string[], keep = BACKUP_FILES_TO_KEEP): string[] {
  return sortBackupFiles(names).slice(Math.max(1, keep));
}

/** Human description of the age of the last backup, e.g. "oggi alle 10:15", "3 giorni fa". */
export function describeBackupAge(at: string | null | undefined, now = new Date()): string {
  if (!at) return 'mai';
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return 'mai';
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return `oggi alle ${time}`;
  if (days === 1) return `ieri alle ${time}`;
  return `${days} giorni fa (${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()})`;
}

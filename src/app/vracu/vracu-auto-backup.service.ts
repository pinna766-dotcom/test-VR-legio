import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { VracuService } from './vracu.service';
import { VracuManagementService } from './management/vracu-management.service';
import {
  BACKUP_REMINDER_AFTER_MS,
  backupFilename,
  backupFilesToPrune,
  backupState,
  latestTimestamp,
  shouldWriteAutoBackup,
  sortBackupFiles
} from './vracu.backup-record';

/*
 * Automatic backup of the whole archive.
 * - PC (Chrome/Edge): the user picks a folder once; a complete JSON copy is written there
 *   at most every 10 minutes while working and when the app is hidden or closed.
 * - Smartphone or browsers without folder access: the browser cannot write files on its own,
 *   so the app prepares the copy and asks for one tap to save or share it (Drive, Files, mail)
 *   when the changes have gone unsaved for more than a day.
 */

export type BackupMode = 'folder' | 'share' | 'download';
export type FolderPermission = 'none' | 'granted' | 'prompt' | 'denied';

/* Minimal typings for the File System Access API, not yet in lib.dom for every TS target. */
interface FsWritable {
  write(data: Blob | string): Promise<void>;
  close(): Promise<void>;
}
interface FsFileHandle {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FsWritable>;
}
interface FsDirectoryHandle {
  kind: 'directory';
  name: string;
  values(): AsyncIterable<FsFileHandle | FsDirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  removeEntry(name: string): Promise<void>;
  queryPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
}
type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: { id?: string; mode?: 'readwrite'; startIn?: string }) => Promise<FsDirectoryHandle>;
};

const HANDLE_DB = 'vracu_backup_folder';
const HANDLE_STORE = 'handles';
const HANDLE_KEY = 'backup-folder';
const TICK_MS = 60_000;

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(HANDLE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(HANDLE_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function handleDbOp<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openHandleDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = op(db.transaction(HANDLE_STORE, mode).objectStore(HANDLE_STORE));
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

@Injectable({ providedIn: 'root' })
export class VracuAutoBackupService {
  private readonly vracu = inject(VracuService);
  private readonly mgmt = inject(VracuManagementService);

  private readonly browser = typeof window !== 'undefined' && typeof document !== 'undefined';
  /** Folder access exists in this browser (desktop Chrome/Edge; not Safari, Firefox, iOS). */
  readonly folderSupported = this.browser && typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
  // Inside a frame (e.g. the claude.ai viewer) Web Share is normally refused: use the download instead.
  readonly shareSupported = this.browser && window.self === window.top && typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' && typeof navigator.canShare === 'function';

  private dirHandle: FsDirectoryHandle | null = null;
  readonly folderName = signal<string | null>(null);
  readonly folderPermission = signal<FolderPermission>('none');
  readonly busy = signal(false);
  readonly lastError = signal<string | null>(null);
  readonly folderFiles = signal<string[]>([]);
  readonly now = signal(Date.now());
  /** User closed the reminder: hidden until the next change after this moment. */
  private readonly dismissedAt = signal(0);
  /** Smartphone: file prepared in advance so that the share sheet opens within the user's tap. */
  private prepared: { file: File; forChangeMs: number } | null = null;

  readonly mode = computed<BackupMode>(() =>
    this.folderName() ? 'folder' : this.shareSupported ? 'share' : 'download');

  // An empty archive cannot be exported (the backup format requires at least one survey).
  readonly lastChangeMs = computed(() => this.vracu.archivedSurveys().length === 0 ? 0 : latestTimestamp([
    this.vracu.lastSavedTimestamp(),
    this.vracu.managementChangedAt(),
    ...this.vracu.archivedSurveys().map((item) => item.lastSavedTimestamp)
  ]));

  readonly state = computed(() => backupState({
    lastChangeMs: this.lastChangeMs(),
    lastBackupAt: this.vracu.lastBackup()?.at,
    nowMs: this.now(),
    // With a working folder the copy is automatic: warn only if it has been failing for a day.
    reminderAfterMs: BACKUP_REMINDER_AFTER_MS
  }));

  /** What the banner at the top of the app should ask, if anything. */
  readonly reminder = computed<'reconnect' | 'overdue' | 'error' | null>(() => {
    if (!this.browser) return null;
    if (this.folderName() && this.folderPermission() !== 'granted' && this.lastChangeMs() > this.dismissedAt()) {
      return 'reconnect';
    }
    if (this.state() !== 'overdue' || this.lastChangeMs() <= this.dismissedAt()) return null;
    return this.folderName() && this.lastError() ? 'error' : 'overdue';
  });

  constructor() {
    if (!this.browser) return;
    const destroyRef = inject(DestroyRef);
    const timer = window.setInterval(() => {
      this.now.set(Date.now());
      void this.runAutomatic(false);
      if (this.mode() === 'share' && this.state() === 'overdue') void this.prepareShareFile();
    }, TICK_MS);
    const onHidden = () => {
      if (document.visibilityState === 'hidden') void this.runAutomatic(true);
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onHidden);
    destroyRef.onDestroy(() => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onHidden);
    });
    void this.restoreFolderHandle();
  }

  private async restoreFolderHandle(): Promise<void> {
    if (!this.folderSupported || typeof indexedDB === 'undefined') return;
    try {
      const handle = await handleDbOp<FsDirectoryHandle | undefined>('readonly', (s) => s.get(HANDLE_KEY));
      if (!handle) return;
      this.dirHandle = handle;
      this.folderName.set(handle.name);
      this.folderPermission.set(await handle.queryPermission({ mode: 'readwrite' }) as FolderPermission);
      if (this.folderPermission() === 'granted') await this.refreshFolderFiles();
    } catch {
      // Stored handle unusable (folder moved, profile reset): the user can choose it again.
      this.folderPermission.set('none');
    }
  }

  /** PC: choose the backup folder (needs a click). Writes the first copy right away. */
  async chooseFolder(): Promise<void> {
    const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
    if (!picker) return;
    try {
      const handle = await picker.call(window, { id: 'vracu-backup', mode: 'readwrite', startIn: 'documents' });
      if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') {
        this.vracu.showSaveNotification('Permesso di scrittura sulla cartella non concesso.', 'warning');
        return;
      }
      await handleDbOp('readwrite', (s) => s.put(handle, HANDLE_KEY));
      this.dirHandle = handle;
      this.folderName.set(handle.name);
      this.folderPermission.set('granted');
      this.lastError.set(null);
      this.vracu.showSaveNotification(`Backup automatico attivo nella cartella «${handle.name}».`);
      await this.writeFolderBackup(true);
    } catch (error) {
      if (isAbort(error)) return;
      const blocked = error instanceof DOMException && error.name === 'SecurityError';
      this.vracu.showSaveNotification(blocked
        ? 'Questo contesto non consente di scegliere una cartella. Apri VR Legio direttamente in Chrome o Edge.'
        : `Cartella non impostata. ${errorMessage(error)}`, 'error');
    }
  }

  /** PC: after a browser restart Chrome may ask again for permission; this needs a click. */
  async reconnectFolder(): Promise<void> {
    if (!this.dirHandle) return this.chooseFolder();
    try {
      const permission = await this.dirHandle.requestPermission({ mode: 'readwrite' });
      this.folderPermission.set(permission as FolderPermission);
      if (permission === 'granted') {
        this.lastError.set(null);
        await this.refreshFolderFiles();
        await this.writeFolderBackup(true);
      }
    } catch (error) {
      this.vracu.showSaveNotification(`Cartella non raggiungibile. ${errorMessage(error)}`, 'error');
    }
  }

  async forgetFolder(): Promise<void> {
    try {
      await handleDbOp('readwrite', (s) => s.delete(HANDLE_KEY));
    } catch {
      // Nothing stored.
    }
    this.dirHandle = null;
    this.folderName.set(null);
    this.folderPermission.set('none');
    this.folderFiles.set([]);
    this.vracu.showSaveNotification('Backup automatico su cartella disattivato.', 'warning');
  }

  /** Called by the timer and when the app is hidden: writes only if there are new changes. */
  private async runAutomatic(force: boolean): Promise<void> {
    if (!this.dirHandle || this.folderPermission() !== 'granted' || this.busy()) return;
    if (!shouldWriteAutoBackup({
      lastChangeMs: this.lastChangeMs(), lastBackupAt: this.vracu.lastBackup()?.at, nowMs: Date.now(), force
    })) return;
    await this.writeFolderBackup(false);
  }

  /** Writes a complete copy to the folder and removes the oldest automatic copies. */
  async writeFolderBackup(manual: boolean): Promise<boolean> {
    if (!this.dirHandle || this.busy()) return false;
    this.busy.set(true);
    try {
      if ((await this.dirHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        this.folderPermission.set('prompt');
        return false;
      }
      const startedAt = new Date();
      const { json, stats } = await this.vracu.buildArchiveBackup(undefined, this.mgmt.store());
      const filename = backupFilename(startedAt);
      const fileHandle = await this.dirHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(new Blob([json], { type: 'application/json' }));
      await writable.close();
      this.vracu.recordBackup({ at: startedAt.toISOString(), filename, method: 'folder' });
      this.lastError.set(null);
      const names = await this.refreshFolderFiles();
      for (const old of backupFilesToPrune(names)) {
        await this.dirHandle.removeEntry(old).catch(() => undefined);
      }
      await this.refreshFolderFiles();
      if (manual) {
        this.vracu.showSaveNotification(
          `Backup salvato in «${this.dirHandle.name}» (${stats.surveysCount} fascicoli, ${stats.photosCount} foto).`);
      }
      return true;
    } catch (error) {
      this.lastError.set(errorMessage(error));
      if (manual) this.vracu.showSaveNotification(`Backup automatico non riuscito. ${errorMessage(error)}`, 'error');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private async refreshFolderFiles(): Promise<string[]> {
    if (!this.dirHandle) return [];
    const names: string[] = [];
    for await (const entry of this.dirHandle.values()) {
      if (entry.kind === 'file') names.push(entry.name);
    }
    this.folderFiles.set(sortBackupFiles(names));
    return names;
  }

  /** PC: restores one of the copies in the backup folder, with the usual confirmation. */
  async restoreFromFolder(filename: string): Promise<void> {
    if (!this.dirHandle) return;
    try {
      if (this.folderPermission() !== 'granted') await this.reconnectFolder();
      const file = await (await this.dirHandle.getFileHandle(filename)).getFile();
      await this.mgmt.importFullArchiveJson(await file.text());
    } catch (error) {
      this.vracu.showSaveNotification(`Ripristino non riuscito. ${errorMessage(error)}`, 'error');
    }
  }

  private async buildShareFile(): Promise<File> {
    const forChangeMs = this.lastChangeMs();
    if (this.prepared && this.prepared.forChangeMs === forChangeMs) return this.prepared.file;
    const { json } = await this.vracu.buildArchiveBackup(undefined, this.mgmt.store());
    const name = backupFilename(new Date());
    let file = new File([json], name, { type: 'application/json' });
    // Chrome on Android shares only some file types: JSON is refused, plain text is accepted.
    // The restore reads the content, so the .txt copy restores like the .json one.
    if (!navigator.canShare({ files: [file] })) {
      file = new File([json], `${name}.txt`, { type: 'text/plain' });
    }
    this.prepared = { file, forChangeMs };
    return file;
  }

  /** Smartphone: prepares the file while the reminder is shown, so the tap opens the share sheet at once. */
  async prepareShareFile(): Promise<void> {
    if (this.busy() || !this.shareSupported) return;
    try {
      await this.buildShareFile();
    } catch {
      this.prepared = null;
    }
  }

  /**
   * One-tap backup: folder on PC, share sheet on smartphone (Drive, Files, e-mail), download otherwise.
   * Must be called from a click.
   */
  async backupNow(): Promise<void> {
    if (this.mode() === 'folder') {
      if (this.folderPermission() !== 'granted') return this.reconnectFolder();
      await this.writeFolderBackup(true);
      return;
    }
    if (this.mode() === 'share') {
      const ready = this.prepared?.forChangeMs === this.lastChangeMs();
      let file: File;
      this.busy.set(true);
      try {
        file = await this.buildShareFile();
      } catch (error) {
        this.vracu.showSaveNotification(`Backup interrotto. ${errorMessage(error)}`, 'error');
        return;
      } finally {
        this.busy.set(false);
      }
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Backup VR Legio' });
          this.vracu.recordBackup({ at: new Date().toISOString(), filename: file.name, method: 'share' });
          this.vracu.showSaveNotification('Backup condiviso. Controlla che sia arrivato a destinazione (Drive, File, e-mail).');
          return;
        } catch (error) {
          if (isAbort(error)) return;
          // The tap "expired" while the file was being prepared: the file is ready now.
          if (!ready && error instanceof DOMException && error.name === 'NotAllowedError') {
            this.vracu.showSaveNotification('Backup pronto: tocca di nuovo «Salva backup» per inviarlo.', 'warning');
            return;
          }
        }
      }
    }
    await this.vracu.exportArchiveJson(this.mgmt.store());
  }

  dismissReminder(): void {
    this.dismissedAt.set(this.lastChangeMs());
  }
}

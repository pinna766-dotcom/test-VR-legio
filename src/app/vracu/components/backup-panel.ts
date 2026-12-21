import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { VracuAutoBackupService } from '../vracu-auto-backup.service';
import { describeBackupAge } from '../vracu.backup-record';

/** Floating reminder (bottom of the screen, visible while scrolling on a phone) shown when the archive has gone too long without a backup. */
@Component({
  selector: 'app-backup-reminder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (backup.reminder(); as kind) {
      <div role="status" class="print:hidden fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 rounded-2xl shadow-2xl bg-amber-50 border border-amber-300 text-amber-950 px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
        <mat-icon class="text-amber-700 text-base! w-5! h-5! leading-none! shrink-0">backup</mat-icon>
        <p class="m-0 flex-1 min-w-[12rem]">
          @switch (kind) {
            @case ('reconnect') {
              Il browser chiede di nuovo il permesso per la cartella di backup «{{ backup.folderName() }}».
            }
            @case ('error') {
              Il backup automatico non riesce a scrivere nella cartella. Ultimo backup: {{ age() }}.
            }
            @default {
              Modifiche non ancora salvate in un backup. Ultimo backup: {{ age() }}.
              I dati stanno solo in questo browser.
            }
          }
        </p>
        <div class="flex items-center gap-2">
          <button type="button" (click)="backup.backupNow()" [disabled]="backup.busy()"
                  class="px-3 py-2 sm:py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-bold cursor-pointer disabled:opacity-60">
            {{ kind === 'reconnect' ? 'Riattiva' : backup.busy() ? 'Preparo…' : 'Salva backup' }}
          </button>
          <button type="button" (click)="backup.dismissReminder()"
                  class="px-2 py-2 sm:py-1.5 rounded-lg hover:bg-amber-100 text-amber-900 cursor-pointer" aria-label="Ricordamelo più tardi">
            Più tardi
          </button>
        </div>
      </div>
    }
  `
})
export class BackupReminder {
  readonly backup = inject(VracuAutoBackupService);
  private readonly vracu = inject(VracuService);
  readonly age = computed(() => {
    this.backup.now();
    return describeBackupAge(this.vracu.lastBackup()?.at);
  });
}

/** Backup settings and restore, inside the archive window. */
@Component({
  selector: 'app-backup-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <section class="px-4 sm:px-6 py-3 border-b border-slate-200 bg-white text-xs space-y-2" aria-labelledby="backup-panel-title">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 id="backup-panel-title" class="m-0 text-sm font-bold text-slate-800 flex items-center gap-1.5">
          <mat-icon class="text-base! w-5! h-5! leading-none! text-emerald-700">{{ backup.state() === 'ok' ? 'cloud_done' : 'backup' }}</mat-icon>
          Backup
        </h3>
        <span class="text-slate-600">
          Ultimo: <strong>{{ age() }}</strong>
          @if (vracu.lastBackup()?.method === 'folder') { (cartella) }
          @else if (vracu.lastBackup()?.method === 'share') { (condiviso) }
          @if (backup.state() === 'pending' || backup.state() === 'overdue') {
            · <span class="text-amber-700 font-semibold">ci sono modifiche successive</span>
          }
        </span>
      </div>

      @if (backup.folderName()) {
        <p class="m-0 text-slate-700">
          Backup automatico nella cartella <strong>«{{ backup.folderName() }}»</strong>: una copia completa al massimo ogni
          10 minuti mentre lavori e alla chiusura dell'app; restano le ultime 15.
          @if (backup.folderPermission() !== 'granted') {
            <span class="text-amber-700 font-semibold"> In pausa: serve di nuovo il permesso.</span>
          }
          @if (backup.lastError()) {
            <span class="text-rose-700"> Ultimo errore: {{ backup.lastError() }}</span>
          }
        </p>
      } @else if (backup.folderSupported) {
        <p class="m-0 text-slate-700">
          Scegli una cartella del PC (meglio se sincronizzata con OneDrive, Google Drive o Dropbox): l'app vi salverà
          da sola una copia completa dei fascicoli.
        </p>
      } @else if (backup.shareSupported) {
        <p class="m-0 text-slate-700">
          Su questo dispositivo il browser non può salvare file da solo. Dopo un giorno con modifiche non salvate
          compare un promemoria: un tocco e scegli dove mandare la copia (Drive, File, e-mail).
        </p>
      } @else {
        <p class="m-0 text-slate-700">
          Questo browser non permette il salvataggio automatico: dopo un giorno con modifiche non salvate compare
          un promemoria per scaricare la copia.
        </p>
      }

      <div class="flex flex-wrap gap-2">
        <button type="button" (click)="backup.backupNow()" [disabled]="backup.busy()"
                class="px-3 py-2 sm:py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
          <mat-icon class="text-sm! w-4! h-4! leading-none!">save</mat-icon>
          <span>{{ backup.busy() ? 'Preparo…' : 'Salva backup ora' }}</span>
        </button>
        @if (backup.folderSupported) {
          @if (!backup.folderName()) {
            <button type="button" (click)="backup.chooseFolder()"
                    class="px-3 py-2 sm:py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer">
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-brand-700">create_new_folder</mat-icon>
              <span>Attiva backup automatico su cartella</span>
            </button>
          } @else {
            @if (backup.folderPermission() !== 'granted') {
              <button type="button" (click)="backup.reconnectFolder()"
                      class="px-3 py-2 sm:py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-lg cursor-pointer">
                Riattiva permesso
              </button>
            }
            <button type="button" (click)="backup.chooseFolder()"
                    class="px-3 py-2 sm:py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg cursor-pointer">
              Cambia cartella
            </button>
            <button type="button" (click)="backup.forgetFolder()"
                    class="px-3 py-2 sm:py-1.5 bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 rounded-lg cursor-pointer">
              Disattiva
            </button>
          }
        }
      </div>

      @if (backup.folderName() && backup.folderFiles().length) {
        <div class="flex flex-wrap items-center gap-2 pt-1">
          <label for="backup-restore-select" class="text-slate-600">Ripristina dalla cartella:</label>
          <select id="backup-restore-select" class="border border-slate-300 rounded-lg px-2 py-1.5 bg-white max-w-full"
                  (change)="selected.set($any($event.target).value)">
            @for (name of backup.folderFiles(); track name) {
              <option [value]="name" [selected]="name === selectedFile()">{{ label(name) }}</option>
            }
          </select>
          <button type="button" (click)="backup.restoreFromFolder(selectedFile())"
                  class="px-3 py-2 sm:py-1.5 bg-white hover:bg-amber-50 border border-amber-300 text-amber-800 font-semibold rounded-lg cursor-pointer">
            Ripristina
          </button>
        </div>
      }
      <p class="m-0 text-[11px] text-slate-500">
        Per ripristinare da un altro dispositivo usa «Importa Archivio» e scegli il file di backup (.json o .json.txt).
        Il ripristino chiede conferma prima di sostituire fascicoli esistenti.
      </p>
    </section>
  `
})
export class BackupPanel {
  readonly backup = inject(VracuAutoBackupService);
  readonly vracu = inject(VracuService);
  readonly selected = signal<string | null>(null);
  readonly selectedFile = computed(() => {
    const files = this.backup.folderFiles();
    const chosen = this.selected();
    return chosen && files.includes(chosen) ? chosen : files[0] ?? '';
  });
  readonly age = computed(() => {
    this.backup.now();
    return describeBackupAge(this.vracu.lastBackup()?.at);
  });

  /** VRACU_BACKUP_2026-12-20_22-30-05.json → 20/12/2026 22:30 */
  label(name: string): string {
    const m = /(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})/.exec(name);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : name;
  }
}

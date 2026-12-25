import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuManagementService } from '../management/vracu-management.service';

@Component({
  selector: 'app-archive-delete-confirm-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (mgmt.pendingArchiveDeletion(); as impact) {
      <div
        class="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-delete-modal-title"
      >
        <div class="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-fade-in">
          <!-- Danger Header -->
          <div class="bg-rose-950 text-white px-6 py-4 flex items-center justify-between gap-3 border-b border-rose-900">
            <div class="flex items-center gap-3 min-w-0">
              <span class="p-2 bg-rose-500/20 text-rose-300 rounded-xl shrink-0">
                <mat-icon class="leading-none!">{{ headerIcon() }}</mat-icon>
              </span>
              <div class="min-w-0">
                <h2 id="archive-delete-modal-title" class="text-base font-extrabold tracking-tight m-0">
                  {{ headerTitle() }}
                </h2>
                <p class="text-xs text-rose-200/90 m-0 mt-0.5">
                  Azione irreversibile sull'archivio locale del browser
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="mgmt.cancelArchiveDeletion()"
              class="text-rose-200 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition cursor-pointer shrink-0"
              aria-label="Annulla e chiudi"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <!-- Body -->
          <div class="p-6 overflow-y-auto flex-1 space-y-4 text-xs text-slate-700">
            <!-- Target surveys preview -->
            <div class="space-y-2">
              <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Fascicoli interessati dalla cancellazione ({{ impact.surveysCount }})
              </div>
              @if (impact.targetSurveyLabels.length > 0) {
                <div class="rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/70">
                  @for (item of visibleTargets(); track item.id) {
                    <div class="px-3.5 py-2 flex items-center justify-between gap-3">
                      <div class="min-w-0">
                        <div class="font-semibold text-slate-900 truncate">{{ item.title }}</div>
                        <div class="text-[11px] text-slate-500 truncate">{{ item.clientName }}</div>
                      </div>
                      <span class="tabular-nums font-medium text-[11px] text-slate-600 shrink-0">{{ item.date }}</span>
                    </div>
                  }
                  @if (hiddenTargetsCount() > 0) {
                    <div class="px-3.5 py-2 text-[11px] font-semibold text-slate-600 bg-slate-100/80">
                      + altri {{ hiddenTargetsCount() }} fascicoli inclusi nella cancellazione
                    </div>
                  }
                </div>
              } @else {
                <div class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-slate-600">
                  Rimozione completa dei dati gestionali e degli snapshot residui in archivio locale.
                </div>
              }
            </div>

            <!-- Active survey warning -->
            @if (impact.affectsActiveSurvey) {
              <div class="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-start gap-2.5 text-amber-950">
                <mat-icon class="text-base! w-4! h-4! text-amber-700 shrink-0 mt-0.5">warning_amber</mat-icon>
                <p class="m-0 leading-relaxed">
                  <strong>Include il sopralluogo attualmente aperto in editor.</strong>
                  @if (impact.remainingSurveysCount > 0) {
                    Dopo la cancellazione verrà caricato automaticamente il prossimo fascicolo disponibile in archivio.
                  } @else {
                    L'archivio resterà completamente vuoto e l'editor verrà riportato su una scheda vuota non ancora archiviata.
                  }
                </p>
              </div>
            }

            <!-- Cascade impact breakdown -->
            <div class="space-y-2">
              <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Pulizia a cascata dei dati collegati
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div class="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Sopralluoghi</div>
                  <div class="text-base font-bold text-rose-950 tabular-nums">{{ impact.surveysCount }}</div>
                </div>
                <div class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Stati / Note criticità</div>
                  <div class="text-base font-bold text-slate-900 tabular-nums">
                    {{ impact.ncOverlaysCount }}
                    @if (impact.ncProgressNotesCount > 0) {
                      <span class="text-[11px] font-sans font-medium text-slate-500">({{ impact.ncProgressNotesCount }} note)</span>
                    }
                  </div>
                </div>
                <div class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Azioni Correttive</div>
                  <div class="text-base font-bold text-slate-900 tabular-nums">{{ impact.correctiveActionOverlaysCount }}</div>
                </div>
                <div class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Revisioni DVR</div>
                  <div class="text-base font-bold text-slate-900 tabular-nums">{{ impact.dvrRevisionsCount }}</div>
                </div>
                <div class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Manutenzioni orfane</div>
                  <div class="text-base font-bold text-slate-900 tabular-nums">{{ impact.orphanedMaintenanceCount }}</div>
                </div>
                <div class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Snapshot ripristino</div>
                  <div class="text-base font-bold text-slate-900 tabular-nums">{{ impact.snapshotsCount }}</div>
                </div>
              </div>
              @if (impact.orphanedFacilitiesCount > 0 || impact.orphanedClientsCount > 0) {
                <p class="text-[11px] text-slate-500 m-0">
                  Verranno inoltre rimossi dall'anagrafica gestionale
                  <strong>{{ impact.orphanedFacilitiesCount }}</strong>
                  {{ impact.orphanedFacilitiesCount === 1 ? 'struttura' : 'strutture' }} e
                  <strong>{{ impact.orphanedClientsCount }}</strong>
                  {{ impact.orphanedClientsCount === 1 ? 'cliente' : 'clienti' }}
                  rimasti senza sopralluoghi associati.
                </p>
              }
            </div>

            <!-- Optional Pre-Deletion JSON Backup Section -->
            <div class="rounded-xl border border-emerald-200 bg-emerald-50/75 p-4 space-y-2.5">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="space-y-1 min-w-0">
                  <div class="font-bold text-emerald-950 flex items-center gap-1.5">
                    <mat-icon class="text-[18px]! w-[18px]! h-[18px]! text-emerald-700 leading-none! shrink-0">backup</mat-icon>
                    <span>Backup di sicurezza facoltativo (JSON)</span>
                  </div>
                  <p class="text-[11px] text-emerald-900/90 m-0 leading-relaxed">
                    Scarica una copia completa dell'archivio (fascicoli, note sulle criticità, azioni correttive, manutenzioni e revisioni DVR) prima di procedere.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="mgmt.downloadBackupBeforeDeletion()"
                  [disabled]="mgmt.preparingDeletionBackup()"
                  class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none! shrink-0">download</mat-icon>
                  <span>{{ mgmt.preparingDeletionBackup() ? 'Preparazione in corso…' : 'Scarica backup JSON' }}</span>
                </button>
              </div>

              @if (mgmt.lastDeletionBackupFilename(); as backupFile) {
                <div class="rounded-lg bg-white border border-emerald-300 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-900 font-semibold">
                  <mat-icon class="text-sm! w-4! h-4! text-emerald-600 shrink-0 leading-none!">check_circle</mat-icon>
                  <span class="truncate">Verifica il download di <span class="tabular-nums font-bold">{{ backupFile }}</span></span>
                </div>
              }
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span class="text-[11px] text-slate-500">
              @if (impact.remainingSurveysCount === 0) {
                L'archivio locale verrà completamente svuotato.
              } @else {
                Resteranno {{ impact.remainingSurveysCount }} fascicoli in archivio.
              }
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="mgmt.cancelArchiveDeletion()"
                class="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 transition cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                (click)="mgmt.confirmArchiveDeletion()"
                [disabled]="mgmt.preparingDeletionBackup()"
                class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-700 hover:bg-rose-600 text-white shadow-xs transition cursor-pointer"
              >
                <mat-icon class="text-sm! w-4! h-4! leading-none!">delete_forever</mat-icon>
                <span>{{ confirmButtonLabel() }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `
})
export class ArchiveDeleteConfirmModal {
  readonly mgmt = inject(VracuManagementService);

  readonly visibleTargets = computed(() => {
    const impact = this.mgmt.pendingArchiveDeletion();
    return impact ? impact.targetSurveyLabels.slice(0, 5) : [];
  });

  readonly hiddenTargetsCount = computed(() => {
    const impact = this.mgmt.pendingArchiveDeletion();
    if (!impact) return 0;
    return Math.max(0, impact.targetSurveyLabels.length - 5);
  });

  readonly headerIcon = computed(() => {
    const mode = this.mgmt.pendingArchiveDeletion()?.mode;
    if (mode === 'clear_all') return 'delete_sweep';
    if (mode === 'multiple') return 'delete_forever';
    return 'delete_outline';
  });

  readonly headerTitle = computed(() => {
    const impact = this.mgmt.pendingArchiveDeletion();
    if (!impact) return 'Elimina Fascicolo';
    if (impact.mode === 'clear_all') return 'Svuota Intero Archivio Fascicoli';
    if (impact.mode === 'multiple') return `Elimina ${impact.surveysCount} Fascicoli Selezionati`;
    return 'Elimina Fascicolo e Dati Collegati';
  });

  readonly confirmButtonLabel = computed(() => {
    const impact = this.mgmt.pendingArchiveDeletion();
    if (!impact) return 'Elimina Definitivamente';
    if (impact.mode === 'clear_all') return 'Svuota Archivio Definitivamente';
    if (impact.mode === 'multiple') return `Elimina ${impact.surveysCount} Fascicoli`;
    return 'Elimina Definitivamente';
  });
}

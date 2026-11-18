import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { VracuSnapshot } from '../vracu.types';

@Component({
  selector: 'app-snapshot-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-fade-in">
        
        <!-- Header -->
        <div class="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg">
              <mat-icon class="leading-none!">history</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Storico Salvataggi & Snapshot di Recupero</h2>
              <p class="text-xs text-slate-300">Punti di ripristino automatici e manuali salvati in locale nel browser</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Chiudi storico snapshot"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Controls Banner -->
        <div class="bg-slate-50 border-b border-stone-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <!-- Auto-save Toggle & Interval -->
          <div class="flex items-center gap-4">
            <label class="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
              <input
                type="checkbox"
                [checked]="vracuService.isAutoSaveActive()"
                (change)="vracuService.toggleAutoSave(!vracuService.isAutoSaveActive())"
                class="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
              />
              <span>Salvataggio periodico automatico</span>
            </label>

            <div class="flex items-center gap-1.5 text-stone-600">
              <span>Ogni:</span>
              <button
                type="button"
                (click)="vracuService.setAutoSaveInterval(15)"
                class="px-2 py-0.5 rounded border transition-colors cursor-pointer"
                [class.bg-emerald-600]="vracuService.autoSaveIntervalSec() === 15"
                [class.text-white]="vracuService.autoSaveIntervalSec() === 15"
                [class.border-emerald-600]="vracuService.autoSaveIntervalSec() === 15"
                [class.bg-white]="vracuService.autoSaveIntervalSec() !== 15"
                [class.text-slate-700]="vracuService.autoSaveIntervalSec() !== 15"
              >15s</button>
              <button
                type="button"
                (click)="vracuService.setAutoSaveInterval(30)"
                class="px-2 py-0.5 rounded border transition-colors cursor-pointer"
                [class.bg-emerald-600]="vracuService.autoSaveIntervalSec() === 30"
                [class.text-white]="vracuService.autoSaveIntervalSec() === 30"
                [class.border-emerald-600]="vracuService.autoSaveIntervalSec() === 30"
                [class.bg-white]="vracuService.autoSaveIntervalSec() !== 30"
                [class.text-slate-700]="vracuService.autoSaveIntervalSec() !== 30"
              >30s</button>
              <button
                type="button"
                (click)="vracuService.setAutoSaveInterval(60)"
                class="px-2 py-0.5 rounded border transition-colors cursor-pointer"
                [class.bg-emerald-600]="vracuService.autoSaveIntervalSec() === 60"
                [class.text-white]="vracuService.autoSaveIntervalSec() === 60"
                [class.border-emerald-600]="vracuService.autoSaveIntervalSec() === 60"
                [class.bg-white]="vracuService.autoSaveIntervalSec() !== 60"
                [class.text-slate-700]="vracuService.autoSaveIntervalSec() !== 60"
              >60s</button>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="vracuService.saveNow('manuale')"
              class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">bookmark_add</mat-icon>
              <span>Salva Snapshot Ora</span>
            </button>
            @if (vracuService.snapshots().length > 0) {
              <button
                type="button"
                (click)="vracuService.clearSnapshots()"
                class="px-2.5 py-1.5 text-stone-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                title="Svuota tutti gli snapshot archiviati"
              >
                <mat-icon class="text-sm! w-4! h-4! leading-none!">delete_sweep</mat-icon>
              </button>
            }
          </div>
        </div>

        <!-- Snapshots List -->
        <div class="p-6 overflow-y-auto space-y-3 flex-1 bg-stone-50/50">
          @if (vracuService.snapshots().length === 0) {
            <div class="text-center py-12 px-4 bg-white rounded-xl border border-dashed border-stone-300">
              <mat-icon class="text-stone-300 text-4xl! w-10! h-10! mb-2">inventory_2</mat-icon>
              <h3 class="text-sm font-bold text-slate-800">Nessuno snapshot archiviato al momento</h3>
              <p class="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
                Gli snapshot vengono creati periodicamente (ogni {{ vracuService.autoSaveIntervalSec() }} secondi) durante la compilazione o cliccando su "Salva Snapshot Ora".
              </p>
              <button
                type="button"
                (click)="vracuService.saveNow('manuale')"
                class="mt-4 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <mat-icon class="text-sm! w-4! h-4! leading-none!">save</mat-icon>
                Crea Primo Snapshot
              </button>
            </div>
          } @else {
            <p class="text-xs text-stone-500 font-medium">
              Ultimi {{ vracuService.snapshots().length }} punti di ripristino memorizzati (il più recente in cima):
            </p>

            @for (snap of vracuService.snapshots(); track snap.id) {
              <div class="bg-white rounded-xl border border-stone-200 p-4 shadow-xs hover:border-indigo-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="space-y-1 min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-bold text-slate-900 truncate">
                      {{ snap.denominazione || 'Sopralluogo Senza Nome' }}
                    </span>
                    <span class="px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide border uppercase"
                          [class.bg-emerald-50]="snap.trigger === 'auto_periodico'"
                          [class.text-emerald-700]="snap.trigger === 'auto_periodico'"
                          [class.border-emerald-200]="snap.trigger === 'auto_periodico'"
                          [class.bg-indigo-50]="snap.trigger === 'manuale'"
                          [class.text-indigo-700]="snap.trigger === 'manuale'"
                          [class.border-indigo-200]="snap.trigger === 'manuale'"
                          [class.bg-amber-50]="snap.trigger === 'demo' || snap.trigger === 'import'"
                          [class.text-amber-700]="snap.trigger === 'demo' || snap.trigger === 'import'"
                          [class.border-amber-200]="snap.trigger === 'demo' || snap.trigger === 'import'">
                      {{ snap.trigger === 'auto_periodico' ? 'Auto (30s)' : (snap.trigger === 'manuale' ? 'Manuale' : snap.trigger) }}
                    </span>
                    <span class="text-xs text-stone-400">·</span>
                    <span class="text-xs text-stone-500 font-medium">
                      {{ formatTimestamp(snap.timestamp) }} ({{ snap.sizeKb }} KB)
                    </span>
                  </div>

                  <div class="text-xs text-stone-600 flex items-center gap-3 flex-wrap">
                    <span><strong>Committente:</strong> {{ snap.committente }}</span>
                    <span><strong>Tecnico:</strong> {{ snap.tecnico }}</span>
                    <span><strong>Data sopralluogo:</strong> {{ snap.dataSopralluogo }}</span>
                  </div>
                </div>

                <!-- Action buttons for this snapshot -->
                <div class="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    (click)="exportSnapshotJson(snap)"
                    class="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                    title="Scarica questo snapshot in formato JSON"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">download</mat-icon>
                    <span class="hidden sm:inline">JSON</span>
                  </button>

                  <button
                    type="button"
                    (click)="vracuService.restoreSnapshot(snap)"
                    class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    title="Ripristina questo stato e sostituisci la sessione corrente"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">restore</mat-icon>
                    <span>Ripristina</span>
                  </button>

                  <button
                    type="button"
                    (click)="vracuService.deleteSnapshot(snap.id)"
                    class="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    title="Elimina questo singolo snapshot"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">delete</mat-icon>
                  </button>
                </div>
              </div>
            }
          }
        </div>

        <!-- Footer -->
        <div class="bg-stone-100 px-6 py-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>I dati sono conservati nella sandbox del browser anche se offline o senza connessione.</span>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>

      </div>
    </div>
  `
})
export class SnapshotModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  formatTimestamp(iso: string): string {
    try {
      const d = new Date(iso);
      return `${d.toLocaleDateString('it-IT')} alle ${d.toLocaleTimeString('it-IT')}`;
    } catch {
      return iso;
    }
  }

  exportSnapshotJson(snap: VracuSnapshot): void {
    const jsonStr = JSON.stringify(snap.data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (snap.denominazione || 'Sopralluogo').replace(/[^a-zA-Z0-9]/g, '_');
    a.href = url;
    a.download = `SNAPSHOT_VRACU_${safeName}_${snap.formattedTime.replace(/:/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

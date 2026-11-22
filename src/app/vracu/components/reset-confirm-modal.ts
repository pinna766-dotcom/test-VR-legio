import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-reset-confirm-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
    >
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden">
        <!-- Modal Header -->
        <div class="bg-brand-950 text-white px-6 py-4 flex items-center justify-between gap-3 border-b border-brand-800">
          <div class="flex items-center gap-3">
            <span class="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-300 flex items-center justify-center shrink-0">
              <mat-icon class="text-xl! leading-none!">restart_alt</mat-icon>
            </span>
            <div>
              <h2 id="reset-modal-title" class="font-semibold text-base text-white m-0">
                Azzeramento completo campi compilabili
              </h2>
              <p class="text-xs text-sky-200/80 mt-0.5">
                Ripristino del fascicolo corrente a sopralluogo vergine
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            title="Chiudi finestra"
          >
            <mat-icon class="text-lg! leading-none!">close</mat-icon>
          </button>
        </div>

        <!-- Modal Body -->
        <div class="p-6 space-y-4 text-xs text-slate-700 leading-relaxed">
          @if (facilityName()) {
            <div class="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2">
              <span class="text-slate-500 font-medium">Fascicolo attivo:</span>
              <span class="font-semibold text-slate-900 truncate">{{ facilityName() }}</span>
            </div>
          }

          <div class="p-4 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2 text-rose-950">
            <div class="font-semibold flex items-center gap-1.5 text-rose-800">
              <mat-icon class="text-base! w-4! h-4! leading-none!">warning</mat-icon>
              <span>Cosa verrà azzerato in tutta la checklist:</span>
            </div>
            <ul class="list-disc pl-5 space-y-1 text-[11px] text-rose-900">
              <li>Anagrafica generale, committente, tecnico, data e nomina GIDI (Sez. 1–2)</li>
              <li>Classificazione edificio, classe di priorità, tabella e tutte le scelte a 4 stati (reimpostate a <strong>Non verificato</strong>)</li>
              <li>Dati impianti AFS/ACS, torri evaporative, UTA, presenza impianti e descrizione Cap. 5</li>
              <li>Fattori di rischio FR (Sez. 5), rilievi per componente (Sez. 7), misure di campo (Sez. 8) e stati di fatto (Sez. 9)</li>
              <li>Annotazioni finali, foto allegate e firme digitali del Tecnico e del Referente (Sez. 10)</li>
            </ul>
          </div>

          <label class="flex items-start gap-2.5 p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-xl cursor-pointer transition-colors">
            <input
              type="checkbox"
              [checked]="createSafetySnapshot()"
              (change)="toggleSafetySnapshot($event)"
              class="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div class="space-y-0.5">
              <span class="font-semibold text-slate-900 block">
                Salva automaticamente uno snapshot di sicurezza prima di azzerare
              </span>
              <span class="text-[11px] text-slate-500 block">
                Potrai ripristinare i dati attuali in qualsiasi momento da Strumenti → Snapshot &amp; Ripristino.
              </span>
            </div>
          </label>
        </div>

        <!-- Modal Footer -->
        <div class="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">close</mat-icon>
            <span>Annulla</span>
          </button>
          <button
            type="button"
            (click)="confirmReset.emit(createSafetySnapshot())"
            class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">restart_alt</mat-icon>
            <span>Sì, Azzera Tutti i Campi</span>
          </button>
        </div>
      </div>
    </div>
  `
})
export class ResetConfirmModal {
  readonly facilityName = input<string>('');
  readonly closeModal = output<void>();
  readonly confirmReset = output<boolean>();

  readonly createSafetySnapshot = signal<boolean>(true);

  toggleSafetySnapshot(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.createSafetySnapshot.set(checked);
  }
}

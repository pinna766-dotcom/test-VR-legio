import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { DiagnosticIssue } from '../vracu.types';

@Component({
  selector: 'app-diagnostic-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-fade-in">
        <!-- Header -->
        <div class="px-6 py-4 flex items-center justify-between border-b"
             [class.bg-red-950]="hasErrors()"
             [class.text-white]="hasErrors()"
             [class.bg-emerald-950]="!hasErrors()"
             [class.text-white]="!hasErrors()">
          <div class="flex items-center gap-3">
            <span class="p-2 rounded-xl"
                  [class.bg-red-500/20]="hasErrors()"
                  [class.text-red-400]="hasErrors()"
                  [class.bg-emerald-500/20]="!hasErrors()"
                  [class.text-emerald-400]="!hasErrors()">
              <mat-icon class="leading-none!">{{ hasErrors() ? 'warning' : 'task_alt' }}</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Motore di Validazione Finale — "Prima di lasciare il sito"</h2>
              <p class="text-xs opacity-80">Verifica automatica di congruenza tecnica e conformità per organi di vigilanza</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-stone-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Chiudi diagnostica"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Body -->
        <div class="p-6 overflow-y-auto space-y-4 text-sm">
          <!-- Summary alert -->
          @if (hasErrors()) {
            <div class="p-4 bg-red-50 border border-red-300 rounded-xl text-red-900 text-xs flex items-start gap-3">
              <mat-icon class="text-red-600 mt-0.5">error</mat-icon>
              <div>
                <p class="font-bold text-sm">Attenzione: Rilevate {{ errorCount() }} criticità bloccanti</p>
                <p class="mt-1">
                  I rilievi non sono conformi alle regole di chiusura del sopralluogo VRACU. Risolvi le incongruenze prima di redigere la relazione o esportare il verbale definitivo.
                </p>
              </div>
            </div>
          } @else if (warningCount() > 0) {
            <div class="p-4 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-xs flex items-start gap-3">
              <mat-icon class="text-amber-600 mt-0.5">warning_amber</mat-icon>
              <div>
                <p class="font-bold text-sm">Nessun errore bloccante, ma rilevate {{ warningCount() }} avvertenze</p>
                <p class="mt-1">Controlla i punti segnalati per garantire la massima accuratezza del documento.</p>
              </div>
            </div>
          } @else {
            <div class="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 text-xs flex items-start gap-3">
              <mat-icon class="text-emerald-600 mt-0.5">check_circle</mat-icon>
              <div>
                <p class="font-bold text-sm">Validazione superata con successo: sopralluogo congruente!</p>
                <p class="mt-1">Tutte le risposte FR, le note motivazionali, le misure in Sez. 8 e i riscontri in Sez. 9 risultano coerenti.</p>
              </div>
            </div>
          }

          <!-- Diagnostic Rules Checklist -->
          <div class="border border-stone-200 rounded-xl p-3 bg-stone-50 text-xs space-y-2">
            <div class="font-bold uppercase tracking-wider text-stone-600 mb-2">Controlli obbligatori eseguiti:</div>
            <div class="flex items-center gap-2">
              <mat-icon class="text-sm! w-4! h-4! text-emerald-600">check</mat-icon>
              <span>1. Ogni riga FR (Sezione 5) deve avere una risposta selezionata (nessuna voce non rilevata).</span>
            </div>
            <div class="flex items-center gap-2">
              <mat-icon class="text-sm! w-4! h-4! text-emerald-600">check</mat-icon>
              <span>2. Ogni «NO» e ogni «N.A.» in Sezione 5 deve avere una motivazione nella colonna Note.</span>
            </div>
            <div class="flex items-center gap-2">
              <mat-icon class="text-sm! w-4! h-4! text-emerald-600">check</mat-icon>
              <span>3. Nessun fattore FR a «NO» senza lo "Stato di fatto" compilato in Sezione 9.</span>
            </div>
            <div class="flex items-center gap-2">
              <mat-icon class="text-sm! w-4! h-4! text-emerald-600">check</mat-icon>
              <span>4. Ogni voce in Sez. 7 con metodo «Misura» barrata deve avere il relativo valore numerico in Sez. 8.</span>
            </div>
            <div class="flex items-center gap-2">
              <mat-icon class="text-sm! w-4! h-4! text-emerald-600">check</mat-icon>
              <span>5. Le temperature in 8.1 devono riportare tempo di scorrimento; punti di prelievo univoci.</span>
            </div>
            <div class="flex items-center gap-2">
              <mat-icon class="text-sm! w-4! h-4! text-emerald-600">check</mat-icon>
              <span>6. Controlli automatici di coerenza incrociata (Sez. 11): blocco consegna per Classe A senza referente GIDI, verifica temperature ACS/AFS/accumulo vs fattori FR (incluso ACS &lt; 50 °C vs FR.AC.3 / FR.AC.6), rami morti, presenza impianti e tabelle LG 2015.</span>
            </div>
          </div>

          <!-- Issues List -->
          <div class="space-y-2.5">
            <h3 class="text-xs font-bold uppercase tracking-wider text-stone-500">Dettaglio anomalie riscontrate:</h3>
            @if (issues().length === 0) {
              <div class="text-center py-6 text-stone-500 text-xs italic">
                Nessun errore o avvertenza rilevata.
              </div>
            } @else {
              @for (issue of issues(); track $index) {
                <div class="p-3.5 rounded-xl border flex items-start gap-3 transition-colors"
                     [class.bg-red-50/70]="issue.severity === 'ERROR'"
                     [class.border-red-300]="issue.severity === 'ERROR'"
                     [class.bg-amber-50/70]="issue.severity === 'WARNING'"
                     [class.border-amber-300]="issue.severity === 'WARNING'">
                  <mat-icon class="mt-0.5"
                            [class.text-red-600]="issue.severity === 'ERROR'"
                            [class.text-amber-600]="issue.severity === 'WARNING'">
                    {{ issue.severity === 'ERROR' ? 'cancel' : 'warning' }}
                  </mat-icon>
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-2 mb-1">
                      <span class="text-xs font-bold px-2 py-0.5 rounded-md uppercase tracking-wider"
                            [class.bg-red-200]="issue.severity === 'ERROR'"
                            [class.text-red-900]="issue.severity === 'ERROR'"
                            [class.bg-amber-200]="issue.severity === 'WARNING'"
                            [class.text-amber-900]="issue.severity === 'WARNING'">
                        {{ issue.section }} {{ issue.code ? '· ' + issue.code : '' }}
                      </span>
                      <span class="text-[10px] font-semibold text-stone-500">
                        {{ issue.severity === 'ERROR' ? 'Bloccante' : 'Avvertenza' }}
                      </span>
                    </div>
                    <p class="text-xs font-medium text-stone-800 leading-snug">{{ issue.message }}</p>
                    @if (issue.hint) {
                      <p class="text-[11px] text-stone-500 mt-1 italic">Suggerimento: {{ issue.hint }}</p>
                    }
                    <div class="mt-2.5 flex items-center justify-between">
                      <span class="text-[10px] text-stone-400 font-mono">
                        {{ issue.targetId ? '#' + issue.targetId : (issue.sectionId ? '#' + issue.sectionId : '') }}
                      </span>
                      <button
                        type="button"
                        (click)="navigateTarget.emit(issue)"
                        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white border border-stone-300 text-slate-900 hover:text-blue-700 hover:border-blue-400 hover:bg-blue-50 transition-all shadow-2xs cursor-pointer"
                      >
                        <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">near_me</mat-icon>
                        <span>Vai alla domanda / voce</span>
                      </button>
                    </div>
                  </div>
                </div>
              }
            }
          </div>
        </div>

        <!-- Footer -->
        <div class="bg-stone-100 px-6 py-3 border-t border-stone-200 flex justify-between items-center">
          <span class="text-xs text-stone-500">
            {{ errorCount() }} errori bloccanti, {{ warningCount() }} avvertenze
          </span>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  `
})
export class DiagnosticModal {
  readonly issues = input<DiagnosticIssue[]>([]);
  readonly errorCount = input<number>(0);
  readonly warningCount = input<number>(0);
  readonly closeModal = output<void>();
  readonly navigateTarget = output<DiagnosticIssue>();

  hasErrors(): boolean {
    return this.errorCount() > 0;
  }
}

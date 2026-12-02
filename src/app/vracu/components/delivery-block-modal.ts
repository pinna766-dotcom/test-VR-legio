import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrossConsistencyCheckResult } from '../vracu.types';

@Component({
  selector: 'app-delivery-block-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div
      class="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-block-title"
    >
      <div class="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-rose-200 overflow-hidden animate-fade-in">
        <!-- Header -->
        <div class="px-6 py-4 bg-rose-950 text-white border-b border-rose-800 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/35 text-rose-200 flex items-center justify-center shrink-0">
              <mat-icon>gpp_bad</mat-icon>
            </span>
            <div class="min-w-0">
              <div class="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                Controllo di Coerenza Incrociata · Blocco Pre-Consegna
              </div>
              <h2 id="delivery-block-title" class="text-base font-extrabold tracking-tight text-white truncate">
                Esportazione {{ exportFormat() }} bloccata
              </h2>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-rose-200 hover:text-white p-2 rounded-lg hover:bg-white/10 transition cursor-pointer shrink-0"
            aria-label="Chiudi avviso blocco consegna"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Body -->
        <div class="p-6 overflow-y-auto space-y-4">
          <div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 text-xs sm:text-sm leading-relaxed flex items-start gap-3">
            <mat-icon class="text-rose-600 shrink-0 mt-0.5">block</mat-icon>
            <div>
              <p class="font-bold">
                @if (blockers().length === 1) {
                  È presente 1 incoerenza bloccante che impedisce la consegna del documento definitivo.
                } @else {
                  Sono presenti {{ blockers().length }} incoerenze bloccanti che impediscono la consegna del documento definitivo.
                }
              </p>
              <p class="text-xs text-rose-800 mt-1">
                Risolvi i punti elencati qui sotto per riabilitare immediatamente l’esportazione in PDF, Word (.docx) e Report HTML.
              </p>
            </div>
          </div>

          <div class="space-y-3">
            @for (blocker of blockers(); track blocker.id) {
              <div class="p-4 rounded-xl border border-rose-200 bg-white shadow-2xs space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-rose-600 text-white">
                      BLOCCO
                    </span>
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-200 tabular-nums">
                      {{ blocker.code }}
                    </span>
                    <span class="text-[11px] font-semibold text-slate-500">
                      {{ blocker.sectionsInvolved }}
                    </span>
                  </div>
                </div>

                <h3 class="text-sm font-extrabold text-slate-900 leading-snug">
                  {{ blocker.title }}
                </h3>
                <p class="text-xs text-slate-700 leading-relaxed">
                  {{ blocker.message }}
                </p>

                @if (blocker.hint) {
                  <p class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    <strong class="text-slate-700">Come risolvere:</strong> {{ blocker.hint }}
                  </p>
                }

                <div class="pt-1 flex justify-end">
                  <button
                    type="button"
                    (click)="navigateToBlocker.emit(blocker)"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold transition shadow-2xs cursor-pointer"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">near_me</mat-icon>
                    <span>Vai e risolvi</span>
                  </button>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Footer -->
        <div class="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            (click)="openSection11.emit()"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none! text-brand-700">fact_check</mat-icon>
            <span>Apri Sezione 11 (Matrice)</span>
          </button>

          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  `
})
export class DeliveryBlockModal {
  readonly exportFormat = input<'PDF' | 'Word (.docx)' | 'HTML'>('Word (.docx)');
  readonly blockers = input<CrossConsistencyCheckResult[]>([]);
  readonly closeModal = output<void>();
  readonly navigateToBlocker = output<CrossConsistencyCheckResult>();
  readonly openSection11 = output<void>();
}

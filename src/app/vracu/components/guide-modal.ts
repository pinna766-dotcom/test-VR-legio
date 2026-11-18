import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VRACU_SCHEMA } from '../vracu.constants';

@Component({
  selector: 'app-guide-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-fade-in">
        <!-- Header -->
        <div class="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <mat-icon class="leading-none!">menu_book</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">{{ schema.header.title }}</h2>
              <p class="text-xs text-slate-300">{{ schema.header.subtitle }}</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Chiudi guida"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Content Body -->
        <div class="p-6 overflow-y-auto space-y-6 text-sm text-stone-700 leading-relaxed">
          <!-- Institutional Alignment Box -->
          <div class="bg-amber-50/80 border border-amber-300 rounded-xl p-4 text-xs text-amber-900">
            <div class="font-bold uppercase tracking-wider text-amber-800 mb-1 flex items-center gap-1.5">
              <mat-icon class="text-sm! w-4! h-4! leading-none!">verified</mat-icon>
              Modello Operativo & Allineamento Normativo
            </div>
            <p class="mb-2"><strong>Allineamento:</strong> {{ schema.header.alignment }}</p>
            <p><strong>Riferimenti normativi:</strong> {{ schema.header.references }}</p>
          </div>

          <!-- Methodological blocks verbatim -->
          @for (block of schema.header.blocks; track block.title) {
            <div class="border border-stone-200 rounded-xl p-4 bg-stone-50/60 hover:bg-stone-50 transition-colors">
              <h3 class="font-bold text-slate-900 text-sm mb-2 flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-emerald-600"></span>
                {{ block.title }}
              </h3>
              <p class="text-stone-700 leading-relaxed">{{ block.text }}</p>
            </div>
          }

          <!-- Method explanation table -->
          <div class="border border-stone-200 rounded-xl overflow-hidden">
            <div class="bg-stone-100 px-4 py-2 text-xs font-bold uppercase tracking-wider text-stone-700 border-b border-stone-200">
              Significato operativo dei metodi di rilevazione
            </div>
            <div class="divide-y divide-stone-200 text-xs">
              <div class="p-3 flex gap-3">
                <span class="font-bold text-indigo-700 w-16 shrink-0">Vista</span>
                <span class="text-stone-600">Ispezione a vista diretta dell'impianto, dei componenti, delle condutture e dello stato igienico.</span>
              </div>
              <div class="p-3 flex gap-3">
                <span class="font-bold text-amber-700 w-16 shrink-0">Misura</span>
                <span class="text-stone-600">Rilievo strumentale da eseguire in sito (termometro, flussimetro, kit durezza, fotometro disinfettante residuo, manometro differenziale). <strong>Il valore va scritto nella Sezione 8: una casella barrata senza il numero non è un rilievo.</strong></span>
              </div>
              <div class="p-3 flex gap-3">
                <span class="font-bold text-emerald-700 w-16 shrink-0">Doc.</span>
                <span class="text-stone-600">Verifica documentale sulla base di registri, schede di sicurezza, rapporti di prova precedenti e schemi idraulici.</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="bg-stone-100 px-6 py-3 border-t border-stone-200 flex justify-end">
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Chiudi e torna al sopralluogo
          </button>
        </div>
      </div>
    </div>
  `
})
export class GuideModal {
  readonly closeModal = output<void>();
  readonly schema = VRACU_SCHEMA;
}

import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { VracuTemplateType } from '../vracu.types';

@Component({
  selector: 'app-template-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-fade-in">
        
        <!-- Header -->
        <div class="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg">
              <mat-icon class="leading-none!">auto_stories</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Template Strutturali Predefiniti</h2>
              <p class="text-xs text-slate-300">Preimposta rapidamente i parametri tipici di impianto e destinazione d'uso</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Chiudi template"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Template Cards -->
        <div class="p-6 space-y-4 overflow-y-auto flex-1 text-slate-800">
          <p class="text-xs text-stone-500">
            Seleziona una tipologia tipica per precompilare la Sezione 2 (Identificazione struttura) e le configurazioni standard di produzione ACS, ricircolo e trattamento, lasciando inalterate le misure di campo.
          </p>

          <!-- Template 1: RSA / Sanitaria -->
          <button
            type="button"
            (click)="apply('sanitaria_rsa')"
            class="w-full text-left border border-stone-200 hover:border-indigo-500 hover:shadow-md rounded-xl p-4 transition-all cursor-pointer bg-white group flex items-start gap-4"
          >
            <div class="p-3 bg-red-50 text-red-600 rounded-xl group-hover:bg-red-600 group-hover:text-white transition-colors shrink-0">
              <mat-icon class="text-2xl!">local_hospital</mat-icon>
            </div>
            <div class="flex-1">
              <div class="flex items-center justify-between">
                <h3 class="font-bold text-sm text-slate-900 group-hover:text-indigo-600">Struttura Sanitaria / Socio-sanitaria con Ricovero (RSA)</h3>
                <span class="text-[10px] px-2 py-0.5 rounded bg-red-100 text-red-800 font-bold uppercase">Classe A · Tab. 11</span>
              </div>
              <p class="text-xs text-stone-600 mt-1">
                Ospedali, RSA, case di cura in regime di ricovero. Imposta Classe A (PSA interno, Team multidisciplinare, GIDI), utenza fragile e ricircolo h24.
              </p>
              <div class="flex items-center gap-2 mt-2 text-[11px] text-stone-500">
                <span>• Classe A (All. VIII)</span>
                <span>• Esercizio Annuale</span>
                <span>• Tabella 11 (§ 4.4)</span>
              </div>
            </div>
          </button>

          <!-- Template 2: Struttura Ricettiva / Hotel -->
          <button
            type="button"
            (click)="apply('recettivo_hotel')"
            class="w-full text-left border border-stone-200 hover:border-indigo-500 hover:shadow-md rounded-xl p-4 transition-all cursor-pointer bg-white group flex items-start gap-4"
          >
            <div class="p-3 bg-amber-50 text-amber-600 rounded-xl group-hover:bg-amber-600 group-hover:text-white transition-colors shrink-0">
              <mat-icon class="text-2xl!">hotel</mat-icon>
            </div>
            <div class="flex-1">
              <div class="flex items-center justify-between">
                <h3 class="font-bold text-sm text-slate-900 group-hover:text-indigo-600">Struttura Ricettiva Alberghiera / Hotel</h3>
                <span class="text-[10px] px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-bold uppercase">Classe C · Tab. 6</span>
              </div>
              <p class="text-xs text-stone-600 mt-1">
                Strutture ricettive alberghiere (Classe C Allegato VIII indipendentemente dai posti letto). Centrale termica con bollitori, anello di ricircolo e piano di autocontrollo.
              </p>
              <div class="flex items-center gap-2 mt-2 text-[11px] text-stone-500">
                <span>• Classe C (All. VIII)</span>
                <span>• GIDI + Autocontrollo</span>
                <span>• Tabella 6</span>
              </div>
            </div>
          </button>

          <!-- Template 3: Terziario / Uffici -->
          <button
            type="button"
            (click)="apply('terziario_uffici')"
            class="w-full text-left border border-stone-200 hover:border-indigo-500 hover:shadow-md rounded-xl p-4 transition-all cursor-pointer bg-white group flex items-start gap-4"
          >
            <div class="p-3 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-600 group-hover:text-white transition-colors shrink-0">
              <mat-icon class="text-2xl!">apartment</mat-icon>
            </div>
            <div class="flex-1">
              <div class="flex items-center justify-between">
                <h3 class="font-bold text-sm text-slate-900 group-hover:text-indigo-600">Edificio Direzionale / Struttura Collettiva</h3>
                <span class="text-[10px] px-2 py-0.5 rounded bg-teal-100 text-teal-900 font-bold uppercase">Classe D / Verifica</span>
              </div>
              <p class="text-xs text-stone-600 mt-1">
                Complessi collettivi o direzionali: verifica manuale del tecnico tra Classe D (altre strutture collettive), Classe C (se con mensa aziendale) o stato Non prioritario.
              </p>
              <div class="flex items-center gap-2 mt-2 text-[11px] text-stone-500">
                <span>• Impianto Aeraulico UTA</span>
                <span>• Verifica manuale All. VIII</span>
                <span>• Tabella 6</span>
              </div>
            </div>
          </button>
        </div>

        <!-- Footer -->
        <div class="bg-slate-50 border-t border-stone-200 px-6 py-3 flex items-center justify-end">
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-medium rounded-lg text-xs transition-colors cursor-pointer"
          >
            Annulla
          </button>
        </div>

      </div>
    </div>
  `
})
export class TemplateModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  apply(type: VracuTemplateType): void {
    this.vracuService.applyTemplate(type);
    this.closeModal.emit();
  }
}

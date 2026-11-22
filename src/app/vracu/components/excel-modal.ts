import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-excel-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-fade-in">
        
        <!-- Header -->
        <div class="bg-brand-950 text-white px-6 py-4 flex items-center justify-between border-b border-brand-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-emerald-500/20 text-emerald-300 rounded-xl">
              <mat-icon class="leading-none!">table_view</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Esportazione & Modello Excel / OpenDocument</h2>
              <p class="text-xs text-sky-200/80">Genera fogli di calcolo professionali formattati per Microsoft Excel (.xlsx) e LibreOffice Calc (.ods)</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Chiudi finestra esportazione foglio di calcolo"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Body -->
        <div class="p-6 overflow-y-auto flex-1 space-y-6 text-sm text-stone-700 bg-stone-50/50">

          <!-- Information Banner -->
          <div class="bg-emerald-50/90 border border-emerald-300 rounded-xl p-4 flex items-start gap-3">
            <div class="p-2 bg-emerald-100 text-emerald-700 rounded-lg shrink-0">
              <mat-icon class="leading-none!">description</mat-icon>
            </div>
            <div class="text-xs text-emerald-950 space-y-1">
              <h4 class="font-bold text-emerald-900 text-sm">
                Formato Ufficiale VRACU (D.Lgs. 18/2023 · All. 12 LG 7 maggio 2015 · ISTISAN 22/32)
              </h4>
              <p>
                Il foglio di calcolo include tutte le 11 sezioni della check list di sopralluogo con testi integrali, larghezze colonne calibrate, formule di conteggio automatico dei fattori di rischio («NO») e riepilogo del livello per ciascun impianto separatamente.
              </p>
            </div>
          </div>

          <!-- Configuration Controls -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            <!-- 1. Modalità: Modello vuoto vs Dati compilati -->
            <div class="bg-white border border-stone-200 rounded-xl p-4 space-y-3 shadow-xs">
              <label class="block text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <mat-icon class="text-sm! w-4! h-4! text-indigo-600">tune</mat-icon>
                1. Contenuto del File
              </label>
              
              <div class="space-y-2">
                <label class="flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors cursor-pointer"
                       [class.bg-indigo-50]="!asTemplate()"
                       [class.border-indigo-300]="!asTemplate()"
                       [class.border-stone-200]="asTemplate()">
                  <input
                    type="radio"
                    name="exportMode"
                    [checked]="!asTemplate()"
                    (change)="asTemplate.set(false)"
                    class="mt-0.5 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <div>
                    <span class="block text-xs font-bold text-slate-900">Dati del Sopralluogo Attuale</span>
                    <span class="block text-[11px] text-stone-500">
                      Include i dati inseriti nella sessione: "{{ vracuService.data().general.denominazione || 'Sopralluogo corrente' }}" con tutte le misure e valutazioni.
                    </span>
                  </div>
                </label>

                <label class="flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors cursor-pointer"
                       [class.bg-emerald-50]="asTemplate()"
                       [class.border-emerald-300]="asTemplate()"
                       [class.border-stone-200]="!asTemplate()">
                  <input
                    type="radio"
                    name="exportMode"
                    [checked]="asTemplate()"
                    (change)="asTemplate.set(true)"
                    class="mt-0.5 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <div>
                    <span class="block text-xs font-bold text-slate-900">Modello Vuoto / Template Pulito</span>
                    <span class="block text-[11px] text-stone-500">
                      Check list pulita con caselle [ ], righe vuote e formule di calcolo preimpostate, pronta per essere compilata in campo o stampata.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <!-- 2. Formato: Excel (.xlsx) vs OpenDocument (.ods) -->
            <div class="bg-white border border-stone-200 rounded-xl p-4 space-y-3 shadow-xs">
              <label class="block text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <mat-icon class="text-sm! w-4! h-4! text-emerald-600">sim_card_download</mat-icon>
                2. Formato del Foglio
              </label>

              <div class="space-y-2">
                <label class="flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors cursor-pointer"
                       [class.bg-emerald-50]="selectedFormat() === 'xlsx'"
                       [class.border-emerald-300]="selectedFormat() === 'xlsx'"
                       [class.border-stone-200]="selectedFormat() !== 'xlsx'">
                  <input
                    type="radio"
                    name="exportFormat"
                    [checked]="selectedFormat() === 'xlsx'"
                    (change)="selectedFormat.set('xlsx')"
                    class="mt-0.5 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <div>
                    <span class="block text-xs font-bold text-slate-900">Microsoft Excel (.xlsx)</span>
                    <span class="block text-[11px] text-stone-500">
                      Standard industriale compatibile con MS Excel (2007-365), LibreOffice Calc, Apple Numbers e Google Fogli.
                    </span>
                  </div>
                </label>

                <label class="flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors cursor-pointer"
                       [class.bg-blue-50]="selectedFormat() === 'ods'"
                       [class.border-blue-300]="selectedFormat() === 'ods'"
                       [class.border-stone-200]="selectedFormat() !== 'ods'">
                  <input
                    type="radio"
                    name="exportFormat"
                    [checked]="selectedFormat() === 'ods'"
                    (change)="selectedFormat.set('ods')"
                    class="mt-0.5 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <div>
                    <span class="block text-xs font-bold text-slate-900">OpenDocument Spreadsheet (.ods)</span>
                    <span class="block text-[11px] text-stone-500">
                      Formato standard OASIS conforme per LibreOffice Calc, OpenOffice, Linux e Pubbliche Amministrazioni.
                    </span>
                  </div>
                </label>
              </div>
            </div>

          </div>

          <!-- 3. Impaginazione Fogli -->
          <div class="bg-white border border-stone-200 rounded-xl p-4 space-y-3 shadow-xs">
            <label class="block text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
              <mat-icon class="text-sm! w-4! h-4! text-purple-600">view_column</mat-icon>
              3. Struttura dei Fogli di Lavoro nel File
            </label>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                (click)="selectedLayout.set('multi_sheet')"
                class="p-3 rounded-lg border text-left transition-colors cursor-pointer"
                [class.bg-purple-50]="selectedLayout() === 'multi_sheet'"
                [class.border-purple-300]="selectedLayout() === 'multi_sheet'"
                [class.text-purple-950]="selectedLayout() === 'multi_sheet'"
                [class.border-stone-200]="selectedLayout() !== 'multi_sheet'"
              >
                <span class="block font-bold">Multi-Foglio (6 Schede)</span>
                <span class="block text-[11px] text-stone-500 mt-1">
                  Dati & Sintesi, Fattori FR, Rilievi Sez. 7, Misure Sez. 8, Stato Corretto Sez. 9, Firme & Matrice Sez. 10-11.
                </span>
              </button>

              <button
                type="button"
                (click)="selectedLayout.set('single_sheet')"
                class="p-3 rounded-lg border text-left transition-colors cursor-pointer"
                [class.bg-purple-50]="selectedLayout() === 'single_sheet'"
                [class.border-purple-300]="selectedLayout() === 'single_sheet'"
                [class.text-purple-950]="selectedLayout() === 'single_sheet'"
                [class.border-stone-200]="selectedLayout() !== 'single_sheet'"
              >
                <span class="block font-bold">Foglio Unico Continuo</span>
                <span class="block text-[11px] text-stone-500 mt-1">
                  Tutte le sezioni sequenziali in un unico foglio a scorrimento verticale (replica fedele del documento cartaceo).
                </span>
              </button>

              <button
                type="button"
                (click)="selectedLayout.set('both')"
                class="p-3 rounded-lg border text-left transition-colors cursor-pointer"
                [class.bg-purple-50]="selectedLayout() === 'both'"
                [class.border-purple-300]="selectedLayout() === 'both'"
                [class.text-purple-950]="selectedLayout() === 'both'"
                [class.border-stone-200]="selectedLayout() !== 'both'"
              >
                <span class="block font-bold">Completo (Entrambi)</span>
                <span class="block text-[11px] text-stone-500 mt-1">
                  Include sia le 6 schede tematiche separate che la scheda panoramica continua per la massima versatilità.
                </span>
              </button>
            </div>
          </div>

          <!-- Quick Action Buttons -->
          <div class="space-y-2">
            <span class="text-xs font-bold uppercase tracking-wider text-stone-600 block">
              Download Rapido con un Clic:
            </span>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <!-- Scarica Modello Vuoto Excel -->
              <button
                type="button"
                (click)="downloadQuick(true, 'xlsx')"
                class="p-3 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-950 flex items-center justify-between transition-colors cursor-pointer shadow-xs"
              >
                <div class="flex items-center gap-2.5">
                  <mat-icon class="text-emerald-700">file_download</mat-icon>
                  <div class="text-left">
                    <span class="block font-bold text-xs text-emerald-900">Modello Vuoto Excel (.xlsx)</span>
                    <span class="block text-[10px] text-emerald-700">Template pulito con formule per compilazione in campo</span>
                  </div>
                </div>
                <span class="text-xs font-bold text-emerald-800">.XLSX</span>
              </button>

              <!-- Scarica Modello Vuoto OpenDocument -->
              <button
                type="button"
                (click)="downloadQuick(true, 'ods')"
                class="p-3 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100/80 text-blue-950 flex items-center justify-between transition-colors cursor-pointer shadow-xs"
              >
                <div class="flex items-center gap-2.5">
                  <mat-icon class="text-blue-700">file_download</mat-icon>
                  <div class="text-left">
                    <span class="block font-bold text-xs text-blue-900">Modello OpenDocument (.ods)</span>
                    <span class="block text-[10px] text-blue-700">Template pulito per LibreOffice Calc e OpenOffice</span>
                  </div>
                </div>
                <span class="text-xs font-bold text-blue-800">.ODS</span>
              </button>

              <!-- Esporta Dati Compilati Excel -->
              <button
                type="button"
                (click)="downloadQuick(false, 'xlsx')"
                class="p-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 flex items-center justify-between transition-colors cursor-pointer shadow-xs"
              >
                <div class="flex items-center gap-2.5">
                  <mat-icon class="text-slate-700">download</mat-icon>
                  <div class="text-left">
                    <span class="block font-bold text-xs text-slate-900">Esporta Sopralluogo Attuale (.xlsx)</span>
                    <span class="block text-[10px] text-stone-500">Valori, misure e punteggi correnti in formato Excel</span>
                  </div>
                </div>
                <span class="text-xs font-bold text-slate-700">.XLSX</span>
              </button>

              <!-- Esporta Dati Compilati OpenDocument -->
              <button
                type="button"
                (click)="downloadQuick(false, 'ods')"
                class="p-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 flex items-center justify-between transition-colors cursor-pointer shadow-xs"
              >
                <div class="flex items-center gap-2.5">
                  <mat-icon class="text-slate-700">download</mat-icon>
                  <div class="text-left">
                    <span class="block font-bold text-xs text-slate-900">Esporta Sopralluogo Attuale (.ods)</span>
                    <span class="block text-[10px] text-stone-500">Valori, misure e punteggi in formato OpenDocument</span>
                  </div>
                </div>
                <span class="text-xs font-bold text-slate-700">.ODS</span>
              </button>
            </div>
          </div>

        </div>

        <!-- Footer with Primary Action -->
        <div class="bg-stone-100 px-6 py-3.5 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="text-stone-500 text-[11px]">
            Conforme a: D.Lgs. 18/2023 · All. 12 LG 7 maggio 2015 · Rapporti ISTISAN 22/32
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="closeModal.emit()"
              class="px-3.5 py-2 text-stone-600 hover:text-stone-900 font-semibold rounded-lg hover:bg-stone-200 transition-colors cursor-pointer"
            >
              Annulla
            </button>

            <button
              type="button"
              (click)="downloadCustom()"
              class="px-5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">download</mat-icon>
              <span>Genera e Scarica File</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  `
})
export class ExcelExportModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  readonly asTemplate = signal<boolean>(true);
  readonly selectedFormat = signal<'xlsx' | 'ods'>('xlsx');
  readonly selectedLayout = signal<'multi_sheet' | 'single_sheet' | 'both'>('multi_sheet');

  downloadQuick(asTemplate: boolean, format: 'xlsx' | 'ods'): void {
    this.vracuService.exportExcel({
      asTemplate,
      format,
      layout: this.selectedLayout()
    });
    this.closeModal.emit();
  }

  downloadCustom(): void {
    this.vracuService.exportExcel({
      asTemplate: this.asTemplate(),
      format: this.selectedFormat(),
      layout: this.selectedLayout()
    });
    this.closeModal.emit();
  }
}

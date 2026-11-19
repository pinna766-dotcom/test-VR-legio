import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import {
  RecommendedSamplingPoint,
  SamplingCalculatorConfig,
  SamplingQuickSummaryItem,
  SamplingRegime
} from '../vracu.types';

type PointCategoryFilter = 'ALL' | 'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'CRITICITA';
type SummaryRegimeFilter = 'ALL' | SamplingRegime;

@Component({
  selector: 'app-sampling-calculator-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-6">
      <!-- Barra Modalità & Azioni Rapide -->
      <div class="flex flex-wrap items-center justify-between gap-3 p-4 bg-stone-50 border border-stone-200 rounded-xl">
        <div class="flex items-start gap-3">
          <div class="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <mat-icon class="text-lg!">calculate</mat-icon>
          </div>
          <div>
            <div class="text-xs font-bold uppercase tracking-wider text-slate-900">
              Dimensionamento Piano di Campionamento (LG 7 maggio 2015 · ISTISAN 22/32 · D.Lgs. 18/2023)
            </div>
            <p class="text-[11px] text-stone-600 mt-0.5 max-w-2xl">
              Calcola automaticamente il numero minimo obbligatorio e quello consigliato di punti di prelievo sulla base dei circuiti ACS/AFS, della consistenza impianti (Sez. 3 e 5), dei rilievi di campo (Sez. 8) e dei parametri dimensionali della struttura.
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
            <button
              type="button"
              (click)="setMode(false)"
              [class]="effectiveConfig().usaParametriAutomatici
                ? 'px-3 py-1.5 text-xs font-bold rounded-md bg-slate-900 text-white cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 text-xs font-semibold rounded-md text-stone-600 hover:text-stone-900 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">sync</mat-icon>
              <span>Automatico dai rilievi</span>
            </button>
            <button
              type="button"
              (click)="setMode(true)"
              [class]="!effectiveConfig().usaParametriAutomatici
                ? 'px-3 py-1.5 text-xs font-bold rounded-md bg-slate-900 text-white cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 text-xs font-semibold rounded-md text-stone-600 hover:text-stone-900 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">tune</mat-icon>
              <span>Modifica manuale</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Strip KPI Riassuntivi -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <!-- KPI 1: Totale Consigliato & Minimo -->
        <div class="p-4 rounded-xl border border-slate-900 bg-slate-900 text-white flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
            <span>Punti Consigliati Legionella</span>
            <mat-icon class="text-base! text-emerald-400">science</mat-icon>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-3xl font-black font-mono tabular-nums tracking-tight">{{ plan().totaleConsigliato }}</span>
            <span class="text-xs text-slate-300 font-medium">punti</span>
          </div>
          <div class="text-[11px] text-slate-300 border-t border-slate-700/80 pt-2 flex items-center justify-between">
            <span>Minimo normativo obbligatorio:</span>
            <strong class="font-mono tabular-nums text-white">{{ plan().totaleMinimoNormativo }}</strong>
          </div>
        </div>

        <!-- KPI 2: Ripartizione Circuiti -->
        <div class="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
            <span>Ripartizione per Rete</span>
            <mat-icon class="text-base! text-blue-700">account_tree</mat-icon>
          </div>
          <div class="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-stone-600">ACS:</span>
              <strong class="font-mono tabular-nums text-red-700">{{ plan().totaleAcs }}</strong>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-stone-600">AFS:</span>
              <strong class="font-mono tabular-nums text-blue-700">{{ plan().totaleAfs }}</strong>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-stone-600">Speciali:</span>
              <strong class="font-mono tabular-nums text-slate-800">{{ plan().totaleImpiantiSpeciali }}</strong>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-stone-600">Criticità:</span>
              <strong class="font-mono tabular-nums text-amber-700">{{ plan().totaleCriticitaRilievi }}</strong>
            </div>
          </div>
          <div class="text-[11px] text-stone-500 border-t border-stone-100 pt-2 flex items-center justify-between">
            <span>Piombo (Pb) D.Lgs. 18/2023:</span>
            <strong class="font-mono tabular-nums text-amber-800">{{ plan().puntiPiomboConsigliati }} p.ti</strong>
          </div>
        </div>

        <!-- KPI 3: Frequenza Monitoraggio -->
        <div class="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
            <span>Frequenza Consigliata</span>
            <mat-icon class="text-base! text-slate-700">event_repeat</mat-icon>
          </div>
          <div class="text-sm font-bold text-slate-900 leading-snug">
            {{ plan().frequenzaMonitoraggio }}
          </div>
          <div class="text-[11px] text-stone-500 border-t border-stone-100 pt-2 flex items-center justify-between gap-2">
            <span>Riferimento D.Lgs. 18/2023:</span>
            <strong class="font-mono text-slate-800 whitespace-nowrap">{{ plan().tabellaApplicata === 'TABELLA_11' ? 'Tabella 11' : 'Tabella 6' }}</strong>
          </div>
        </div>

        <!-- KPI 4: Copertura Sezione 8.8 -->
        <div class="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
            <span>Copertura in Sez. 8.8</span>
            <mat-icon class="text-base! text-emerald-700">checklist</mat-icon>
          </div>
          <div class="flex items-baseline justify-between gap-2">
            <div class="flex items-baseline gap-1.5">
              <span
                class="text-2xl font-black font-mono tabular-nums"
                [class.text-emerald-700]="plan().puntiInseritiSez88 >= plan().totaleConsigliato"
                [class.text-amber-700]="plan().puntiInseritiSez88 >= plan().totaleMinimoNormativo && plan().puntiInseritiSez88 < plan().totaleConsigliato"
                [class.text-red-700]="plan().puntiInseritiSez88 < plan().totaleMinimoNormativo"
              >
                {{ plan().puntiInseritiSez88 }}
              </span>
              <span class="text-xs text-stone-500 font-mono">/ {{ plan().totaleConsigliato }}</span>
            </div>
            <span class="text-xs font-bold font-mono tabular-nums text-slate-800">{{ plan().coperturaPercentuale }}%</span>
          </div>
          <div class="w-full h-1.5 bg-stone-100 rounded-sm overflow-hidden">
            <div
              class="h-full transition-all duration-300"
              [class.bg-emerald-600]="plan().puntiInseritiSez88 >= plan().totaleConsigliato"
              [class.bg-amber-500]="plan().puntiInseritiSez88 >= plan().totaleMinimoNormativo && plan().puntiInseritiSez88 < plan().totaleConsigliato"
              [class.bg-red-600]="plan().puntiInseritiSez88 < plan().totaleMinimoNormativo"
              [style.width.%]="plan().coperturaPercentuale"
            ></div>
          </div>
        </div>
      </div>

      <!-- Riepilogo Immediato: Punti da Campionare & Cosa Prelevare (Calda / Fredda / Entrambe) -->
      @let quickSum = plan().riepilogoRapido;
      <div class="min-w-0 border border-stone-200 rounded-xl overflow-hidden bg-white">
        <div class="px-4 py-3.5 bg-stone-50 border-b border-stone-200 flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1 max-w-3xl">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 m-0 flex items-center gap-1.5">
                <mat-icon class="text-base! text-slate-800">fact_check</mat-icon>
                <span>Riepilogo Rapido: Quali Punti Campionare e Cosa Prelevare</span>
              </h3>
              <span [class]="globalRegimeBadgeClass(quickSum.regimeGlobale)">
                {{ quickSum.titoloRegimeGlobale }}
              </span>
            </div>
            <p class="text-[11px] text-stone-600 m-0 leading-relaxed">
              {{ quickSum.descrizioneRegimeGlobale }}
            </p>
          </div>
        </div>

        <!-- 4 Indicatori Immediati per Circuito -->
        <div class="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-b border-stone-200 bg-white">
          <div class="p-3 rounded-lg border border-red-200 bg-red-50/50 space-y-1">
            <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-red-900">
              <span>Solo Acqua Calda (ACS)</span>
              <mat-icon class="text-sm! text-red-700">whatshot</mat-icon>
            </div>
            <div class="flex items-baseline gap-1.5">
              <span class="text-2xl font-black font-mono tabular-nums text-red-900">{{ quickSum.puntiSoloAcs }}</span>
              <span class="text-[11px] text-red-800 font-medium">prelievi in {{ quickSum.zoneSoloAcs }} {{ quickSum.zoneSoloAcs === 1 ? 'zona' : 'zone' }}</span>
            </div>
            <p class="text-[10px] text-red-800/90 m-0">Centrale ACS, bollitori, colonne, reparti critici.</p>
          </div>

          <div class="p-3 rounded-lg border border-sky-200 bg-sky-50/50 space-y-1">
            <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-sky-900">
              <span>Solo Acqua Fredda (AFS)</span>
              <mat-icon class="text-sm! text-sky-700">ac_unit</mat-icon>
            </div>
            <div class="flex items-baseline gap-1.5 flex-wrap">
              <span class="text-2xl font-black font-mono tabular-nums text-sky-900">{{ quickSum.puntiSoloAfs }}</span>
              <span class="text-[11px] text-sky-800 font-medium">
                prelievi in {{ quickSum.zoneSoloAfs }} {{ quickSum.zoneSoloAfs === 1 ? 'zona' : 'zone' }}
              </span>
              @if (quickSum.puntiSoloAfsPb > 0) {
                <span class="text-[10px] font-mono font-bold text-amber-800 whitespace-nowrap">+ {{ quickSum.puntiSoloAfsPb }} Pb</span>
              }
            </div>
            <p class="text-[10px] text-sky-800/90 m-0">Serbatoi di accumulo AFS ed eventuale Piombo Pb.</p>
          </div>

          <div class="p-3 rounded-lg border border-purple-200 bg-purple-50/50 space-y-1">
            <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-purple-900">
              <span>Calda + Fredda (ACS + AFS)</span>
              <mat-icon class="text-sm! text-purple-700">compare_arrows</mat-icon>
            </div>
            <div class="flex items-baseline gap-1.5 flex-wrap">
              <span class="text-2xl font-black font-mono tabular-nums text-purple-900">
                {{ quickSum.puntiEntrambiAcs + quickSum.puntiEntrambiAfs }}
              </span>
              <span class="text-[11px] text-purple-800 font-medium">
                ({{ quickSum.puntiEntrambiAcs }} ACS + {{ quickSum.puntiEntrambiAfs }} AFS)
              </span>
            </div>
            <p class="text-[10px] text-purple-800/90 m-0">
              {{ quickSum.zoneEntrambiAcsAfs }} {{ quickSum.zoneEntrambiAcsAfs === 1 ? 'zona con doppio circuito' : 'zone con doppio circuito' }} (terminali distali, &gt;150 p.l.).
            </p>
          </div>

          <div class="p-3 rounded-lg border border-stone-200 bg-stone-50 space-y-1">
            <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-800">
              <span>Impianti Speciali</span>
              <mat-icon class="text-sm! text-slate-700">precision_manufacturing</mat-icon>
            </div>
            <div class="flex items-baseline gap-1.5">
              <span class="text-2xl font-black font-mono tabular-nums text-slate-900">{{ quickSum.puntiSpeciali }}</span>
              <span class="text-[11px] text-stone-600 font-medium">prelievi dedicati</span>
            </div>
            <p class="text-[10px] text-stone-600 m-0">Torri evaporative, UTA acqua, idromassaggio, riuniti.</p>
          </div>
        </div>

        <!-- Filtri Rapidi Regime Prelievo -->
        <div class="px-4 py-2.5 bg-white border-b border-stone-200 flex flex-wrap items-center gap-1.5 text-xs">
          <button type="button" (click)="setSummaryRegimeFilter('ALL')" [class]="summaryFilterBtnClass('ALL')">
            Tutte le zone ({{ quickSum.vociRiepilogo.length }})
          </button>
          <button type="button" (click)="setSummaryRegimeFilter('SOLO_ACS')" [class]="summaryFilterBtnClass('SOLO_ACS')">
            Solo Acqua Calda ({{ countSummaryByRegime('SOLO_ACS') }})
          </button>
          <button type="button" (click)="setSummaryRegimeFilter('SOLO_AFS')" [class]="summaryFilterBtnClass('SOLO_AFS')">
            Solo Acqua Fredda ({{ countSummaryByRegime('SOLO_AFS') }})
          </button>
          <button type="button" (click)="setSummaryRegimeFilter('ACS_E_AFS')" [class]="summaryFilterBtnClass('ACS_E_AFS')">
            Sia Calda che Fredda ({{ countSummaryByRegime('ACS_E_AFS') }})
          </button>
          @if (countSummaryByRegime('SPECIALE') > 0) {
            <button type="button" (click)="setSummaryRegimeFilter('SPECIALE')" [class]="summaryFilterBtnClass('SPECIALE')">
              Circuiti Speciali ({{ countSummaryByRegime('SPECIALE') }})
            </button>
          }
        </div>

        <!-- Matrice Operativa per Punto / Zona -->
        <div class="overflow-x-auto">
          <table class="w-full text-left divide-y divide-stone-200 text-xs min-w-[780px]">
            <thead class="bg-stone-100 text-stone-700 font-bold uppercase text-[10px]">
              <tr>
                <th class="px-4 py-2.5 w-72">Zona / Punti da Campionare</th>
                <th class="px-3.5 py-2.5 w-52">Cosa Prelevare</th>
                <th class="px-3.5 py-2.5 w-36 text-center">N° Campioni</th>
                <th class="px-4 py-2.5">Indicazione Operativa in Campo</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200 bg-white">
              @if (filteredSummaryItems().length === 0) {
                <tr>
                  <td colspan="4" class="px-4 py-6 text-center text-stone-500 text-xs">
                    Nessuna zona di campionamento corrispondente al filtro selezionato.
                  </td>
                </tr>
              } @else {
                @for (item of filteredSummaryItems(); track item.id) {
                  <tr class="hover:bg-stone-50/70 align-top">
                    <td class="px-4 py-3">
                      <div class="font-bold text-slate-900">{{ item.zonaOPunto }}</div>
                      <ul class="mt-1.5 space-y-0.5 text-[11px] text-stone-600 list-disc pl-4 m-0">
                        @for (ptLabel of item.puntiElenco; track ptLabel) {
                          <li>{{ ptLabel }}</li>
                        }
                      </ul>
                    </td>
                    <td class="px-3.5 py-3">
                      <span [class]="regimeBadgeClass(item.regime)">
                        <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">{{ regimeIcon(item.regime) }}</mat-icon>
                        <span>{{ item.regimeLabel }}</span>
                      </span>
                    </td>
                    <td class="px-3.5 py-3 text-center">
                      <div class="font-mono tabular-nums font-bold text-slate-900 text-sm">
                        {{ item.totalePunti }} <span class="text-[10px] font-normal text-stone-500">p.ti</span>
                      </div>
                      <div class="text-[10px] font-mono tabular-nums text-stone-600 mt-0.5 space-x-1.5">
                        @if (item.puntiAcs > 0) {
                          <span class="text-red-700 font-semibold">ACS:{{ item.puntiAcs }}</span>
                        }
                        @if (item.puntiAfs > 0) {
                          <span class="text-sky-700 font-semibold">AFS:{{ item.puntiAfs }}</span>
                        }
                        @if (item.puntiSpeciali > 0) {
                          <span class="text-slate-700 font-semibold">SPEC:{{ item.puntiSpeciali }}</span>
                        }
                        @if (item.puntiPb > 0) {
                          <span class="text-amber-800 font-semibold">Pb:{{ item.puntiPb }}</span>
                        }
                      </div>
                    </td>
                    <td class="px-4 py-3 text-stone-700 text-[11px] leading-relaxed">
                      {{ item.indicazioneOperativa }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Parametri di Input: Dimensionali + Consistenza Impianti -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- Colonna Sinistra: Dimensionamento Edificio e Opzioni -->
        <div class="lg:col-span-5 min-w-0 p-4 bg-white border border-stone-200 rounded-xl space-y-4">
          <div class="flex items-center justify-between border-b border-stone-200 pb-2.5">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5 m-0">
              <mat-icon class="text-sm! text-slate-700">apartment</mat-icon>
              <span>Dimensionamento Edificio e Criteri</span>
            </h3>
            <span class="text-[11px] font-medium text-stone-500 whitespace-nowrap">Sempre modificabile</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-start">
            <div>
              <label class="block font-semibold text-stone-700 mb-1 sm:min-h-[2rem] flex items-end">Posti letto (San./RSA)</label>
              <input
                type="number"
                min="0"
                step="1"
                [value]="effectiveConfig().postiLetto"
                (input)="updateNumericField('postiLetto', $event)"
                placeholder="es. 180"
                class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
              <span class="text-[10px] text-stone-500 block mt-0.5">&gt; 150 p.l.: +1 ogni 100 p.l.</span>
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1 sm:min-h-[2rem] flex items-end">Camere / Unità</label>
              <input
                type="number"
                min="0"
                step="1"
                [value]="effectiveConfig().numeroUnitaCamere"
                (input)="updateNumericField('numeroUnitaCamere', $event)"
                placeholder="es. 90"
                class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
              <span class="text-[10px] text-stone-500 block mt-0.5">&gt; 60 unità: est. ali/blocchi</span>
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1 sm:min-h-[2rem] flex items-end">Numero Piani</label>
              <input
                type="number"
                min="0"
                step="1"
                [value]="effectiveConfig().numeroPiani"
                (input)="updateNumericField('numeroPiani', $event)"
                placeholder="es. 4"
                class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
              <span class="text-[10px] text-stone-500 block mt-0.5">Riferimento ubicativo</span>
            </div>
          </div>

          <div class="space-y-2.5 pt-2 border-t border-stone-100 text-xs">
            <label class="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                [checked]="effectiveConfig().copriTutteColonne"
                (change)="updateBooleanField('copriTutteColonne', $event)"
                class="mt-0.5 w-4 h-4 rounded border-stone-300 text-slate-900 focus:ring-slate-900"
              />
              <span class="text-stone-700 leading-snug">
                <strong class="text-stone-900 block">Copri tutte le colonne montanti ACS (ISTISAN 22/32)</strong>
                <span class="text-[11px] text-stone-500">Se le colonne di ricircolo superano i 3 terminali base per impianto, aggiunge un punto sentinella sulle colonne scoperte.</span>
              </span>
            </label>

            <label class="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                [checked]="effectiveConfig().includiPuntiCriticiRilievi"
                (change)="updateBooleanField('includiPuntiCriticiRilievi', $event)"
                class="mt-0.5 w-4 h-4 rounded border-stone-300 text-slate-900 focus:ring-slate-900"
              />
              <span class="text-stone-700 leading-snug">
                <strong class="text-stone-900 block">Includi criticità da rilievi termici (8.1) e rami morti (8.5)</strong>
                <span class="text-[11px] text-stone-500">Aggiunge campionamenti mirati sui terminali fuori soglia termica e sui tratti a scarso utilizzo.</span>
              </span>
            </label>

            <label class="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                [checked]="plan().effectiveInputs.includiPiomboDls18"
                (change)="updateBooleanField('includiPiomboDls18', $event)"
                class="mt-0.5 w-4 h-4 rounded border-stone-300 text-slate-900 focus:ring-slate-900"
              />
              <span class="text-stone-700 leading-snug">
                <strong class="text-stone-900 block">Prevedi monitoraggio Piombo (Pb) a primo getto (D.Lgs. 18/2023)</strong>
                <span class="text-[11px] text-stone-500">Attivato automaticamente se presenti/sospette tubazioni in piombo o edificio ante 1970 (Tab. 8.8.B separata).</span>
              </span>
            </label>
          </div>
        </div>

        <!-- Colonna Destra: Consistenza Impianti -->
        <div class="lg:col-span-7 min-w-0 p-4 bg-white border border-stone-200 rounded-xl space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5 m-0">
              <mat-icon class="text-sm! text-slate-700">precision_manufacturing</mat-icon>
              <span>Consistenza Impianti e Circuiti Rilevati</span>
            </h3>
            @if (effectiveConfig().usaParametriAutomatici) {
              <button
                type="button"
                (click)="setMode(true)"
                class="text-[11px] font-semibold text-blue-700 hover:text-blue-900 underline cursor-pointer"
              >
                Auto da Sez. 2/3/5/8 · Sblocca per modifica manuale
              </button>
            } @else {
              <button
                type="button"
                (click)="setMode(false)"
                class="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
              >
                Modalità manuale attiva · Ripristina calcolo da rilievi
              </button>
            }
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs items-end">
            <div>
              <label class="block font-semibold text-stone-700 mb-1">Impianti / Comparti ACS</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroImpiantiAcs"
                (input)="updateNumericField('numeroImpiantiAcs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">Bollitori / Accumuli ACS</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroBollitoriAcs"
                (input)="updateNumericField('numeroBollitoriAcs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">Colonne Ricircolo ACS</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici || !plan().effectiveInputs.reteRicircoloPresente"
                [value]="plan().effectiveInputs.numeroColonneRicircolo"
                (input)="updateNumericField('numeroColonneRicircolo', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">Impianti / Reti AFS</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroImpiantiAfs"
                (input)="updateNumericField('numeroImpiantiAfs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">Serbatoi di raccolta AFS</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroSerbatoiAfs"
                (input)="updateNumericField('numeroSerbatoiAfs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">Torri Evaporative</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroTorriEvaporative"
                (input)="updateNumericField('numeroTorriEvaporative', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">UTA Umid. Acqua</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroUtaAcqua"
                (input)="updateNumericField('numeroUtaAcqua', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">Vasche Idromassaggio</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroVascheIdromassaggio"
                (input)="updateNumericField('numeroVascheIdromassaggio', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label class="block font-semibold text-stone-700 mb-1">Riuniti / Piscine / Fontane</label>
              <input
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroRiunitiPiscineFontane"
                (input)="updateNumericField('numeroRiunitiPiscineFontane', $event)"
                [class]="inputClass()"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-100 text-xs">
            <label class="flex items-center gap-2 select-none" [class.cursor-pointer]="!effectiveConfig().usaParametriAutomatici" [class.opacity-75]="effectiveConfig().usaParametriAutomatici">
              <input
                type="checkbox"
                [disabled]="effectiveConfig().usaParametriAutomatici"
                [checked]="plan().effectiveInputs.reteRicircoloPresente"
                (change)="updateBooleanField('reteRicircoloPresente', $event)"
                class="w-4 h-4 rounded border-stone-300 text-slate-900"
              />
              <span class="font-medium text-stone-800">Rete di ricircolo ACS presente</span>
            </label>

            <label class="flex items-center gap-2 select-none" [class.cursor-pointer]="!effectiveConfig().usaParametriAutomatici" [class.opacity-75]="effectiveConfig().usaParametriAutomatici">
              <input
                type="checkbox"
                [disabled]="effectiveConfig().usaParametriAutomatici"
                [checked]="plan().effectiveInputs.repartiCriticiPresenti"
                (change)="updateBooleanField('repartiCriticiPresenti', $event)"
                class="w-4 h-4 rounded border-stone-300 text-slate-900"
              />
              <span class="font-medium text-stone-800">Reparti critici / Utenza fragile</span>
            </label>
          </div>
        </div>
      </div>

      <!-- Criterio Frequenza + Avvertenze Normative -->
      <div class="space-y-2.5">
        <div class="p-3.5 bg-sky-50/80 border border-sky-200 rounded-xl text-xs text-sky-950 flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-2.5 max-w-3xl">
            <mat-icon class="text-sky-700 text-base! shrink-0 mt-0.5">info</mat-icon>
            <div class="space-y-1">
              <div>
                <strong>Criterio frequenza ({{ plan().frequenzaMonitoraggio }}):</strong> {{ plan().motivazioneFrequenza }}
              </div>
              <div class="text-[11px] text-sky-900">
                <strong>Piombo (Pb) D.Lgs. 18/2023:</strong> {{ plan().motivazionePiombo }}
              </div>
            </div>
          </div>
        </div>

        @for (adv of plan().avvertenzeNormative; track adv) {
          <div class="p-3 bg-amber-50/80 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
            <mat-icon class="text-amber-700 text-base! shrink-0 mt-0.5">warning_amber</mat-icon>
            <span>{{ adv }}</span>
          </div>
        }
      </div>

      <!-- Tabella Scomposizione Formule Normative -->
      <div class="min-w-0 border border-stone-200 rounded-xl overflow-hidden bg-white">
        <div class="px-4 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 m-0 flex items-center gap-1.5">
            <mat-icon class="text-sm! text-slate-700">functions</mat-icon>
            <span>Scomposizione Analitica del Calcolo ({{ plan().vociCalcolo.length }} regole applicate)</span>
          </h3>
          <span class="text-[11px] text-stone-500 font-medium">
            Totale Legionella: <strong class="font-mono text-slate-900">{{ plan().totaleConsigliato }}</strong> punti
            @if (plan().puntiPiomboConsigliati > 0) {
              <span> · Piombo separato: <strong class="font-mono text-amber-800">{{ plan().puntiPiomboConsigliati }}</strong> punti</span>
            }
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left divide-y divide-stone-200 text-xs min-w-[720px]">
            <thead class="bg-stone-100 text-stone-700 font-bold uppercase text-[11px]">
              <tr>
                <th class="px-3.5 py-2.5 w-28">Circuito</th>
                <th class="px-3.5 py-2.5">Regola / Criterio Applicato</th>
                <th class="px-3.5 py-2.5">Formula di Calcolo</th>
                <th class="px-3.5 py-2.5 w-52">Riferimento Normativo</th>
                <th class="px-3.5 py-2.5 w-28 text-center">Natura</th>
                <th class="px-3.5 py-2.5 w-20 text-right">Punti</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200 bg-white">
              @for (line of plan().vociCalcolo; track line.id) {
                <tr class="hover:bg-stone-50/70">
                  <td class="px-3.5 py-2.5 font-mono text-[11px] font-bold text-slate-800">
                    {{ categoryCodeLabel(line.categoria) }}
                  </td>
                  <td class="px-3.5 py-2.5 font-semibold text-stone-900">{{ line.titolo }}</td>
                  <td class="px-3.5 py-2.5 text-stone-600 font-mono text-[11px]">{{ line.formula }}</td>
                  <td class="px-3.5 py-2.5 text-stone-600 text-[11px]">{{ line.riferimentoNormativo }}</td>
                  <td class="px-3.5 py-2.5 text-center">
                    <span
                      [class]="line.obbligatorio
                        ? 'px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-900 text-white'
                        : 'px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-stone-100 text-stone-700 border border-stone-300'"
                    >
                      {{ line.obbligatorio ? 'Obbligatorio' : 'Consigliato' }}
                    </span>
                  </td>
                  <td class="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                    +{{ line.punti }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Elenco Punti Consigliati + Azione Sincronizza con Sezione 8.8 -->
      <div class="min-w-0 border border-stone-200 rounded-xl overflow-hidden bg-white">
        <div class="px-4 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 m-0 flex items-center gap-1.5">
              <mat-icon class="text-sm! text-emerald-700">playlist_add_check</mat-icon>
              <span>Punti di Prelievo Suggeriti per la Tabella 8.8 ({{ filteredPoints().length }} di {{ plan().puntiConsigliati.length }})</span>
            </h3>
            <p class="text-[11px] text-stone-500 mt-0.5 m-0">
              Puoi sincronizzare automaticamente questi punti nella Sezione 8.8 senza sovrascrivere i campionamenti o i referti già inseriti.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="applyPointsToSection88()"
              class="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">sync_alt</mat-icon>
              <span>Genera / Sincronizza Punti in Sez. 8.8</span>
            </button>

            <button
              type="button"
              (click)="onJumpToSec88()"
              class="px-3 py-2 rounded-lg bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">arrow_upward</mat-icon>
              <span>Vai a Sez. 8.8</span>
            </button>
          </div>
        </div>

        <!-- Filtri per Circuito -->
        <div class="px-4 py-2.5 bg-white border-b border-stone-200 flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            (click)="setCategoryFilter('ALL')"
            [class]="filterBtnClass('ALL')"
          >
            Tutti ({{ plan().puntiConsigliati.length }})
          </button>
          <button
            type="button"
            (click)="setCategoryFilter('ACS')"
            [class]="filterBtnClass('ACS')"
          >
            ACS ({{ countByCat('ACS') }})
          </button>
          <button
            type="button"
            (click)="setCategoryFilter('AFS')"
            [class]="filterBtnClass('AFS')"
          >
            AFS ({{ countByCat('AFS') }})
          </button>
          <button
            type="button"
            (click)="setCategoryFilter('IMPIANTI_SPECIALI')"
            [class]="filterBtnClass('IMPIANTI_SPECIALI')"
          >
            Impianti Speciali ({{ countByCat('IMPIANTI_SPECIALI') }})
          </button>
          <button
            type="button"
            (click)="setCategoryFilter('CRITICITA')"
            [class]="filterBtnClass('CRITICITA')"
          >
            Criticità Rilievi ({{ countByCat('CRITICITA') }})
          </button>
        </div>

        <div class="overflow-x-auto max-h-96 overflow-y-auto">
          <table class="w-full text-left divide-y divide-stone-200 text-xs min-w-[820px]">
            <thead class="bg-stone-50 text-stone-600 font-bold uppercase text-[10px] sticky top-0 border-b border-stone-200">
              <tr>
                <th class="px-3 py-2 w-24">Codice</th>
                <th class="px-3 py-2 w-28">Categoria</th>
                <th class="px-3 py-2">Punto di Prelievo Consigliato</th>
                <th class="px-3 py-2 w-20 text-center">Circuito</th>
                <th class="px-3 py-2 w-32">Modalità</th>
                <th class="px-3 py-2 w-28">Limite Rif.</th>
                <th class="px-3 py-2 w-28 text-center">Stato 8.8</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100 bg-white">
              @for (pt of filteredPoints(); track pt.id) {
                <tr class="hover:bg-stone-50/70">
                  <td class="px-3 py-2 font-mono font-bold text-slate-900">{{ pt.codice }}</td>
                  <td class="px-3 py-2">
                    <span
                      [class]="pt.obbligatorioNorma
                        ? 'px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-300'
                        : 'px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200'"
                    >
                      {{ pt.categoriaLabel }}
                    </span>
                  </td>
                  <td class="px-3 py-2">
                    <div class="font-semibold text-stone-900">{{ pt.etichettaPunto }}</div>
                    <div class="text-[11px] text-stone-500 mt-0.5">{{ pt.motivazione }}</div>
                  </td>
                  <td class="px-3 py-2 text-center font-mono font-bold text-stone-700">
                    {{ pt.circuito || 'Speciale' }}
                  </td>
                  <td class="px-3 py-2 text-stone-600 text-[11px]">
                    {{ pt.tipologiaPrelievo === 'primo_getto' ? 'Primo getto' : 'Dopo scorrimento' }}
                    <span class="block text-[10px] text-stone-400">
                      {{ pt.configurazione === 'senza_terminale' ? 'Senza terminale' : 'Con terminale' }}
                    </span>
                  </td>
                  <td class="px-3 py-2 font-mono text-[11px] text-stone-700">{{ pt.limiteRiferimento }}</td>
                  <td class="px-3 py-2 text-center">
                    @if (isPointAlreadyIn88(pt)) {
                      <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">Presente</span>
                    } @else {
                      <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-stone-100 text-stone-600">Da generare</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `
})
export class SamplingCalculatorSection {
  readonly vracuService = inject(VracuService);
  readonly jumpToSec88 = output<void>();

  readonly plan = this.vracuService.samplingPlan;
  readonly categoryFilter = signal<PointCategoryFilter>('ALL');
  readonly summaryRegimeFilter = signal<SummaryRegimeFilter>('ALL');

  readonly effectiveConfig = computed<SamplingCalculatorConfig>(() => {
    return this.plan().effectiveInputs;
  });

  readonly existing88Names = computed<Set<string>>(() => {
    const names = (this.vracuService.data().legionellaRows || [])
      .map((r) => (r.puntoPrelievo || '').trim().toLowerCase())
      .filter((s) => s.length > 0);
    return new Set(names);
  });

  readonly filteredPoints = computed<RecommendedSamplingPoint[]>(() => {
    const filter = this.categoryFilter();
    const all = this.plan().puntiConsigliati;
    if (filter === 'ALL') return all;
    return all.filter((p) => p.categoria === filter);
  });

  readonly filteredSummaryItems = computed<SamplingQuickSummaryItem[]>(() => {
    const filter = this.summaryRegimeFilter();
    const all = this.plan().riepilogoRapido.vociRiepilogo;
    if (filter === 'ALL') return all;
    return all.filter((item) => item.regime === filter);
  });

  setMode(manual: boolean): void {
    this.vracuService.switchSamplingCalculatorMode(manual);
  }

  updateNumericField(field: keyof SamplingCalculatorConfig, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const parsed = Math.max(0, Math.floor(Number(raw) || 0));
    this.vracuService.updateSamplingCalculator({ [field]: parsed } as Partial<SamplingCalculatorConfig>);
  }

  updateBooleanField(field: keyof SamplingCalculatorConfig, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.vracuService.updateSamplingCalculator({ [field]: checked } as Partial<SamplingCalculatorConfig>);
  }

  setCategoryFilter(filter: PointCategoryFilter): void {
    this.categoryFilter.set(filter);
  }

  setSummaryRegimeFilter(filter: SummaryRegimeFilter): void {
    this.summaryRegimeFilter.set(filter);
  }

  countByCat(cat: RecommendedSamplingPoint['categoria']): number {
    return this.plan().puntiConsigliati.filter((p) => p.categoria === cat).length;
  }

  countSummaryByRegime(regime: SamplingRegime): number {
    return this.plan().riepilogoRapido.vociRiepilogo.filter((v) => v.regime === regime).length;
  }

  isPointAlreadyIn88(pt: RecommendedSamplingPoint): boolean {
    return this.existing88Names().has(pt.etichettaPunto.trim().toLowerCase());
  }

  applyPointsToSection88(): void {
    this.vracuService.applyCalculatedSamplingPointsToSection88('append_missing');
  }

  onJumpToSec88(): void {
    this.jumpToSec88.emit();
  }

  categoryCodeLabel(cat: string): string {
    if (cat === 'IMPIANTI_SPECIALI') return 'SPECIALI';
    if (cat === 'CRITICITA') return 'CRITICITÀ';
    return cat;
  }

  globalRegimeBadgeClass(regime: 'ACS_E_AFS' | 'SOLO_ACS' | 'SOLO_AFS' | 'NESSUNO'): string {
    if (regime === 'ACS_E_AFS') {
      return 'inline-block max-w-full px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide leading-snug bg-purple-100 text-purple-900 border border-purple-300';
    }
    if (regime === 'SOLO_ACS') {
      return 'inline-block max-w-full px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide leading-snug bg-red-100 text-red-900 border border-red-300';
    }
    if (regime === 'SOLO_AFS') {
      return 'inline-block max-w-full px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide leading-snug bg-sky-100 text-sky-900 border border-sky-300';
    }
    return 'inline-block max-w-full px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide leading-snug bg-stone-200 text-stone-700 border border-stone-300';
  }

  regimeBadgeClass(regime: SamplingRegime): string {
    switch (regime) {
      case 'SOLO_ACS':
        return 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-red-50 text-red-800 border border-red-300 whitespace-nowrap';
      case 'SOLO_AFS':
        return 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-300 whitespace-nowrap';
      case 'ACS_E_AFS':
        return 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-purple-50 text-purple-900 border border-purple-300 whitespace-nowrap';
      case 'SPECIALE':
        return 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-300 whitespace-nowrap';
    }
  }

  regimeIcon(regime: SamplingRegime): string {
    switch (regime) {
      case 'SOLO_ACS':
        return 'whatshot';
      case 'SOLO_AFS':
        return 'ac_unit';
      case 'ACS_E_AFS':
        return 'compare_arrows';
      case 'SPECIALE':
        return 'precision_manufacturing';
    }
  }

  inputClass(): string {
    return this.effectiveConfig().usaParametriAutomatici
      ? 'w-full px-2.5 py-1.5 bg-stone-100 border border-stone-200 rounded-lg text-xs font-mono tabular-nums text-stone-700 cursor-not-allowed'
      : 'w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono tabular-nums text-stone-900 focus:border-slate-900 focus:outline-none';
  }

  filterBtnClass(filter: PointCategoryFilter): string {
    return this.categoryFilter() === filter
      ? 'px-2.5 py-1 rounded-md bg-slate-900 text-white font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap'
      : 'px-2.5 py-1 rounded-md bg-stone-100 text-stone-700 hover:bg-stone-200 font-medium cursor-pointer transition-colors shrink-0 whitespace-nowrap';
  }

  summaryFilterBtnClass(filter: SummaryRegimeFilter): string {
    return this.summaryRegimeFilter() === filter
      ? 'px-2.5 py-1 rounded-md bg-slate-900 text-white font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap'
      : 'px-2.5 py-1 rounded-md bg-stone-100 text-stone-700 hover:bg-stone-200 font-medium cursor-pointer transition-colors shrink-0 whitespace-nowrap';
  }
}

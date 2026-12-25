import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import {
  RecommendedSamplingPoint,
  SamplingCalculatorConfig,
  SamplingPlanCategory,
  SamplingPointRole,
  SamplingPointStatus,
  SamplingQuickSummaryItem,
  SamplingRegime
} from '../vracu.types';

type PointCategoryFilter = 'ALL' | 'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'CRITICITA';
type PlanNatureFilter = 'ALL' | SamplingPlanCategory | 'ESCLUSI';
type SummaryRegimeFilter = 'ALL' | SamplingRegime;

@Component({
  selector: 'app-sampling-calculator-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Barra Modalità & Azioni Rapide -->
      <div class="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
        <div class="flex items-start gap-3">
          <div class="w-9 h-9 rounded-xl bg-brand-900 text-white flex items-center justify-center shrink-0 shadow-sm">
            <mat-icon class="text-lg!">calculate</mat-icon>
          </div>
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-brand-950">
              Piano di Campionamento Impianti Idrici (LG 7 maggio 2015 · ISTISAN 22/32 · D.Lgs. 18/2023)
            </div>
            <p class="text-[11px] text-slate-600 mt-0.5 max-w-3xl">
              Distingue in modo trasparente: <strong>1) Minimo da fonte normativa/tecnica</strong> sulla configurazione reale,
              <strong>2) Raccomandato dalla linea guida</strong> e <strong>3) Campioni aggiuntivi del tecnico</strong>.
              Il piano programmato è tenuto distinto dai campioni effettivamente prelevati e refertati in Sezione 8.8.
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-xl border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              (click)="setMode(false)"
              [class]="effectiveConfig().usaParametriAutomatici
                ? 'px-3 py-1.5 text-xs font-bold rounded-lg bg-brand-800 text-white cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">sync</mat-icon>
              <span>Automatico dai rilievi</span>
            </button>
            <button
              type="button"
              (click)="setMode(true)"
              [class]="!effectiveConfig().usaParametriAutomatici
                ? 'px-3 py-1.5 text-xs font-bold rounded-lg bg-brand-800 text-white cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">tune</mat-icon>
              <span>Modifica manuale</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Avviso Configurazione Impiantistica Incompleta -->
      @if (plan().configurazioneIncompleta) {
        <div class="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-2">
          <div class="flex items-start gap-2.5">
            <mat-icon class="text-amber-700 text-lg! shrink-0 mt-0.5">pending_actions</mat-icon>
            <div class="space-y-1 text-xs text-amber-950">
              <div class="font-bold uppercase tracking-wide">
                Configurazione Impiantistica Incompleta — Piano Provvisorio
              </div>
              <p class="m-0 leading-relaxed">
                Alcuni dati essenziali della Sezione 2 o 3 risultano non ancora verificati. Il calcolatore non assume automaticamente la presenza di ricircoli, serbatoi o impianti non confermati:
              </p>
              <ul class="list-disc pl-5 m-0 space-y-0.5 text-[11px] text-amber-900">
                @for (item of plan().campiConfigurazioneIncompleti; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
          </div>
        </div>
      }

      <!-- Stato Impianti Assenti -->
      @if (plan().impiantiAssenti && !plan().configurazioneIncompleta) {
        <div class="p-4 bg-stone-50 border border-stone-300 rounded-xl flex items-start gap-3 text-xs text-stone-800">
          <mat-icon class="text-stone-600 text-lg! shrink-0 mt-0.5">block</mat-icon>
          <div>
            <div class="font-bold text-slate-900">Nessun impianto idrico o speciale a rischio configurato</div>
            <p class="m-0 mt-0.5 text-stone-600">
              In base alla configurazione corrente (impianti ACS, AFS e impianti speciali assenti), il piano automatico prevede <strong>0 punti</strong>. È comunque possibile aggiungere punti personalizzati motivati dal tecnico.
            </p>
          </div>
        </div>
      }

      <!-- Strip KPI a 4 Schede: 1. Minimo Obbligatorio | 2. Raccomandato LG | 3. Aggiuntivi Tecnico | 4. Piano vs Prelevati -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <!-- KPI 1: Minimo Obbligatorio da Fonte -->
        <button
          type="button"
          (click)="toggleNatureFilterFromKpi('minimo')"
          [class]="planNatureFilter() === 'minimo'
            ? 'p-4 rounded-xl border-2 border-brand-950 ring-2 ring-brand-500/30 bg-brand-900 text-white flex flex-col justify-between gap-2 text-left cursor-pointer transition-all shadow-sm'
            : 'p-4 rounded-xl border border-brand-900 bg-brand-900 text-white flex flex-col justify-between gap-2 text-left cursor-pointer hover:bg-brand-800 transition-all shadow-sm'"
        >
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-sky-200 font-semibold w-full">
            <span>1. Minimo Obbligatorio</span>
            <mat-icon class="text-base! text-sky-400">gavel</mat-icon>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-3xl font-black font-mono tabular-nums tracking-tight">{{ plan().totaleMinimoNormativo }}</span>
            <span class="text-xs text-sky-200/90 font-medium">punti da fonte</span>
          </div>
          <div class="text-[11px] text-sky-200/90 border-t border-brand-800 pt-2 space-y-0.5 w-full">
            <div class="flex items-center justify-between gap-2">
              <span>Impianto / Sentinella:</span>
              <strong class="font-mono tabular-nums text-white">{{ plan().totalePuntiMinimiImpianto }} / {{ plan().totalePuntiSentinella }}</strong>
            </div>
            @if (plan().totaleMinimoFonteTeorico !== plan().totaleMinimoNormativo) {
              <div class="text-[10px] text-amber-300">
                Teorico fonte: {{ plan().totaleMinimoFonteTeorico }} ({{ plan().totaleMinimoFonteTeorico - plan().totaleMinimoNormativo }} esclusi)
              </div>
            }
          </div>
        </button>

        <!-- KPI 2: Raccomandati Linea Guida -->
        <button
          type="button"
          (click)="toggleNatureFilterFromKpi('raccomandato')"
          [class]="planNatureFilter() === 'raccomandato'
            ? 'p-4 rounded-xl border-2 border-amber-600 ring-2 ring-amber-400/40 bg-amber-50 flex flex-col justify-between gap-2 text-left cursor-pointer transition-all'
            : 'p-4 rounded-xl border border-amber-300 bg-amber-50/70 flex flex-col justify-between gap-2 text-left cursor-pointer hover:bg-amber-50 transition-all'"
        >
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-amber-900 font-semibold w-full">
            <span>2. Raccomandati LG</span>
            <mat-icon class="text-base! text-amber-700">recommend</mat-icon>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-3xl font-black font-mono tabular-nums text-amber-950">+{{ plan().totaleRaccomandatoAggiuntivo }}</span>
            <span class="text-xs text-amber-900 font-medium">oltre il minimo</span>
          </div>
          <div class="text-[11px] text-amber-900 border-t border-amber-200 pt-2 flex items-center justify-between gap-2 w-full">
            <span>Non obbligatori</span>
            <strong class="font-mono tabular-nums whitespace-nowrap">Piombo Pb: {{ plan().puntiPiomboConsigliati }}</strong>
          </div>
        </button>

        <!-- KPI 3: Aggiuntivi del Tecnico & Esclusi -->
        <button
          type="button"
          (click)="toggleNatureFilterFromKpi('aggiuntivo')"
          [class]="planNatureFilter() === 'aggiuntivo'
            ? 'p-4 rounded-xl border-2 border-emerald-700 ring-2 ring-emerald-400/40 bg-emerald-50 flex flex-col justify-between gap-2 text-left cursor-pointer transition-all'
            : 'p-4 rounded-xl border border-emerald-300 bg-emerald-50/60 flex flex-col justify-between gap-2 text-left cursor-pointer hover:bg-emerald-50 transition-all'"
        >
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-emerald-950 font-semibold w-full">
            <span>3. Aggiuntivi Tecnico</span>
            <mat-icon class="text-base! text-emerald-700">engineering</mat-icon>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-3xl font-black font-mono tabular-nums text-emerald-950">+{{ plan().totaleAggiuntiviTecnico }}</span>
            <span class="text-xs text-emerald-900 font-medium">motivati</span>
          </div>
          <div class="text-[11px] text-emerald-900 border-t border-emerald-200 pt-2 flex items-center justify-between gap-2 w-full">
            <span>Piano attivo:</span>
            <strong class="font-mono tabular-nums">{{ plan().totalePianificatiAttivi }} p.ti @if (plan().totaleEsclusi > 0) { ({{ plan().totaleEsclusi }} escl.) }</strong>
          </div>
        </button>

        <!-- KPI 4: Piano vs Campioni Realmente Prelevati (Sez. 8.8) -->
        <div class="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
            <span>Prelevati vs Piano (8.8)</span>
            <mat-icon class="text-base! text-sky-700">biotech</mat-icon>
          </div>
          <div class="flex items-baseline justify-between gap-2">
            <div class="flex items-baseline gap-1.5">
              <span
                class="text-2xl font-black font-mono tabular-nums"
                [class.text-emerald-700]="plan().totalePianificatiAttivi > 0 && plan().campioniRealmentePrelevati >= plan().totalePianificatiAttivi"
                [class.text-amber-700]="plan().campioniRealmentePrelevati > 0 && plan().campioniRealmentePrelevati < plan().totalePianificatiAttivi"
                [class.text-slate-700]="plan().campioniRealmentePrelevati === 0"
              >
                {{ plan().campioniRealmentePrelevati }}
              </span>
              <span class="text-xs text-stone-500 font-mono">/ {{ plan().totalePianificatiAttivi }} piano</span>
            </div>
            <span class="text-xs font-bold font-mono tabular-nums text-slate-800">{{ plan().coperturaEseguitiPercentuale }}%</span>
          </div>
          <div class="text-[10px] text-stone-600 border-t border-stone-100 pt-1.5 flex items-center justify-between">
            <span>In tab. 8.8: <strong class="font-mono text-slate-900">{{ plan().puntiInseritiSez88 }}</strong></span>
            @if (plan().campioniConReferto) {
            <span>Refertati: <strong class="font-mono text-emerald-800">{{ plan().campioniConReferto }}</strong></span>
            }
          </div>
        </div>
      </div>

      <!-- Barra Proporzione Visiva: Minimo vs Raccomandato vs Aggiuntivo -->
      @if (plan().totalePianificatiAttivi > 0) {
        <div class="p-3 bg-white border border-stone-200 rounded-xl space-y-2 text-[11px]">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold uppercase tracking-wider text-stone-600">Composizione Visiva del Piano Attivo ({{ plan().totalePianificatiAttivi }} punti)</span>
            <div class="flex flex-wrap items-center gap-3">
              <span class="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                <span class="w-2.5 h-2.5 rounded-xs bg-brand-900 inline-block"></span>
                <span>Minimo obbligatorio: <strong class="font-mono">{{ plan().totaleMinimoNormativo }}</strong></span>
              </span>
              <span class="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                <span class="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block"></span>
                <span>Raccomandati LG: <strong class="font-mono">{{ plan().totaleRaccomandatoAggiuntivo }}</strong></span>
              </span>
              <span class="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                <span class="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block"></span>
                <span>Aggiuntivi tecnico: <strong class="font-mono">{{ plan().totaleAggiuntiviTecnico }}</strong></span>
              </span>
              @if (plan().totaleEsclusi > 0) {
                <span class="inline-flex items-center gap-1.5 font-semibold text-rose-800">
                  <span class="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block"></span>
                  <span>Esclusi con nota: <strong class="font-mono">{{ plan().totaleEsclusi }}</strong></span>
                </span>
              }
            </div>
          </div>
          <div class="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
            @if (plan().totaleMinimoNormativo > 0) {
              <div
                class="bg-brand-900 h-full transition-all duration-300"
                [style.width.%]="(plan().totaleMinimoNormativo / plan().totalePianificatiAttivi) * 100"
                title="Minimo obbligatorio da fonte"
              ></div>
            }
            @if (plan().totaleRaccomandatoAggiuntivo > 0) {
              <div
                class="bg-amber-500 h-full transition-all duration-300"
                [style.width.%]="(plan().totaleRaccomandatoAggiuntivo / plan().totalePianificatiAttivi) * 100"
                title="Raccomandati dalle linee guida"
              ></div>
            }
            @if (plan().totaleAggiuntiviTecnico > 0) {
              <div
                class="bg-emerald-600 h-full transition-all duration-300"
                [style.width.%]="(plan().totaleAggiuntiviTecnico / plan().totalePianificatiAttivi) * 100"
                title="Aggiuntivi individuati dal tecnico"
              ></div>
            }
          </div>
        </div>
      }

      <!-- Riepilogo Ripartizione per Circuito & Frequenza -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div class="p-3.5 rounded-xl border border-stone-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div class="font-bold uppercase tracking-wider text-[11px] text-stone-600 flex items-center gap-1.5">
            <mat-icon class="text-sm! text-blue-700">account_tree</mat-icon>
            <span>Ripartizione Piano Attivo per Rete</span>
          </div>
          <div class="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span class="text-red-700 font-bold">ACS: {{ plan().totaleAcs }} <span class="font-normal text-stone-500">(min {{ plan().minimoNormativoAcs }})</span></span>
            <span class="text-sky-700 font-bold">AFS: {{ plan().totaleAfs }} <span class="font-normal text-stone-500">(min {{ plan().minimoNormativoAfs }})</span></span>
            <span class="text-slate-800 font-bold">Speciali: {{ plan().totaleImpiantiSpeciali }}</span>
            <span class="text-amber-700 font-bold">Criticità/Tecn.: {{ plan().totaleCriticitaRilievi }}</span>
          </div>
        </div>

        <div class="p-3.5 rounded-xl border border-stone-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div class="font-bold uppercase tracking-wider text-[11px] text-stone-600 flex items-center gap-1.5">
            <mat-icon class="text-sm! text-slate-700">event_repeat</mat-icon>
            <span>Frequenza Consigliata</span>
          </div>
          <div class="flex items-center gap-2">
            <strong class="text-slate-900">{{ plan().frequenzaMonitoraggio }}</strong>
            <span class="px-2 py-0.5 rounded bg-stone-100 border border-stone-200 font-mono text-[10px] text-slate-800">
              {{ plan().tabellaApplicata === 'TABELLA_11' ? 'Tabella 11' : 'Tabella 6' }}
            </span>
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
                <span>Riepilogo Rapido: Quali Punti Campionare e Cosa Prelevare (Piano Attivo)</span>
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
              {{ quickSum.zoneEntrambiAcsAfs }} {{ quickSum.zoneEntrambiAcsAfs === 1 ? 'zona con doppio circuito' : 'zone con doppio circuito' }} (terminali sentinella, &gt;150 p.l.).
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
            <thead class="bg-brand-900 text-white font-bold uppercase text-[10px]">
              <tr>
                <th class="px-4 py-2.5 w-72">Zona / Punti da Campionare</th>
                <th class="px-3.5 py-2.5 w-52">Cosa Prelevare</th>
                <th class="px-3.5 py-2.5 w-36 text-center">N° Punti Piano</th>
                <th class="px-4 py-2.5">Indicazione Operativa in Campo</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200 bg-white">
              @if (filteredSummaryItems().length === 0) {
                <tr>
                  <td colspan="4" class="px-4 py-6 text-center text-stone-500 text-xs">
                    Nessuna zona di campionamento attiva per il filtro selezionato.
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
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5 m-0">
              <mat-icon class="text-sm! text-slate-700">apartment</mat-icon>
              <span>Dimensionamento Edificio e Criteri</span>
            </h3>
            <span class="text-[11px] font-medium text-stone-500 whitespace-nowrap">Sempre modificabile</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-start">
            <div>
              <label for="calc-posti-letto" class="block font-semibold text-stone-700 mb-1 sm:min-h-[2rem] flex items-end">Posti letto (San./RSA)</label>
              <input
                id="calc-posti-letto"
                type="number"
                min="0"
                step="1"
                [value]="effectiveConfig().postiLetto"
                (input)="updateNumericField('postiLetto', $event)"
                placeholder="es. 180"
                class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
              <span class="text-[10px] text-stone-500 block mt-0.5">Solo San./RSA &gt; 150: +1/100 p.l. (LG 2015)</span>
            </div>

            <div>
              <label for="calc-camere" class="block font-semibold text-stone-700 mb-1 sm:min-h-[2rem] flex items-end">Camere / Unità</label>
              <input
                id="calc-camere"
                type="number"
                min="0"
                step="1"
                [value]="effectiveConfig().numeroUnitaCamere"
                (input)="updateNumericField('numeroUnitaCamere', $event)"
                placeholder="es. 90"
                class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
              <span class="text-[10px] text-stone-500 block mt-0.5">Dato descrittivo (nessuna soglia fissa)</span>
            </div>

            <div>
              <label for="calc-piani" class="block font-semibold text-stone-700 mb-1 sm:min-h-[2rem] flex items-end">Numero Piani</label>
              <input
                id="calc-piani"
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
                <strong class="text-stone-900 block">Copri tutte le colonne montanti ACS (Raccomandato · ISTISAN 22/32)</strong>
                <span class="text-[11px] text-stone-500">Se le colonne di ricircolo superano i 3 terminali base per impianto, aggiunge punti sentinella raccomandati sulle colonne scoperte.</span>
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
                <strong class="text-stone-900 block">Includi criticità da rilievi termici (8.1) e rami morti (8.5) (Raccomandato)</strong>
                <span class="text-[11px] text-stone-500">Propone punti mirati raccomandati sui terminali fuori soglia termica e sui tratti stagnanti rilevati.</span>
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
                <strong class="text-stone-900 block">Monitoraggio chimico Piombo (Pb) a primo getto/RDT (D.Lgs. 18/2023)</strong>
                <span class="text-[11px] text-stone-500">Separato da Legionella (Tab. 8.8.B). Propone 2 punti indicativi da confermare nel PSA/piano autocontrollo.</span>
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
              <label for="calc-imp-acs" class="block font-semibold text-stone-700 mb-1">Impianti / Comparti ACS</label>
              <input
                id="calc-imp-acs"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroImpiantiAcs"
                (input)="updateNumericField('numeroImpiantiAcs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-boll-acs" class="block font-semibold text-stone-700 mb-1">Bollitori / Accumuli ACS</label>
              <input
                id="calc-boll-acs"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroBollitoriAcs"
                (input)="updateNumericField('numeroBollitoriAcs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-col-ric" class="block font-semibold text-stone-700 mb-1">Colonne Ricircolo ACS</label>
              <input
                id="calc-col-ric"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici || !plan().effectiveInputs.reteRicircoloPresente"
                [value]="plan().effectiveInputs.numeroColonneRicircolo"
                (input)="updateNumericField('numeroColonneRicircolo', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-imp-afs" class="block font-semibold text-stone-700 mb-1">Impianti / Reti AFS</label>
              <input
                id="calc-imp-afs"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroImpiantiAfs"
                (input)="updateNumericField('numeroImpiantiAfs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-serb-afs" class="block font-semibold text-stone-700 mb-1">Serbatoi di raccolta AFS</label>
              <input
                id="calc-serb-afs"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroSerbatoiAfs"
                (input)="updateNumericField('numeroSerbatoiAfs', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-torri" class="block font-semibold text-stone-700 mb-1">Torri Evaporative</label>
              <input
                id="calc-torri"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroTorriEvaporative"
                (input)="updateNumericField('numeroTorriEvaporative', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-uta" class="block font-semibold text-stone-700 mb-1">UTA Umid. Acqua Attive</label>
              <input
                id="calc-uta"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroUtaAcqua"
                (input)="updateNumericField('numeroUtaAcqua', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-vasche" class="block font-semibold text-stone-700 mb-1">Vasche Idromassaggio</label>
              <input
                id="calc-vasche"
                type="number"
                min="0"
                [readonly]="effectiveConfig().usaParametriAutomatici"
                [value]="plan().effectiveInputs.numeroVascheIdromassaggio"
                (input)="updateNumericField('numeroVascheIdromassaggio', $event)"
                [class]="inputClass()"
              />
            </div>

            <div>
              <label for="calc-riuniti" class="block font-semibold text-stone-700 mb-1">Riuniti / Piscine / Fontane</label>
              <input
                id="calc-riuniti"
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
              <span class="font-medium text-stone-800">Rete di ricircolo ACS confermata presente</span>
            </label>

            <label class="flex items-center gap-2 select-none" [class.cursor-pointer]="!effectiveConfig().usaParametriAutomatici" [class.opacity-75]="effectiveConfig().usaParametriAutomatici">
              <input
                type="checkbox"
                [disabled]="effectiveConfig().usaParametriAutomatici"
                [checked]="plan().effectiveInputs.repartiCriticiPresenti"
                (change)="updateBooleanField('repartiCriticiPresenti', $event)"
                class="w-4 h-4 rounded border-stone-300 text-slate-900"
              />
              <span class="font-medium text-stone-800">Reparti critici / Utenza vulnerabile (nessun +2 automatico)</span>
            </label>
          </div>
        </div>
      </div>

      <!-- Criterio Frequenza + Avvertenze Normative -->
      <div class="space-y-2.5">
        <div class="p-3.5 bg-sky-50/80 border border-sky-200 rounded-xl text-xs text-sky-950 flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-2.5 max-w-4xl">
            <mat-icon class="text-sky-700 text-base! shrink-0 mt-0.5">info</mat-icon>
            <div class="space-y-1">
              <div>
                <strong>Criterio frequenza ({{ plan().frequenzaMonitoraggio }}):</strong> {{ plan().motivazioneFrequenza }}
                @if (plan().frequenzaMesi) { <span>Minimo indicato dalla fonte: {{ plan().frequenzaMinima }}.</span> }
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

      <!-- Tabella Scomposizione Formule per Categoria -->
      <div class="min-w-0 border border-stone-200 rounded-xl overflow-hidden bg-white">
        <div class="px-4 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 m-0 flex items-center gap-1.5">
            <mat-icon class="text-sm! text-slate-700">functions</mat-icon>
            <span>Scomposizione Analitica del Piano ({{ plan().vociCalcolo.length }} criteri applicati)</span>
          </h3>
          <span class="text-[11px] text-stone-600 font-medium">
            Minimo: <strong class="font-mono text-slate-900">{{ plan().totaleMinimoNormativo }}</strong> ·
            Raccomandati: <strong class="font-mono text-amber-800">+{{ plan().totaleRaccomandatoAggiuntivo }}</strong> ·
            Aggiuntivi tecnico: <strong class="font-mono text-emerald-800">+{{ plan().totaleAggiuntiviTecnico }}</strong>
            @if (plan().puntiPiomboConsigliati > 0) {
              <span> · Piombo separato: <strong class="font-mono text-amber-800">{{ plan().puntiPiomboConsigliati }}</strong></span>
            }
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left divide-y divide-stone-200 text-xs min-w-[740px]">
            <thead class="bg-brand-900 text-white font-bold uppercase text-[11px]">
              <tr>
                <th class="px-3.5 py-2.5 w-24">Circuito</th>
                <th class="px-3.5 py-2.5">Regola / Criterio Applicato</th>
                <th class="px-3.5 py-2.5">Formula su Configurazione Reale</th>
                <th class="px-3.5 py-2.5 w-56">Fonte Normativa o Tecnica</th>
                <th class="px-3.5 py-2.5 w-32 text-center">Categoria</th>
                <th class="px-3.5 py-2.5 w-20 text-right">Punti</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200 bg-white">
              @if (plan().vociCalcolo.length === 0) {
                <tr>
                  <td colspan="6" class="px-4 py-6 text-center text-stone-500">
                    Nessun criterio di campionamento applicabile con la configurazione corrente.
                  </td>
                </tr>
              } @else {
                @for (line of plan().vociCalcolo; track line.id) {
                  <tr [class]="calculationLineRowClass(line.categoriaPiano)">
                    <td class="px-3.5 py-2.5 font-mono text-[11px] font-bold text-slate-800">
                      {{ categoryCodeLabel(line.categoria) }}
                    </td>
                    <td class="px-3.5 py-2.5 font-semibold text-stone-900">{{ line.titolo }}</td>
                    <td class="px-3.5 py-2.5 text-stone-600 font-mono text-[11px]">{{ line.formula }}</td>
                    <td class="px-3.5 py-2.5 text-stone-600 text-[11px]">{{ line.riferimentoNormativo }}</td>
                    <td class="px-3.5 py-2.5 text-center">
                      <span [class]="planCategoryBadgeClass(line.categoriaPiano)">
                        <mat-icon class="text-[12px]! w-3! h-3! leading-none!">{{ planCategoryIcon(line.categoriaPiano) }}</mat-icon>
                        <span>{{ planCategoryLabel(line.categoriaPiano) }}</span>
                      </span>
                    </td>
                    <td class="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                      +{{ line.punti }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Elenco Punti del Piano di Campionamento + Aggiunta Tecnico + Esclusione Motivata + Sync 8.8 -->
      <div class="min-w-0 border border-stone-200 rounded-xl overflow-hidden bg-white">
        <div class="px-4 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-900 m-0 flex items-center gap-1.5">
              <mat-icon class="text-sm! text-emerald-700">playlist_add_check</mat-icon>
              <span>Piano dei Punti di Campionamento ({{ filteredPoints().length }} mostrati · {{ plan().totalePianificatiAttivi }} attivi · {{ plan().totaleEsclusi }} esclusi)</span>
            </h3>
            <p class="text-[11px] text-stone-500 mt-0.5 m-0">
              Puoi aggiungere punti aggiuntivi motivati dal tecnico, escludere punti non pertinenti con motivazione e programmare i punti attivi in Sezione 8.8 senza sovrascrivere i referti già eseguiti.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="toggleAddCustomForm()"
              class="px-3 py-2 rounded-lg bg-brand-700 hover:bg-brand-600 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">{{ showAddCustomForm() ? 'close' : 'add_location_alt' }}</mat-icon>
              <span>{{ showAddCustomForm() ? 'Chiudi Modulo' : 'Aggiungi Punto Tecnico' }}</span>
            </button>

            <button
              type="button"
              (click)="applyPointsToSection88('minimo_only')"
              [disabled]="plan().totaleMinimoNormativo === 0"
              class="px-3 py-2 rounded-lg bg-white hover:bg-stone-100 text-slate-900 border border-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">gavel</mat-icon>
              <span>Programma Solo Minimo ({{ plan().totaleMinimoNormativo }})</span>
            </button>

            <button
              type="button"
              (click)="applyPointsToSection88('all_active')"
              [disabled]="plan().totalePianificatiAttivi === 0"
              class="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">sync_alt</mat-icon>
              <span>Programma Piano Attivo in Sez. 8.8 ({{ plan().totalePianificatiAttivi }})</span>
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

        <!-- Form Aggiunta Punto Aggiuntivo del Tecnico -->
        @if (showAddCustomForm()) {
          <form
            [formGroup]="customPointForm"
            (ngSubmit)="submitCustomPoint()"
            class="p-4 bg-emerald-50/50 border-b border-emerald-200 space-y-3 text-xs"
            novalidate
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                <mat-icon class="text-base! text-emerald-700">add_location_alt</mat-icon>
                <span>Aggiungi Nuovo Punto di Campionamento del Tecnico (Categoria: Aggiuntivo)</span>
              </div>
              <span class="text-[11px] font-medium text-emerald-900">Ubicazione e motivazione tecnica obbligatorie (*)</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div class="md:col-span-3">
                <label for="custom-pt-sistema" class="block font-semibold text-stone-700 mb-1">Sistema / Circuito *</label>
                <select
                  id="custom-pt-sistema"
                  formControlName="sistema"
                  class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="ACS">Impianto ACS (Acqua Calda)</option>
                  <option value="AFS">Rete AFS (Acqua Fredda)</option>
                  <option value="IMPIANTI_SPECIALI">Impianto Speciale</option>
                  <option value="ALTRO">Altro circuito</option>
                </select>
              </div>

              <div class="md:col-span-5">
                <label for="custom-pt-ubicazione" class="block font-semibold text-stone-700 mb-1">Ubicazione del punto *</label>
                <input
                  id="custom-pt-ubicazione"
                  type="text"
                  formControlName="ubicazione"
                  [attr.aria-invalid]="customFormSubmitted() && !customPointForm.controls.ubicazione.value.trim()"
                  placeholder="es. Edificio B - Piano 2 - Reparto Terapia Intensiva - Doccia box 3"
                  [class]="customFormSubmitted() && !customPointForm.controls.ubicazione.value.trim()
                    ? 'w-full px-2.5 py-1.5 bg-white border-2 border-rose-500 rounded-lg text-xs text-stone-900 focus:outline-none'
                    : 'w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:border-emerald-700 focus:outline-none'"
                />
              </div>

              <div class="md:col-span-2">
                <label for="custom-pt-modalita" class="block font-semibold text-stone-700 mb-1">Modalità prelievo</label>
                <select
                  id="custom-pt-modalita"
                  formControlName="tipologiaPrelievo"
                  class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="primo_getto">Primo getto</option>
                  <option value="dopo_scorrimento">Dopo scorrimento</option>
                </select>
              </div>

              <div class="md:col-span-2">
                <label for="custom-pt-config" class="block font-semibold text-stone-700 mb-1">Configurazione</label>
                <select
                  id="custom-pt-config"
                  formControlName="configurazione"
                  class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="con_terminale">Con terminale</option>
                  <option value="senza_terminale">Senza terminale</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div class="md:col-span-7">
                <label for="custom-pt-motivo" class="block font-semibold text-stone-700 mb-1">Motivazione tecnica del campionamento *</label>
                <textarea
                  id="custom-pt-motivo"
                  rows="2"
                  formControlName="motivazione"
                  [attr.aria-invalid]="customFormSubmitted() && customPointForm.controls.motivazione.value.trim().length < 5"
                  placeholder="es. Presenza di pazienti immunodepressi, ramo terminale lungo privo di ricircolo o anomalia termica rilevata in sopralluogo"
                  [class]="customFormSubmitted() && customPointForm.controls.motivazione.value.trim().length < 5
                    ? 'w-full px-2.5 py-1.5 bg-white border-2 border-rose-500 rounded-lg text-xs text-stone-900 focus:outline-none resize-y'
                    : 'w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:border-emerald-700 focus:outline-none resize-y'"
                ></textarea>
              </div>

              <div class="md:col-span-5 space-y-2">
                <div>
                  <label for="custom-pt-fonte" class="block font-semibold text-stone-700 mb-1">Fonte tecnica / riferimento</label>
                  <input
                    id="custom-pt-fonte"
                    type="text"
                    formControlName="fonteNormativaTecnica"
                    placeholder="Valutazione specifica del tecnico / GIDI"
                    class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label for="custom-pt-note" class="block font-semibold text-stone-700 mb-1">Note operative del tecnico (facoltative)</label>
                  <input
                    id="custom-pt-note"
                    type="text"
                    formControlName="noteTecnico"
                    placeholder="Eventuali indicazioni operative per il campionatore"
                    class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-emerald-200/70">
              <div>
                @if (customFormError()) {
                  <div role="alert" class="text-[11px] font-bold text-rose-700 flex items-center gap-1">
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">error</mat-icon>
                    <span>{{ customFormError() }}</span>
                  </div>
                }
              </div>

              <div class="flex items-center justify-end gap-2">
                <button
                  type="button"
                  (click)="toggleAddCustomForm()"
                  class="px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-700 hover:bg-stone-100 text-xs font-semibold cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  class="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none!">check</mat-icon>
                  <span>Inserisci Punto Aggiuntivo</span>
                </button>
              </div>
            </div>
          </form>
        }

        <!-- Filtri Doppi Color-Coded: Categoria Piano + Circuito -->
        <div class="px-4 py-2.5 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold uppercase text-stone-500 mr-1">Categoria:</span>
            <button type="button" (click)="setPlanNatureFilter('ALL')" [class]="natureFilterBtnClass('ALL')">
              Tutti ({{ plan().puntiConsigliati.length }})
            </button>
            <button type="button" (click)="setPlanNatureFilter('minimo')" [class]="natureFilterBtnClass('minimo')">
              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">gavel</mat-icon>
              <span>Minimo obbligatorio ({{ countByPlanCategory('minimo') }})</span>
            </button>
            <button type="button" (click)="setPlanNatureFilter('raccomandato')" [class]="natureFilterBtnClass('raccomandato')">
              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">recommend</mat-icon>
              <span>Raccomandato LG ({{ countByPlanCategory('raccomandato') }})</span>
            </button>
            <button type="button" (click)="setPlanNatureFilter('aggiuntivo')" [class]="natureFilterBtnClass('aggiuntivo')">
              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">engineering</mat-icon>
              <span>Aggiuntivo tecnico ({{ countByPlanCategory('aggiuntivo') }})</span>
            </button>
            @if (plan().totaleEsclusi > 0) {
              <button type="button" (click)="setPlanNatureFilter('ESCLUSI')" [class]="natureFilterBtnClass('ESCLUSI')">
                <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">do_not_disturb_on</mat-icon>
                <span>Esclusi ({{ plan().totaleEsclusi }})</span>
              </button>
            }
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold uppercase text-stone-500 mr-1">Sistema:</span>
            <button type="button" (click)="setCategoryFilter('ALL')" [class]="filterBtnClass('ALL')">
              Tutti
            </button>
            <button type="button" (click)="setCategoryFilter('ACS')" [class]="filterBtnClass('ACS')">
              ACS ({{ countByCat('ACS') }})
            </button>
            <button type="button" (click)="setCategoryFilter('AFS')" [class]="filterBtnClass('AFS')">
              AFS ({{ countByCat('AFS') }})
            </button>
            <button type="button" (click)="setCategoryFilter('IMPIANTI_SPECIALI')" [class]="filterBtnClass('IMPIANTI_SPECIALI')">
              Speciali ({{ countByCat('IMPIANTI_SPECIALI') }})
            </button>
            <button type="button" (click)="setCategoryFilter('CRITICITA')" [class]="filterBtnClass('CRITICITA')">
              Criticità ({{ countByCat('CRITICITA') }})
            </button>
          </div>
        </div>

        <!-- Tabella Completa 8 Colonne: ID, Sistema, Ubicazione, Motivo, Categoria/Ruolo, Fonte, Stato, Note Tecnico -->
        <div class="overflow-x-auto max-h-[36rem] overflow-y-auto">
          <table class="w-full text-left divide-y divide-stone-200 text-xs min-w-[1180px]">
            <thead class="bg-brand-900 text-white font-bold uppercase text-[10px] sticky top-0 z-10 border-b border-brand-800">
              <tr>
                <th class="px-3 py-2.5 w-24">ID</th>
                <th class="px-3 py-2.5 w-40">Sistema</th>
                <th class="px-3 py-2.5 w-60">Ubicazione</th>
                <th class="px-3 py-2.5 w-60">Motivo del Campionamento</th>
                <th class="px-3 py-2.5 w-40">Categoria / Ruolo</th>
                <th class="px-3 py-2.5 w-48">Fonte Normativa o Tecnica</th>
                <th class="px-3 py-2.5 w-32 text-center">Stato</th>
                <th class="px-3 py-2.5 w-64">Note del Tecnico &amp; Azioni</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200/80 bg-white">
              @if (filteredPoints().length === 0) {
                <tr>
                  <td colspan="8" class="px-4 py-8 text-center text-stone-500">
                    Nessun punto di campionamento corrisponde ai filtri attivi.
                  </td>
                </tr>
              } @else {
                @for (pt of filteredPoints(); track pt.id) {
                  <tr [class]="pointRowClass(pt)">
                    <td class="px-3 py-2.5">
                      <div class="font-mono font-bold text-slate-900">{{ pt.codice }}</div>
                      <div class="text-[10px] font-mono text-stone-500 break-all">{{ pt.circuito || 'Speciale' }}</div>
                    </td>

                    <td class="px-3 py-2.5">
                      <div class="font-semibold text-slate-900">{{ pt.sistema }}</div>
                      <div class="text-[10px] text-stone-500 mt-0.5">
                        {{ pt.tipologiaPrelievo === 'primo_getto' ? 'Primo getto' : 'Dopo scorrimento' }} ·
                        {{ pt.configurazione === 'senza_terminale' ? 'Senza terminale' : 'Con terminale' }}
                      </div>
                    </td>

                    <td class="px-3 py-2.5">
                      <div class="font-medium text-stone-900" [class.line-through]="pt.stato === 'escluso'" [class.text-stone-500]="pt.stato === 'escluso'">
                        {{ pt.ubicazione }}
                      </div>
                      <div class="text-[10px] font-mono text-stone-500 mt-0.5">Limite rif.: {{ pt.limiteRiferimento }}</div>
                    </td>

                    <td class="px-3 py-2.5 text-[11px] text-stone-700 leading-relaxed">
                      {{ pt.motivazione }}
                    </td>

                    <td class="px-3 py-2.5 space-y-1.5">
                      <div>
                        <span [class]="planCategoryBadgeClass(pt.categoriaPiano)">
                          <mat-icon class="text-[12px]! w-3! h-3! leading-none!">{{ planCategoryIcon(pt.categoriaPiano) }}</mat-icon>
                          <span>{{ planCategoryLabel(pt.categoriaPiano) }}</span>
                        </span>
                      </div>
                      <div>
                        <span [class]="roleBadgeClass(pt.ruoloPunto)">
                          {{ roleLabel(pt.ruoloPunto) }}
                        </span>
                      </div>
                    </td>

                    <td class="px-3 py-2.5 text-[11px] text-stone-600 leading-snug">
                      {{ pt.fonteNormativaTecnica }}
                    </td>

                    <td class="px-3 py-2.5 text-center space-y-1">
                      <span [class]="statusBadgeClass(pt.stato)">
                        {{ statusLabel(pt.stato) }}
                      </span>
                      @if (pt.stato !== 'escluso' && isPointIn88Table(pt) && pt.stato === 'programmato') {
                        <div class="text-[10px] text-sky-700 font-medium">In tab. 8.8 (attesa)</div>
                      }
                      @if (pt.stato === 'escluso' && pt.motivoEsclusione) {
                        <div class="text-[10px] text-rose-900 text-left bg-rose-50 border border-rose-300 rounded-md p-1.5 mt-1 leading-snug">
                          <div class="font-bold uppercase text-[9px] text-rose-800">Nota esclusione:</div>
                          <div>{{ pt.motivoEsclusione }}</div>
                        </div>
                      }
                    </td>

                    <td class="px-3 py-2.5 space-y-1.5">
                      <input
                        type="text"
                        [value]="pt.noteTecnico"
                        (change)="onPointNoteChange(pt.id, $event)"
                        [attr.aria-label]="'Note del tecnico per ' + pt.codice"
                        placeholder="Aggiungi nota tecnica..."
                        class="w-full px-2 py-1 text-[11px] bg-white border border-stone-300 rounded-md focus:border-slate-900 focus:outline-none"
                      />

                      @if (excludingPointId() === pt.id) {
                        <div class="p-2.5 bg-rose-50 border border-rose-300 rounded-lg space-y-1.5 shadow-xs">
                          <label [attr.for]="'excl-reason-' + pt.id" class="block text-[10px] font-bold uppercase tracking-wide text-rose-900">
                            Nota di esclusione obbligatoria *
                          </label>
                          <textarea
                            [id]="'excl-reason-' + pt.id"
                            rows="2"
                            [formControl]="exclusionReasonControl"
                            aria-required="true"
                            [attr.aria-invalid]="!!exclusionFormError()"
                            placeholder="es. Punto non pertinente: ramo sezionato e dismesso (min. 5 caratteri)"
                            [class]="exclusionFormError()
                              ? 'w-full px-2 py-1 text-[11px] bg-white border-2 border-rose-600 rounded focus:outline-none resize-y'
                              : 'w-full px-2 py-1 text-[11px] bg-white border border-rose-300 rounded focus:border-rose-700 focus:outline-none resize-y'"
                          ></textarea>
                          @if (exclusionFormError()) {
                            <div role="alert" class="text-[10px] font-bold text-rose-700 flex items-center gap-1 leading-tight">
                              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none! shrink-0">error</mat-icon>
                              <span>{{ exclusionFormError() }}</span>
                            </div>
                          }
                          <div class="flex items-center justify-end gap-1.5 pt-0.5">
                            <button
                              type="button"
                              (click)="cancelExcludePoint()"
                              class="px-2 py-1 text-[10px] font-semibold rounded bg-white border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
                            >
                              Annulla
                            </button>
                            <button
                              type="button"
                              (click)="confirmExcludePoint(pt.id)"
                              class="px-2.5 py-1 text-[10px] font-bold rounded bg-rose-700 text-white hover:bg-rose-800 cursor-pointer flex items-center gap-1"
                            >
                              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">check</mat-icon>
                              <span>Conferma esclusione</span>
                            </button>
                          </div>
                        </div>
                      } @else {
                        <div class="flex flex-wrap items-center gap-1.5">
                          @if (pt.stato === 'escluso') {
                            <button
                              type="button"
                              (click)="restorePoint(pt.id)"
                              [attr.aria-label]="'Ripristina punto ' + pt.codice"
                              class="px-2 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 cursor-pointer flex items-center gap-1"
                            >
                              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">restore</mat-icon>
                              <span>Ripristina</span>
                            </button>
                            <button
                              type="button"
                              (click)="startExcludePoint(pt.id, pt.motivoEsclusione || '')"
                              [attr.aria-label]="'Modifica nota esclusione ' + pt.codice"
                              class="px-2 py-0.5 text-[10px] font-semibold rounded bg-white text-rose-800 border border-rose-200 hover:bg-rose-50 cursor-pointer flex items-center gap-1"
                            >
                              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">edit_note</mat-icon>
                              <span>Modifica nota</span>
                            </button>
                          } @else {
                            <button
                              type="button"
                              (click)="startExcludePoint(pt.id)"
                              [attr.aria-label]="'Escludi punto ' + pt.codice"
                              class="px-2 py-0.5 text-[10px] font-semibold rounded bg-white text-rose-800 border border-rose-200 hover:bg-rose-50 cursor-pointer flex items-center gap-1"
                            >
                              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">do_not_disturb_on</mat-icon>
                              <span>Escludi</span>
                            </button>
                          }

                          @if (pt.isCustomTecnico) {
                            <button
                              type="button"
                              (click)="removeCustomPoint(pt.id)"
                              [attr.aria-label]="'Rimuovi punto aggiuntivo ' + pt.codice"
                              class="px-2 py-0.5 text-[10px] font-semibold rounded bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer flex items-center gap-1"
                            >
                              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">delete</mat-icon>
                              <span>Rimuovi</span>
                            </button>
                          }
                        </div>
                      }
                    </td>
                  </tr>
                }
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
  readonly planNatureFilter = signal<PlanNatureFilter>('ALL');
  readonly summaryRegimeFilter = signal<SummaryRegimeFilter>('ALL');

  readonly showAddCustomForm = signal(false);
  readonly customFormSubmitted = signal(false);
  readonly customFormError = signal('');
  readonly excludingPointId = signal<string | null>(null);
  readonly exclusionFormError = signal('');

  readonly exclusionReasonControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required]
  });

  readonly customPointForm = new FormGroup({
    sistema: new FormControl<'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'ALTRO'>('ACS', { nonNullable: true }),
    ubicazione: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    tipologiaPrelievo: new FormControl<'primo_getto' | 'dopo_scorrimento'>('primo_getto', { nonNullable: true }),
    configurazione: new FormControl<'con_terminale' | 'senza_terminale'>('con_terminale', { nonNullable: true }),
    motivazione: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    fonteNormativaTecnica: new FormControl('Valutazione specifica del tecnico / GIDI', { nonNullable: true }),
    noteTecnico: new FormControl('', { nonNullable: true })
  });

  readonly effectiveConfig = computed<SamplingCalculatorConfig>(() => {
    return this.plan().effectiveInputs;
  });

  readonly existing88Names = computed<Set<string>>(() => {
    const names = (this.vracuService.data().legionellaRows || [])
      .map((r) => (r.puntoPrelievo || '').trim().toLowerCase())
      .filter((s) => s.length > 0);
    return new Set(names);
  });

  readonly existing88PlanIds = computed<Set<string>>(() => {
    const ids = (this.vracuService.data().legionellaRows || [])
      .map((r) => r.planPointId || '')
      .filter((s) => s.length > 0);
    return new Set(ids);
  });

  readonly filteredPoints = computed<RecommendedSamplingPoint[]>(() => {
    const catFilter = this.categoryFilter();
    const natureFilter = this.planNatureFilter();
    return this.plan().puntiConsigliati.filter((p) => {
      if (catFilter !== 'ALL' && p.categoria !== catFilter) return false;
      if (natureFilter === 'ESCLUSI') return p.stato === 'escluso';
      if (natureFilter !== 'ALL') return p.categoriaPiano === natureFilter && p.stato !== 'escluso';
      return true;
    });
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

  setPlanNatureFilter(filter: PlanNatureFilter): void {
    this.planNatureFilter.set(filter);
  }

  toggleNatureFilterFromKpi(category: SamplingPlanCategory): void {
    this.planNatureFilter.update((current) => (current === category ? 'ALL' : category));
  }

  setSummaryRegimeFilter(filter: SummaryRegimeFilter): void {
    this.summaryRegimeFilter.set(filter);
  }

  toggleAddCustomForm(): void {
    this.customFormSubmitted.set(false);
    this.customFormError.set('');
    this.showAddCustomForm.update((v) => !v);
  }

  submitCustomPoint(): void {
    this.customFormSubmitted.set(true);
    const val = this.customPointForm.getRawValue();
    const ubic = val.ubicazione.trim();
    const mot = val.motivazione.trim();
    if (!ubic) {
      this.customFormError.set('Indica l’ubicazione del nuovo punto di campionamento.');
      return;
    }
    if (mot.length < 5) {
      this.customFormError.set('Inserisci una motivazione tecnica valida per il punto aggiuntivo (minimo 5 caratteri).');
      return;
    }
    const circuito: 'ACS' | 'AFS' | '' =
      val.sistema === 'ACS' ? 'ACS' : val.sistema === 'AFS' ? 'AFS' : '';
    this.vracuService.addCustomSamplingPoint({
      sistema: val.sistema,
      ubicazione: ubic,
      circuito,
      tipologiaPrelievo: val.tipologiaPrelievo,
      configurazione: val.configurazione,
      parametroRicercato: 'legionella_spp',
      limiteRiferimento: '',
      motivazione: mot,
      fonteNormativaTecnica: val.fonteNormativaTecnica.trim() || 'Valutazione specifica del tecnico / GIDI',
      noteTecnico: val.noteTecnico.trim()
    });
    this.customFormSubmitted.set(false);
    this.customFormError.set('');
    this.customPointForm.reset({
      sistema: 'ACS',
      ubicazione: '',
      tipologiaPrelievo: 'primo_getto',
      configurazione: 'con_terminale',
      motivazione: '',
      fonteNormativaTecnica: 'Valutazione specifica del tecnico / GIDI',
      noteTecnico: ''
    });
    this.showAddCustomForm.set(false);
  }

  removeCustomPoint(pointId: string): void {
    this.vracuService.removeCustomSamplingPoint(pointId);
  }

  startExcludePoint(pointId: string, initialReason = ''): void {
    this.excludingPointId.set(pointId);
    this.exclusionReasonControl.setValue(initialReason);
    this.exclusionFormError.set('');
  }

  cancelExcludePoint(): void {
    this.excludingPointId.set(null);
    this.exclusionReasonControl.setValue('');
    this.exclusionFormError.set('');
  }

  confirmExcludePoint(pointId: string): void {
    const reason = this.exclusionReasonControl.value.trim();
    if (!reason) {
      this.exclusionFormError.set('La nota di esclusione è obbligatoria: specifica perché il punto non è pertinente.');
      return;
    }
    if (reason.length < 5) {
      this.exclusionFormError.set('Inserisci una nota tecnica descrittiva (minimo 5 caratteri).');
      return;
    }
    this.vracuService.excludeSamplingPoint(pointId, reason);
    this.excludingPointId.set(null);
    this.exclusionReasonControl.setValue('');
    this.exclusionFormError.set('');
  }

  restorePoint(pointId: string): void {
    if (this.excludingPointId() === pointId) {
      this.cancelExcludePoint();
    }
    this.vracuService.restoreSamplingPoint(pointId);
  }

  onPointNoteChange(pointId: string, event: Event): void {
    const note = (event.target as HTMLInputElement).value;
    this.vracuService.updateSamplingPointNote(pointId, note);
  }

  countByCat(cat: RecommendedSamplingPoint['categoria']): number {
    return this.plan().puntiConsigliati.filter((p) => p.categoria === cat).length;
  }

  countByPlanCategory(cat: SamplingPlanCategory): number {
    return this.plan().puntiConsigliati.filter((p) => p.categoriaPiano === cat && p.stato !== 'escluso').length;
  }

  countSummaryByRegime(regime: SamplingRegime): number {
    return this.plan().riepilogoRapido.vociRiepilogo.filter((v) => v.regime === regime).length;
  }

  isPointIn88Table(pt: RecommendedSamplingPoint): boolean {
    if (this.existing88PlanIds().has(pt.id)) return true;
    return this.existing88Names().has(pt.etichettaPunto.trim().toLowerCase());
  }

  applyPointsToSection88(scope: 'all_active' | 'minimo_only'): void {
    this.vracuService.applyCalculatedSamplingPointsToSection88('append_missing', scope);
  }

  onJumpToSec88(): void {
    this.jumpToSec88.emit();
  }

  categoryCodeLabel(cat: string): string {
    switch (cat) {
      case 'ACS':
        return 'ACS';
      case 'AFS':
        return 'AFS';
      case 'IMPIANTI_SPECIALI':
        return 'SPECIALI';
      case 'CRITICITA':
        return 'CRITICITÀ';
      case 'PIOMBO':
        return 'PIOMBO Pb';
      default:
        return cat;
    }
  }

  planCategoryLabel(cat: SamplingPlanCategory): string {
    switch (cat) {
      case 'minimo':
        return 'Minimo Obbligatorio';
      case 'raccomandato':
        return 'Raccomandato LG';
      case 'aggiuntivo':
        return 'Aggiuntivo Tecnico';
    }
  }

  planCategoryIcon(cat: SamplingPlanCategory): string {
    switch (cat) {
      case 'minimo':
        return 'gavel';
      case 'raccomandato':
        return 'recommend';
      case 'aggiuntivo':
        return 'engineering';
    }
  }

  planCategoryBadgeClass(cat: SamplingPlanCategory): string {
    switch (cat) {
      case 'minimo':
        return 'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-brand-900 text-white whitespace-nowrap';
      case 'raccomandato':
        return 'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-950 border border-amber-400 whitespace-nowrap';
      case 'aggiuntivo':
        return 'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-950 border border-emerald-400 whitespace-nowrap';
    }
  }

  calculationLineRowClass(cat: SamplingPlanCategory): string {
    switch (cat) {
      case 'minimo':
        return 'border-l-4 border-l-brand-900 bg-white hover:bg-slate-50/70 transition-colors';
      case 'raccomandato':
        return 'border-l-4 border-l-amber-500 bg-amber-50/30 hover:bg-amber-50/60 transition-colors';
      case 'aggiuntivo':
        return 'border-l-4 border-l-emerald-600 bg-emerald-50/35 hover:bg-emerald-50/65 transition-colors';
    }
  }

  pointRowClass(pt: RecommendedSamplingPoint): string {
    if (pt.stato === 'escluso') {
      return 'align-top border-l-4 border-l-rose-500 bg-rose-50/35 opacity-85 transition-colors';
    }
    switch (pt.categoriaPiano) {
      case 'minimo':
        return 'align-top border-l-4 border-l-brand-900 bg-white hover:bg-slate-50/80 transition-colors';
      case 'raccomandato':
        return 'align-top border-l-4 border-l-amber-500 bg-amber-50/25 hover:bg-amber-50/55 transition-colors';
      case 'aggiuntivo':
        return 'align-top border-l-4 border-l-emerald-600 bg-emerald-50/30 hover:bg-emerald-50/60 transition-colors';
    }
  }

  roleLabel(role: SamplingPointRole): string {
    switch (role) {
      case 'minimo_impianto':
        return 'Punto minimo impianto';
      case 'sentinella':
        return 'Punto sentinella';
      case 'speciale':
        return 'Impianto speciale';
      case 'tecnico':
        return 'Scelta del tecnico';
    }
  }

  roleBadgeClass(role: SamplingPointRole): string {
    switch (role) {
      case 'minimo_impianto':
        return 'inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-stone-100 text-stone-700 border border-stone-300 whitespace-nowrap';
      case 'sentinella':
        return 'inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-50 text-sky-800 border border-sky-200 whitespace-nowrap';
      case 'speciale':
        return 'inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-purple-50 text-purple-800 border border-purple-200 whitespace-nowrap';
      case 'tecnico':
        return 'inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap';
    }
  }

  statusLabel(status: SamplingPointStatus): string {
    switch (status) {
      case 'programmato':
        return 'Programmato';
      case 'eseguito':
        return 'Eseguito';
      case 'escluso':
        return 'Escluso';
    }
  }

  statusBadgeClass(status: SamplingPointStatus): string {
    switch (status) {
      case 'programmato':
        return 'inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-100 text-sky-900 border border-sky-300 whitespace-nowrap';
      case 'eseguito':
        return 'inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-900 border border-emerald-300 whitespace-nowrap';
      case 'escluso':
        return 'inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 text-rose-900 border border-rose-300 whitespace-nowrap';
    }
  }

  globalRegimeBadgeClass(regime: 'ACS_E_AFS' | 'SOLO_ACS' | 'SOLO_AFS' | 'NESSUNO'): string {
    switch (regime) {
      case 'ACS_E_AFS':
        return 'px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-purple-100 text-purple-900 border border-purple-300';
      case 'SOLO_ACS':
        return 'px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-red-100 text-red-900 border border-red-300';
      case 'SOLO_AFS':
        return 'px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-sky-100 text-sky-900 border border-sky-300';
      case 'NESSUNO':
        return 'px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-stone-200 text-stone-700 border border-stone-300';
    }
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
      ? 'w-full px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono tabular-nums text-slate-700 cursor-not-allowed'
      : 'w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono tabular-nums text-slate-900 focus:border-brand-600 focus:outline-none';
  }

  filterBtnClass(filter: PointCategoryFilter): string {
    return this.categoryFilter() === filter
      ? 'px-2.5 py-1 rounded-md bg-brand-800 text-white font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap'
      : 'px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium cursor-pointer transition-colors shrink-0 whitespace-nowrap';
  }

  natureFilterBtnClass(filter: PlanNatureFilter): string {
    const active = this.planNatureFilter() === filter;
    const base = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition-colors shrink-0 whitespace-nowrap';
    switch (filter) {
      case 'minimo':
        return active
          ? `${base} bg-brand-900 text-white font-bold border border-brand-900`
          : `${base} bg-brand-50 text-brand-900 hover:bg-brand-100 font-semibold border border-brand-200`;
      case 'raccomandato':
        return active
          ? `${base} bg-amber-600 text-white font-bold border border-amber-700`
          : `${base} bg-amber-50 text-amber-900 hover:bg-amber-100 font-semibold border border-amber-300`;
      case 'aggiuntivo':
        return active
          ? `${base} bg-emerald-700 text-white font-bold border border-emerald-800`
          : `${base} bg-emerald-50 text-emerald-900 hover:bg-emerald-100 font-semibold border border-emerald-300`;
      case 'ESCLUSI':
        return active
          ? `${base} bg-rose-700 text-white font-bold border border-rose-800`
          : `${base} bg-rose-50 text-rose-900 hover:bg-rose-100 font-semibold border border-rose-300`;
      default:
        return active
          ? `${base} bg-brand-800 text-white font-bold border border-brand-800`
          : `${base} bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium border border-slate-200`;
    }
  }

  summaryFilterBtnClass(filter: SummaryRegimeFilter): string {
    return this.summaryRegimeFilter() === filter
      ? 'px-2.5 py-1 rounded-md bg-brand-800 text-white font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap'
      : 'px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium cursor-pointer transition-colors shrink-0 whitespace-nowrap';
  }
}

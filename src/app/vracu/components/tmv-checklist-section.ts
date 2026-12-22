import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VRACU_SCHEMA } from '../vracu.constants';
import { evaluateTmvDeviceRow } from '../vracu.logic';
import { VracuService } from '../vracu.service';
import { NoteSuggestionsBox } from './note-suggestions';
import {
  FourState,
  TmvAuditData,
  TmvDeviceEvaluation,
  TmvDeviceRow,
  TmvDeviceType
} from '../vracu.types';

@Component({
  selector: 'app-tmv-checklist-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, NoteSuggestionsBox],
  template: `
    <div class="space-y-6">
      <!-- 1. Intestazione & Presenza Valvole Termostatiche / Miscelatori -->
      <div class="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-brand-900 text-white flex items-center justify-center shrink-0 shadow-sm">
              <mat-icon class="text-lg!">thermostat</mat-icon>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-brand-950">
                Presenza e Verifica Manutenzione TMV / Miscelatori (Sez. 7 B10 · LG 2015 · UNI EN 1111/1287)
              </div>
              <p class="text-[11px] text-slate-600 mt-0.5 max-w-3xl">
                I miscelatori termostatici generano acqua tiepida (38–43 °C) nell'intervallo ideale di proliferazione di <em>Legionella</em>: ogni non conformità manutentiva (tratto a valle &gt; 2 m, filtri intasati, trafilamento ritegno o test fail-safe assente) viene tracciata e sincronizzata come evidenza sull'evento Terminali (Nodo 5) in Sezione 6 per la valutazione motivata del tecnico.
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              (click)="setPresence('SI')"
              [class]="tmvAudit().presente === 'SI'
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 text-white border border-emerald-800 cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">check_circle</mat-icon>
              <span>Presenti (Sì)</span>
            </button>
            <button
              type="button"
              (click)="setPresence('NO')"
              [class]="tmvAudit().presente === 'NO'
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 text-white border border-slate-900 cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">block</mat-icon>
              <span>Assenti (No)</span>
            </button>
            <button
              type="button"
              (click)="setPresence('NA')"
              [class]="tmvAudit().presente === 'NA'
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-700 text-white border border-amber-800 cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">remove_circle_outline</mat-icon>
              <span>N.A.</span>
            </button>
            <button
              type="button"
              (click)="setPresence('NON_VERIFICATO')"
              [class]="tmvAudit().presente === 'NON_VERIFICATO'
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-700 text-white border border-slate-800 cursor-pointer flex items-center gap-1.5 transition-colors'
                : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer flex items-center gap-1.5 transition-colors'"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">help_outline</mat-icon>
              <span>Non verificato</span>
            </button>
          </div>
        </div>

        @if (tmvAudit().presente === 'NA') {
          <div class="pt-2 border-t border-stone-200">
            <label for="tmv-na-motivo" class="block text-[11px] font-bold text-amber-900 mb-1">
              Motivazione N.A. obbligatoria (es. nessun miscelatore termostatico installato in edificio):
            </label>
            <input
              id="tmv-na-motivo"
              type="text"
              [value]="tmvAudit().naMotivo || ''"
              (input)="onNaMotivoInput($event)"
              placeholder="Specificare motivo di inapplicabilità..."
              class="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        }
      </div>

      <!-- 2. Strip KPI & Correlazione Live con Matrici di Rischio -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <!-- KPI 1: Esito Rischio TMV -->
        <div
          [class]="evaluation().rischioTmvLivello === 'ALTO'
            ? 'p-4 rounded-xl border border-red-300 bg-red-50 flex flex-col justify-between gap-2'
            : evaluation().rischioTmvLivello === 'MEDIO'
            ? 'p-4 rounded-xl border border-amber-300 bg-amber-50 flex flex-col justify-between gap-2'
            : evaluation().rischioTmvLivello === 'BASSO'
            ? 'p-4 rounded-xl border border-emerald-300 bg-emerald-50 flex flex-col justify-between gap-2'
            : 'p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-2'"
        >
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-stone-600">
            <span>Indice Rischio TMV</span>
            <mat-icon class="text-base!">verified_user</mat-icon>
          </div>
          <div class="text-lg font-black tracking-tight text-slate-900 font-mono tabular-nums">
            {{ evaluation().rischioTmvLivello }}
          </div>
          <div class="text-[11px] text-stone-700 border-t border-black/10 pt-2 flex items-center justify-between gap-2">
            <span>Check NO / Critici:</span>
            <strong class="font-mono tabular-nums">
              {{ evaluation().noCount }} NO · {{ evaluation().criticalDevices }} critici
            </strong>
          </div>
        </div>

        <!-- KPI 2: Matrice ISTISAN 22/32 -->
        <div class="p-4 rounded-xl border border-brand-900 bg-brand-900 text-white flex flex-col justify-between gap-2 shadow-sm">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-sky-200 font-semibold">
            <span>Matrice ISTISAN 22/32</span>
            <mat-icon class="text-base! text-sky-400">analytics</mat-icon>
          </div>
          <div class="flex items-baseline justify-between gap-2">
            <div>
              <span class="text-xl font-black font-mono tabular-nums">
                {{ evaluation().noCount }} NO
              </span>
              <span class="text-xs text-sky-200/90 ml-1">· {{ evaluation().criticalDevices }} crit.</span>
            </div>
            <div class="text-right">
              <div class="text-xs font-mono tabular-nums font-bold text-emerald-300">
                R = {{ istisan().punteggioRischio !== null ? istisan().punteggioRischio + '/25' : 'Incompleto' }}
              </div>
              <div class="text-[10px] text-sky-200/90">
                P={{ istisan().probabilitaEffettiva ?? '—' }} × G={{ istisan().gravitaEffettiva ?? '—' }}
              </div>
            </div>
          </div>
          <div class="text-[11px] text-sky-200/90 border-t border-brand-800 pt-2 flex items-center justify-between">
            <span>Livello ISTISAN Live:</span>
            <strong class="font-mono tabular-nums text-white">{{ istisan().livelloRischio }}</strong>
          </div>
        </div>

        <!-- KPI 3: Evidenze Evento Terminali (Nodo 5) -->
        <div class="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
            <span>Evidenze Nodo 5 (Sez. 6)</span>
            <mat-icon class="text-base! text-slate-700">table_chart</mat-icon>
          </div>
          <div class="flex items-baseline gap-3 font-mono tabular-nums">
            <div class="text-sm font-bold text-slate-900">
              Check: <span class="text-base font-black">{{ evaluation().siCount }} Sì / {{ evaluation().noCount }} No</span>
            </div>
            <div class="text-xs font-semibold text-stone-500">
              ({{ evaluation().unverifiedCount }} N.V.)
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-100">
            <button
              type="button"
              (click)="applyCorrelationToMatrix()"
              class="px-2.5 py-1 rounded-md text-[11px] font-bold bg-brand-700 text-white hover:bg-brand-600 cursor-pointer inline-flex items-center gap-1 transition-colors"
            >
              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">sync</mat-icon>
              <span>Sincronizza Evidenze Nodo 5</span>
            </button>
            <button
              type="button"
              (click)="jumpToRiskMatrix.emit()"
              class="px-2 py-1 rounded-md text-[11px] font-semibold bg-stone-100 text-slate-800 hover:bg-stone-200 border border-stone-300 cursor-pointer inline-flex items-center gap-1 transition-colors"
            >
              <mat-icon class="text-xs! w-3.5! h-3.5! leading-none!">arrow_forward</mat-icon>
              <span>Sez. 6</span>
            </button>
          </div>
        </div>

        <!-- KPI 4: Sintesi & Azioni Correttive -->
        <div class="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
            <span>Dispositivi & Azioni</span>
            <mat-icon class="text-base! text-slate-700">build</mat-icon>
          </div>
          <div class="grid grid-cols-3 gap-2 text-center font-mono tabular-nums text-xs">
            <div class="p-1.5 rounded bg-emerald-50 border border-emerald-200">
              <div class="font-bold text-emerald-800">{{ evaluation().conformingDevices }}</div>
              <div class="text-[10px] text-emerald-700">Conf.</div>
            </div>
            <div class="p-1.5 rounded bg-amber-50 border border-amber-200">
              <div class="font-bold text-amber-800">{{ evaluation().attentionDevices }}</div>
              <div class="text-[10px] text-amber-700">Att.</div>
            </div>
            <div class="p-1.5 rounded bg-red-50 border border-red-200">
              <div class="font-bold text-red-800">{{ evaluation().criticalDevices }}</div>
              <div class="text-[10px] text-red-700">Crit.</div>
            </div>
          </div>
          <div class="text-[11px] text-stone-600 border-t border-stone-100 pt-2 flex items-center justify-between gap-2">
            <span>Azioni consigliate:</span>
            <strong class="font-mono tabular-nums text-slate-900">
              {{ evaluation().recommendedActionIds.length > 0 ? evaluation().recommendedActionIds.join(', ') : 'Nessuna' }}
            </strong>
          </div>
        </div>
      </div>

      <!-- Banner Sintesi Correlazione -->
      <div class="p-3.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-800 flex items-start gap-2.5">
        <mat-icon class="text-base! text-slate-700 shrink-0 mt-0.5">hub</mat-icon>
        <div class="space-y-1">
          <div class="font-bold text-slate-900">Correlazione diretta con la Matrice di Rischio:</div>
          <p class="text-stone-700 leading-relaxed">{{ evaluation().correlationSummary }}</p>
        </div>
      </div>

      <!-- 3. Check-list Verifica Manutenzione TMV e Miscelatori (8 Voci) -->
      @if (tmvAudit().presente !== 'NO' && tmvAudit().presente !== 'NA') {
        <div class="border border-stone-200 rounded-xl overflow-hidden bg-white">
          <div class="p-4 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <mat-icon class="text-base! text-slate-700">fact_check</mat-icon>
                <span>Check-list Verifiche Manutentive TMV e Miscelatori (8 Punti di Controllo)</span>
              </h3>
              <p class="text-[11px] text-stone-500 mt-0.5">
                «Sì» = requisito conforme · «No» = non conformità con impatto documentale sui vettori Microbiologico / Fisico / Gestionale a supporto della verifica in Sezione 6.
              </p>
            </div>
            <button
              type="button"
              (click)="markAllCompliant()"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer flex items-center gap-1.5 transition-colors shrink-0"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">done_all</mat-icon>
              <span>Segna tutte Sì (Conformi)</span>
            </button>
          </div>

          <div class="divide-y divide-stone-200">
            @for (item of checklistDefs; track item.id) {
              @let state = getItemState(item.id);
              <div
                [id]="'tmv-item-' + item.id"
                [class]="state.risposta === 'NO'
                  ? 'p-4 bg-red-50/40 space-y-2.5'
                  : state.risposta === 'NA'
                  ? 'p-4 bg-amber-50/30 space-y-2.5'
                  : 'p-4 bg-white space-y-2.5'"
              >
                <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div class="space-y-1 flex-1 min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="px-2 py-0.5 rounded bg-brand-900 text-white font-mono text-[11px] font-bold shrink-0">
                        {{ item.code }}
                      </span>
                      <span class="text-xs sm:text-sm font-bold text-slate-900">
                        {{ item.title }}
                      </span>
                      <span class="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-300 text-[10px] font-semibold uppercase text-stone-700">
                        Vettore: {{ item.matrixDomain }}
                      </span>
                      <span
                        [class]="item.severityWeight === 3
                          ? 'px-1.5 py-0.5 rounded bg-red-100 border border-red-200 text-[10px] font-bold text-red-800'
                          : item.severityWeight === 2
                          ? 'px-1.5 py-0.5 rounded bg-amber-100 border border-amber-200 text-[10px] font-bold text-amber-800'
                          : 'px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-[10px] font-semibold text-stone-700'"
                      >
                        Rilevanza: {{ item.severityWeight === 3 ? 'Critica' : item.severityWeight === 2 ? 'Media' : 'Ordinaria' }}
                      </span>
                    </div>
                    <p class="text-xs text-stone-600 leading-relaxed">{{ item.description }}</p>
                    <div class="text-[10px] text-stone-500 font-medium">Rif.: {{ item.normativeRef }}</div>
                  </div>

                  <!-- Bottoni 4 stati -->
                  <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      (click)="setItemAnswer(item.id, 'SI')"
                      [class]="state.risposta === 'SI'
                        ? 'px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-700 text-white border border-emerald-800 cursor-pointer transition-colors'
                        : 'px-2.5 py-1 rounded-md text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer transition-colors'"
                    >
                      Sì
                    </button>
                    <button
                      type="button"
                      (click)="setItemAnswer(item.id, 'NO')"
                      [class]="state.risposta === 'NO'
                        ? 'px-2.5 py-1 rounded-md text-xs font-bold bg-red-700 text-white border border-red-800 cursor-pointer transition-colors'
                        : 'px-2.5 py-1 rounded-md text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer transition-colors'"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      (click)="setItemAnswer(item.id, 'NA')"
                      [class]="state.risposta === 'NA'
                        ? 'px-2.5 py-1 rounded-md text-xs font-bold bg-amber-700 text-white border border-amber-800 cursor-pointer transition-colors'
                        : 'px-2.5 py-1 rounded-md text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer transition-colors'"
                    >
                      N.A.
                    </button>
                    <button
                      type="button"
                      (click)="setItemAnswer(item.id, 'NON_VERIFICATO')"
                      [class]="state.risposta === 'NON_VERIFICATO' || !state.risposta
                        ? 'px-2.5 py-1 rounded-md text-xs font-bold bg-slate-700 text-white border border-slate-800 cursor-pointer transition-colors'
                        : 'px-2.5 py-1 rounded-md text-xs font-semibold bg-white text-stone-700 border border-stone-300 hover:bg-stone-100 cursor-pointer transition-colors'"
                    >
                      N.V.
                    </button>
                  </div>
                </div>

                <div>
                  <input
                    type="text"
                    [value]="state.note || ''"
                    (input)="onItemNoteInput(item.id, $event)"
                    [placeholder]="getNotePlaceholder(state.risposta)"
                    [class]="state.risposta === 'NO' && !state.note.trim()
                      ? 'w-full px-3 py-1.5 text-xs bg-white border border-red-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500'
                      : 'w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400'"
                  />
                  <app-note-suggestions target="tmv" [code]="item.id" [answer]="state.risposta" [note]="state.note || ''" />
                </div>
              </div>
            }
          </div>
        </div>

        <!-- 4. Registro Puntuale Dispositivi TMV / Miscelatori Censiti -->
        <div class="border border-stone-200 rounded-xl overflow-hidden bg-white">
          <div class="p-4 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <mat-icon class="text-base! text-slate-700">tune</mat-icon>
                <span>Registro Dispositivi TMV e Miscelatori Verificati ({{ devices().length }})</span>
              </h3>
              <p class="text-[11px] text-stone-500 mt-0.5">
                Valutazione automatica per dispositivo: T ACS monte ≥ {{ thresholds().acsErogazioneMinC }} °C · T AFS monte ≤ {{ thresholds().afsMaxC }} °C · Miscelata 38–43 °C · Tratto a valle ≤ 2,0 m · Ritegno, filtri e fail-safe conformi.
              </p>
            </div>
            <button
              type="button"
              (click)="addDevice()"
              class="px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-700 hover:bg-brand-600 text-white cursor-pointer flex items-center gap-1.5 transition-colors shrink-0"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon>
              <span>Aggiungi TMV / Miscelatore</span>
            </button>
          </div>

          @if (devices().length === 0) {
            <div class="p-6 text-center text-xs text-stone-500 space-y-2">
              <p>Nessun dispositivo TMV o miscelatore censito singolarmente finora.</p>
              <button
                type="button"
                (click)="addDevice()"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-slate-800 border border-stone-300 cursor-pointer inline-flex items-center gap-1.5"
              >
                <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon>
                <span>Censisci primo dispositivo TMV</span>
              </button>
            </div>
          } @else {
            <div class="divide-y divide-stone-200">
              @for (dev of devices(); track dev.id; let idx = $index) {
                @let devEval = getDeviceEval(dev);
                <div class="p-4 space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="px-2 py-0.5 rounded bg-stone-200 text-slate-900 font-mono text-[11px] font-bold">
                        #{{ idx + 1 }}
                      </span>
                      <span
                        [class]="devEval.esito === 'CRITICO'
                          ? 'px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[11px] font-bold font-mono'
                          : devEval.esito === 'ATTENZIONE'
                          ? 'px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold font-mono'
                          : devEval.esito === 'CONFORME'
                          ? 'px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold font-mono'
                          : 'px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-300 text-[11px] font-semibold font-mono'"
                      >
                        {{ devEval.esito }}
                      </span>
                    </div>
                    <button
                      type="button"
                      (click)="removeDevice(dev.id)"
                      class="px-2 py-1 rounded-md text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200 cursor-pointer flex items-center gap-1 transition-colors"
                      title="Rimuovi dispositivo"
                    >
                      <mat-icon class="text-sm! w-4! h-4! leading-none!">delete_outline</mat-icon>
                      <span>Rimuovi</span>
                    </button>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div class="sm:col-span-2">
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        Ubicazione / Reparto / Locale *
                      </label>
                      <input
                        type="text"
                        [value]="dev.ubicazione"
                        (input)="onDeviceTextChange(dev.id, 'ubicazione', $event)"
                        placeholder="Es. Piano 1 - Docce Degenza Ala Nord"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">Tipologia</label>
                      <select
                        [value]="dev.tipologia"
                        (change)="onDeviceTypeChange(dev.id, $event)"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs"
                      >
                        <option value="doccia_miscelatore">Miscelatore doccia / punto d'uso</option>
                        <option value="sotto_lavabo">TMV sotto-lavabo</option>
                        <option value="gruppo_termostatico_reparto">Gruppo termostatico di reparto</option>
                        <option value="centralizzato">Miscelatore centralizzato</option>
                        <option value="altro">Altro miscelatore termostatico</option>
                      </select>
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        Ultima manutenzione
                      </label>
                      <input
                        type="date"
                        [value]="dev.dataUltimaManutenzione"
                        (input)="onDeviceTextChange(dev.id, 'dataUltimaManutenzione', $event)"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        T ACS monte (°C) [≥{{ thresholds().acsErogazioneMinC }}]
                      </label>
                      <input
                        type="text"
                        inputmode="decimal"
                        [value]="dev.tempAcsMonteC"
                        (input)="onDeviceTextChange(dev.id, 'tempAcsMonteC', $event)"
                        placeholder="es. 56.0"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        T AFS monte (°C) [≤{{ thresholds().afsMaxC }}]
                      </label>
                      <input
                        type="text"
                        inputmode="decimal"
                        [value]="dev.tempAfsMonteC"
                        (input)="onDeviceTextChange(dev.id, 'tempAfsMonteC', $event)"
                        placeholder="es. 17.5"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        T Miscelata uscita (°C) [38–43]
                      </label>
                      <input
                        type="text"
                        inputmode="decimal"
                        [value]="dev.tempMiscelataC"
                        (input)="onDeviceTextChange(dev.id, 'tempMiscelataC', $event)"
                        placeholder="es. 40.5"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        Tratto a valle (m) [≤ 2,0]
                      </label>
                      <input
                        type="text"
                        inputmode="decimal"
                        [value]="dev.lunghezzaTrattoValleM"
                        (input)="onDeviceTextChange(dev.id, 'lunghezzaTrattoValleM', $event)"
                        placeholder="es. 0.8"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs font-mono tabular-nums"
                      />
                    </div>

                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        Valvole di ritegno
                      </label>
                      <select
                        [value]="dev.valvoleRitegno"
                        (change)="onDeviceStateChange(dev.id, 'valvoleRitegno', $event)"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs"
                      >
                        <option value="NON_VERIFICATO">Non verificato</option>
                        <option value="SI">Sì (Tenuta OK)</option>
                        <option value="NO">No (Difettose / Bypass)</option>
                        <option value="NA">N.A.</option>
                      </select>
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        Pulizia filtri e cartuccia
                      </label>
                      <select
                        [value]="dev.puliziaFiltri"
                        (change)="onDeviceStateChange(dev.id, 'puliziaFiltri', $event)"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs"
                      >
                        <option value="NON_VERIFICATO">Non verificato</option>
                        <option value="SI">Sì (Puliti / Disincrostati)</option>
                        <option value="NO">No (Sporchi / Incrostati)</option>
                        <option value="NA">N.A.</option>
                      </select>
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                        Test fail-safe (blocco AFS)
                      </label>
                      <select
                        [value]="dev.testFailSafe"
                        (change)="onDeviceStateChange(dev.id, 'testFailSafe', $event)"
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs"
                      >
                        <option value="NON_VERIFICATO">Non verificato</option>
                        <option value="SI">Sì (Superato)</option>
                        <option value="NO">No (Fallito / Non eseguito)</option>
                        <option value="NA">N.A.</option>
                      </select>
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-stone-600 mb-1">Note dispositivo</label>
                      <input
                        type="text"
                        [value]="dev.note"
                        (input)="onDeviceTextChange(dev.id, 'note', $event)"
                        placeholder="Modello TMV, interventi, stato..."
                        class="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs"
                      />
                    </div>
                  </div>

                  @if (devEval.anomalie.length > 0) {
                    <div
                      [class]="devEval.esito === 'CRITICO'
                        ? 'p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-900 flex items-start gap-2'
                        : 'p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2'"
                    >
                      <mat-icon class="text-sm! w-4! h-4! leading-none! shrink-0 mt-0.5">warning</mat-icon>
                      <div>
                        <strong>Anomalie rilevate:</strong> {{ devEval.anomalie.join(' · ') }}
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>

        <!-- 5. Note Generali Manutenzione TMV -->
        <div class="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
          <label for="tmv-note-generali" class="block text-xs font-bold uppercase tracking-wider text-slate-800">
            Note Generali Verifica Valvole Termostatiche e Miscelatori
          </label>
          <textarea
            id="tmv-note-generali"
            rows="2"
            [value]="tmvAudit().noteGenerali || ''"
            (input)="onGeneralNotesInput($event)"
            placeholder="Sintesi su frequenza manutenzioni TMV2/TMV3, scadenzario decalcificazione o interventi urgenti di accorciamento rami tiepidi..."
            class="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
          ></textarea>
        </div>
      }
    </div>
  `
})
export class TmvChecklistSection {
  readonly vracuService = inject(VracuService);
  readonly checklistDefs = VRACU_SCHEMA.tmvChecklist;
  readonly jumpToRiskMatrix = output<void>();

  readonly tmvAudit = computed<TmvAuditData>(() => {
    return this.vracuService.data().tmvAudit || {
      presente: 'NON_VERIFICATO',
      naMotivo: '',
      checklist: {},
      devices: [],
      noteGenerali: ''
    };
  });

  readonly evaluation = computed(() => this.vracuService.tmvEvaluation());
  readonly istisan = computed(() => this.vracuService.istisanRisk());
  readonly thresholds = computed(() => this.vracuService.alertThresholds());
  readonly devices = computed<TmvDeviceRow[]>(() => this.tmvAudit().devices || []);

  getItemState(id: string): { id: string; risposta: FourState; note: string } {
    return this.tmvAudit().checklist?.[id] || { id, risposta: 'NON_VERIFICATO', note: '' };
  }

  getNotePlaceholder(risposta: FourState): string {
    return risposta === 'NO'
      ? "Obbligatorio: descrivi l'anomalia o l'ubicazione critica..."
      : 'Note di verifica, evidenze o riferimenti scheda manutenzione...';
  }

  getDeviceEval(row: TmvDeviceRow): TmvDeviceEvaluation {
    return evaluateTmvDeviceRow(row, this.thresholds());
  }

  setPresence(val: FourState): void {
    this.vracuService.setTmvPresence(val);
  }

  onNaMotivoInput(ev: Event): void {
    const val = (ev.target as HTMLInputElement).value;
    this.vracuService.updateTmvNaMotivo(val);
  }

  setItemAnswer(id: string, ans: FourState): void {
    this.vracuService.updateTmvChecklistItem(id, ans);
  }

  onItemNoteInput(id: string, ev: Event): void {
    const val = (ev.target as HTMLInputElement).value;
    this.vracuService.updateTmvChecklistItem(id, undefined, val);
  }

  markAllCompliant(): void {
    this.vracuService.markAllTmvChecksCompliant();
  }

  addDevice(): void {
    this.vracuService.addTmvDeviceRow();
  }

  removeDevice(id: string): void {
    this.vracuService.removeTmvDeviceRow(id);
  }

  onDeviceTextChange(
    id: string,
    field:
      | 'ubicazione'
      | 'tempAcsMonteC'
      | 'tempAfsMonteC'
      | 'tempMiscelataC'
      | 'lunghezzaTrattoValleM'
      | 'dataUltimaManutenzione'
      | 'note',
    ev: Event
  ): void {
    const val = (ev.target as HTMLInputElement).value;
    this.vracuService.updateTmvDeviceRow(id, { [field]: val });
  }

  onDeviceTypeChange(id: string, ev: Event): void {
    const val = (ev.target as HTMLSelectElement).value as TmvDeviceType;
    this.vracuService.updateTmvDeviceRow(id, { tipologia: val });
  }

  onDeviceStateChange(
    id: string,
    field: 'valvoleRitegno' | 'puliziaFiltri' | 'testFailSafe',
    ev: Event
  ): void {
    const val = (ev.target as HTMLSelectElement).value as FourState;
    this.vracuService.updateTmvDeviceRow(id, { [field]: val });
  }

  onGeneralNotesInput(ev: Event): void {
    const val = (ev.target as HTMLTextAreaElement).value;
    this.vracuService.updateTmvGeneralNotes(val);
  }

  applyCorrelationToMatrix(): void {
    this.vracuService.applyTmvCorrelationToMatrix();
  }
}

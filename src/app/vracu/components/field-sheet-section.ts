import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  circuitsForKind,
  fieldPointLabel,
  hasCircuit,
  isPlantKind,
  PLANT_KIND_LABELS,
  TERMINAL_KIND_LABELS,
  isTerminalKind,
  terminalCheckCode,
  type FieldPlantKind,
  type FieldPoint,
  type FieldPointKind
} from '../vracu.field-points';
import {
  addFieldPoint,
  applyFieldConfirmations,
  countLooseRows,
  duplicateFieldPoint,
  fieldConfirmations,
  fieldPending,
  fieldPointDestinations,
  fieldPointFindings,
  fieldReadings,
  fieldSample,
  fieldStagnation,
  hasFieldSample,
  hasMixer,
  importPlanPoints,
  importSection8Points,
  patchFieldSample,
  planPointsToImport,
  removeFieldPoint,
  sampleHasResult,
  setFieldMixer,
  setFieldReading,
  setFieldSample,
  setFieldStagnation,
  updateFieldPoint,
  type FieldConfirmation,
  type FieldReadingKey,
  type FieldStagnation,
  type SampleKind
} from '../vracu.field-sheet';
import { questionText } from '../vracu.declared-answers';
import { readMeasure } from '../vracu.measure';
import { outOfAlert } from '../vracu.readings';
import type { PointOfUseKind } from '../vracu.plant-survey';
import { VracuService } from '../vracu.service';
import type { RecommendedSamplingPoint } from '../vracu.types';

interface ReadingField {
  key: FieldReadingKey;
  label: string;
  unit: string;
}

/**
 * Scheda di campo. Pensata per lo smartphone: una scheda aperta per volta, campi grandi, tastiera
 * numerica. I dati si scrivono all'uscita dal campo, non a ogni tasto: una temperatura digitata a
 * metà non deve generare una non conformità.
 */
@Component({
  selector: 'app-field-sheet-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  styles: `
    .fs-in { width: 100%; padding: 0.625rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 0.75rem; background: #fff; font-size: 1rem; min-height: 2.75rem; }
    .fs-lab { display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 0.25rem; }
    .fs-seg { min-height: 2.75rem; padding: 0.5rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 0.75rem; background: #fff; font-size: 0.8125rem; font-weight: 600; cursor: pointer; }
    .fs-seg[aria-pressed='true'] { background: #0f3d5c; border-color: #0f3d5c; color: #fff; }
    .fs-seg:disabled { opacity: 0.55; cursor: not-allowed; }
    .fs-bad { border-color: #dc2626; background: #fef2f2; }
    .fs-good { border-color: #059669; }
  `,
  template: `
    <div class="space-y-4 text-sm text-slate-800">
      @if (points().length === 0) {
        <p class="text-slate-600 m-0">
          Parti dal piano di campionamento, oppure aggiungi i punti uno alla volta mentre giri la struttura.
        </p>
      }

      <div class="flex flex-wrap gap-2">
        @if (planMissing() > 0) {
          <button type="button" (click)="importPlan()" class="fs-seg flex items-center gap-1.5">
            <mat-icon class="text-lg! w-5! h-5! leading-none!">playlist_add</mat-icon> Carica dal piano ({{ planMissing() }})
          </button>
        }
        @if (loose() > 0) {
          <button type="button" (click)="importSection8()" class="fs-seg flex items-center gap-1.5">
            <mat-icon class="text-lg! w-5! h-5! leading-none!">move_down</mat-icon> Riprendi da Sez. 8 ({{ loose() }})
          </button>
        }
      </div>

      @if (confirmations().length) {
        <div class="p-3 rounded-2xl border border-emerald-300 bg-emerald-50 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <strong>Risposte che le misure permettono di confermare</strong>
            @if (confirmations().length > 1) {
              <button type="button" class="fs-seg" (click)="confirm(confirmations())">Conferma tutte</button>
            }
          </div>
          @for (c of confirmations(); track c.code) {
            <div class="flex items-center justify-between gap-3 border-t border-emerald-200 pt-2">
              <span><strong>{{ c.code }}</strong> {{ question(c) }}<br /><strong>Sì.</strong> {{ c.note }}</span>
              <button type="button" class="fs-seg shrink-0" (click)="confirm([c])" [attr.aria-label]="'Conferma ' + c.code">Conferma</button>
            </div>
          }
        </div>
      }
      @if (pending().length) {
        <details class="p-3 rounded-2xl border border-amber-300 bg-amber-50">
          <summary class="font-bold cursor-pointer">Misure che ancora non bastano per rispondere ({{ pending().length }})</summary>
          @for (c of pending(); track c.code) {
            <p class="border-t border-amber-200 pt-2 mt-2 mb-0"><strong>{{ c.code }}</strong> {{ question(c) }}<br />{{ c.note }}</p>
          }
        </details>
      }

      @for (p of points(); track p.id) {
        <article class="rounded-2xl border border-slate-300 overflow-hidden" [attr.id]="'campo-' + p.id">
          <button type="button" (click)="toggle(p.id)" [attr.aria-expanded]="openId() === p.id"
                  class="w-full text-left px-3 py-3 bg-slate-50 hover:bg-slate-100 flex items-center gap-3 cursor-pointer">
            <span class="font-mono font-bold px-2 py-1 rounded-lg bg-brand-900 text-white shrink-0">{{ p.codice }}</span>
            <span class="flex-1 min-w-0">
              <span class="block font-semibold wrap-break-word">{{ label(p) }}</span>
              <span class="block text-xs text-slate-600">{{ summary(p) }}</span>
            </span>
            @if (findings(p).length) {
              <span class="text-xs font-bold px-2 py-1 rounded-lg bg-red-100 text-red-800 shrink-0">{{ findings(p).length }} NO</span>
            }
            <mat-icon class="shrink-0">{{ openId() === p.id ? 'expand_less' : 'expand_more' }}</mat-icon>
          </button>

          @if (openId() === p.id) {
            <div class="p-3 sm:p-4 space-y-5">
              <!-- Dove -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label class="col-span-2"><span class="fs-lab">Tipo di punto</span>
                  <select class="fs-in" (change)="update(p, { tipo: kindValue($event) })">
                    <option value="" [selected]="p.tipo === ''">Scegli…</option>
                    <optgroup label="Terminali">
                      @for (k of terminalKinds; track k.value) { <option [value]="k.value" [selected]="k.value === p.tipo">{{ k.label }}</option> }
                    </optgroup>
                    <optgroup label="Punti d’impianto">
                      @for (k of plantKinds; track k.value) { <option [value]="k.value" [selected]="k.value === p.tipo">{{ k.label }}</option> }
                    </optgroup>
                  </select></label>
                <label class="col-span-2 sm:col-span-1"><span class="fs-lab">Codice</span>
                  <input class="fs-in font-mono" type="text" [value]="p.codice" (change)="setCode(p, $event)" /></label>
                @for (f of placeFields; track f.key) {
                  <label [class.col-span-2]="f.key === 'locale'"><span class="fs-lab">{{ f.label }}</span>
                    <input class="fs-in" type="text" [value]="p[f.key]" [placeholder]="f.hint" [attr.list]="f.key === 'locale' ? null : 'fs-' + f.key"
                           (change)="update(p, place(f.key, $event))" /></label>
                }
              </div>
              @if (p.tipo !== '' && !fixedCircuit(p) || p.tipo === '') {
                <div><span class="fs-lab">Acqua erogata</span>
                  <div class="flex flex-wrap gap-2">
                    @for (c of circuits; track c.value) {
                      <button type="button" class="fs-seg" [attr.aria-pressed]="p.circuiti === c.value" (click)="update(p, { circuiti: c.value })">{{ c.label }}</button>
                    }
                  </div></div>
              }

              <!-- Misure -->
              @if (fields(p).length) {
                <div>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    @for (f of fields(p); track f.key) {
                      <label><span class="fs-lab">{{ f.label }} <span class="font-normal">{{ f.unit }}</span></span>
                        <input class="fs-in font-mono" type="text" [attr.inputmode]="'decimal'" autocomplete="off"
                               [value]="reading(p, f.key)" [class.fs-bad]="verdict(f.key, reading(p, f.key)) === 'bad'" [class.fs-good]="verdict(f.key, reading(p, f.key)) === 'good'"
                               (change)="setReading(p, f.key, $event)" /></label>
                    }
                  </div>
                  @if (mixer(p)) {
                    <p class="text-xs text-slate-600 mt-2 mb-0">Con il miscelatore misura l’ACS a monte: a valle l’acqua è già miscelata e risulterebbe sempre sotto soglia.</p>
                  }
                </div>
              }

              <!-- Terminale -->
              @if (terminal(p)) {
                <div class="grid sm:grid-cols-2 gap-4">
                  @if (check(p); as code) {
                  <div><span class="fs-lab">{{ code === 'D1' ? 'Rompigetto' : 'Soffione, flessibile e rosetta' }}</span>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="fs-seg" [attr.aria-pressed]="p.statoTerminale === 'pulito'" (click)="update(p, { statoTerminale: p.statoTerminale === 'pulito' ? '' : 'pulito' })">Pulito</button>
                      <button type="button" class="fs-seg" [attr.aria-pressed]="p.statoTerminale === 'incrostato'" (click)="update(p, { statoTerminale: p.statoTerminale === 'incrostato' ? '' : 'incrostato' })">{{ code === 'D1' ? 'Incrostato o annerito' : 'Sporco o calcificato' }}</button>
                    </div></div>
                  }
                  <div><span class="fs-lab">Usura o corrosione (possibile cessione di metalli)</span>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="fs-seg" [attr.aria-pressed]="p.corrosione === 'NO'" (click)="update(p, { corrosione: p.corrosione === 'NO' ? '' : 'NO' })">Assenti</button>
                      <button type="button" class="fs-seg" [attr.aria-pressed]="p.corrosione === 'SI'" (click)="update(p, { corrosione: p.corrosione === 'SI' ? '' : 'SI' })">Presenti</button>
                    </div></div>
                  <div><span class="fs-lab">Miscelatore termostatico</span>
                    <button type="button" class="fs-seg" [attr.aria-pressed]="mixer(p)" (click)="setMixer(p, !mixer(p))">{{ mixer(p) ? 'Presente' : 'Aggiungi' }}</button></div>
                </div>
              }
              @if (p.tipo !== 'fondo_bollitore' && p.tipo !== 'serbatoio_afs' && p.tipo !== 'ritorno_ricircolo') {
                <div class="space-y-2">
                  <span class="fs-lab">Ristagno</span>
                  <div class="flex flex-wrap gap-2">
                    @for (s of stagnationOptions; track s.value) {
                      <button type="button" class="fs-seg" [attr.aria-pressed]="stagnation(p).condizione === s.value" (click)="setStagnation(p, { condizione: s.value })">{{ s.label }}</button>
                    }
                  </div>
                  @if (stagnation(p).condizione) {
                    <div class="grid grid-cols-2 gap-3">
                      <label><span class="fs-lab">Linea interessata</span>
                        <select class="fs-in" (change)="setStagnation(p, { linea: lineValue($event) })">
                          @for (c of circuits; track c.value) { <option [value]="c.value" [selected]="stagnation(p).linea === c.value">{{ c.label }}</option> }
                        </select></label>
                      <label><span class="fs-lab">Intercettabile a monte</span>
                        <select class="fs-in" (change)="setStagnation(p, { intercettabile: yesNoValue($event) })">
                          <option value="NON_VERIFICATO" [selected]="stagnation(p).intercettabile === 'NON_VERIFICATO'">Non verificato</option>
                          <option value="SI" [selected]="stagnation(p).intercettabile === 'SI'">Sì</option>
                          <option value="NO" [selected]="stagnation(p).intercettabile === 'NO'">No</option>
                        </select></label>
                    </div>
                  }
                </div>
              }

              <!-- Prelievi -->
              <div class="space-y-3">
                <span class="fs-lab">Prelievi</span>
                <div class="flex flex-wrap gap-2">
                  @for (s of sampleOptions(p); track s.kind) {
                    <button type="button" class="fs-seg" [attr.aria-pressed]="hasSample(p, s.kind)" [disabled]="hasSample(p, s.kind) && locked(p, s.kind)" (click)="setSample(p, s.kind, !hasSample(p, s.kind))">{{ s.label }}</button>
                  }
                </div>
                @for (c of sampledCircuits(p); track c) {
                  @if (sample(p, c); as row) {
                    <div class="p-3 rounded-xl border border-violet-200 bg-violet-50/50 space-y-3">
                      <div class="text-xs"><strong>Legionella {{ c }}</strong> · etichetta campione <span class="font-mono font-bold">{{ row.controlPointCode || row.id }}</span></div>
                      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <label class="col-span-2"><span class="fs-lab">Modalità</span>
                          <select class="fs-in" (change)="patchSample(p, c, { tipologiaPrelievo: modeValue($event) })">
                            <option value="" [selected]="!row.tipologiaPrelievo">Scegli…</option>
                            <option value="dopo_scorrimento" [selected]="row.tipologiaPrelievo === 'dopo_scorrimento'">Dopo scorrimento</option>
                            <option value="primo_getto" [selected]="row.tipologiaPrelievo === 'primo_getto'">Primo getto</option>
                          </select></label>
                        <label class="col-span-2"><span class="fs-lab">T al prelievo <span class="font-normal">°C (segna il campione come prelevato)</span></span>
                          <span class="flex gap-2">
                            <input class="fs-in font-mono" type="text" inputmode="decimal" autocomplete="off" [value]="row.tempPrelievo" (change)="patchSample(p, c, { tempPrelievo: text($event) })" />
                            @if (row.tipologiaPrelievo === 'dopo_scorrimento' && !row.tempPrelievo && measured(p, c)) {
                              <button type="button" class="fs-seg shrink-0" (click)="patchSample(p, c, { tempPrelievo: measured(p, c) })">Usa {{ measured(p, c) }} °C</button>
                            }
                          </span></label>
                        @if (planChoices(c, row.planPointId).length) {
                          <label class="col-span-2 sm:col-span-4"><span class="fs-lab">Punto del piano che questo campione soddisfa</span>
                            <select class="fs-in" (change)="patchSample(p, c, { planPointId: text($event) || undefined })">
                              <option value="" [selected]="!row.planPointId">Nessuno (punto aggiuntivo)</option>
                              @for (pt of planChoices(c, row.planPointId); track pt.id) { <option [value]="pt.id" [selected]="pt.id === row.planPointId">{{ pt.codice }} · {{ pt.ubicazione }}</option> }
                            </select></label>
                        }
                      </div>
                    </div>
                  }
                }
              </div>

              <!-- Effetto -->
              @if (destinations(p).length || findings(p).length) {
                <div class="text-xs p-3 rounded-xl bg-slate-100 space-y-1">
                  @if (destinations(p).length) { <div><strong>Compilato in:</strong> {{ destinations(p).join(' · ') }}</div> }
                  @if (findings(p).length) { <div class="text-red-800"><strong>Portate a NO:</strong> {{ findings(p).join(' · ') }}</div> }
                </div>
              }

              <div class="flex flex-wrap gap-2 pt-1 border-t border-slate-200">
                <label class="fs-seg flex items-center gap-1.5 mt-2">
                  <mat-icon class="text-lg! w-5! h-5! leading-none!">photo_camera</mat-icon> Foto{{ photos(p) ? ' (' + photos(p) + ')' : '' }}
                  <input type="file" accept="image/*" capture="environment" class="sr-only" (change)="addPhoto(p, $event)" />
                </label>
                <button type="button" class="fs-seg flex items-center gap-1.5 mt-2" (click)="duplicate(p)">
                  <mat-icon class="text-lg! w-5! h-5! leading-none!">content_copy</mat-icon> Punto simile
                </button>
                <button type="button" class="fs-seg flex items-center gap-1.5 mt-2 text-red-700" (click)="remove(p)">
                  <mat-icon class="text-lg! w-5! h-5! leading-none!">delete</mat-icon> Elimina
                </button>
              </div>
            </div>
          }
        </article>
      }

      <button type="button" (click)="add()" class="w-full py-3.5 rounded-2xl bg-brand-900 hover:bg-brand-800 text-white font-bold flex items-center justify-center gap-2 cursor-pointer">
        <mat-icon>add_location_alt</mat-icon> Aggiungi punto
      </button>

      @for (key of listKeys; track key) {
        <datalist [id]="'fs-' + key">@for (v of suggestions()[key]; track v) { <option [value]="v"></option> }</datalist>
      }
    </div>
  `
})
export class FieldSheetSection {
  private readonly vracu = inject(VracuService);
  readonly openId = signal<string>('');

  readonly points = computed<FieldPoint[]>(() => this.vracu.data().schedaCampo?.punti || []);
  readonly planMissing = computed(() => planPointsToImport(this.vracu.data(), this.vracu.samplingPlan()).length);
  readonly loose = computed(() => countLooseRows(this.vracu.data()));
  readonly confirmations = computed(() => (this.points().length ? fieldConfirmations(this.vracu.data()) : []));

  readonly pending = computed(() => (this.points().length ? fieldPending(this.vracu.data()) : []));

  readonly listKeys = ['edificio', 'piano', 'zona'] as const;
  readonly suggestions = computed(() => {
    const zones = this.vracu.data().rilievoImpianto?.zone || [];
    const uniq = (list: string[]) => [...new Set(list.map((x) => x.trim()).filter(Boolean))];
    return {
      edificio: uniq([...zones.map((z) => z.edificio), ...this.points().map((p) => p.edificio)]),
      piano: uniq([...zones.map((z) => z.piano), ...this.points().map((p) => p.piano)]),
      zona: uniq([...zones.map((z) => z.nome), ...this.points().map((p) => p.zona)])
    };
  });

  readonly terminalKinds = (Object.keys(TERMINAL_KIND_LABELS) as PointOfUseKind[]).map((value) => ({ value, label: TERMINAL_KIND_LABELS[value] }));
  readonly plantKinds = (Object.keys(PLANT_KIND_LABELS) as FieldPlantKind[]).map((value) => ({ value, label: PLANT_KIND_LABELS[value] }));
  readonly circuits = [
    { value: 'ENTRAMBI', label: 'Calda e fredda' },
    { value: 'ACS', label: 'Solo calda' },
    { value: 'AFS', label: 'Solo fredda' }
  ] as const;
  readonly stagnationOptions = [
    { value: '', label: 'Nessuno' },
    { value: 'limitato_utilizzo', label: 'Poco usato' },
    { value: 'linea_stagionale', label: 'Stagionale' },
    { value: 'ramo_morto', label: 'Ramo morto' }
  ] as const;
  readonly placeFields = [
    { key: 'edificio', label: 'Edificio', hint: 'Corpo A' },
    { key: 'piano', label: 'Piano', hint: 'P1' },
    { key: 'zona', label: 'Zona / reparto', hint: 'Degenza' },
    { key: 'locale', label: 'Locale', hint: 'Camera 104' }
  ] as const;

  label = fieldPointLabel;
  measured = (p: FieldPoint, c: 'ACS' | 'AFS') => this.reading(p, c === 'ACS' ? 'tempAcs' : 'tempAfs');
  reading = (p: FieldPoint, key: FieldReadingKey) => fieldReadings(this.vracu.data(), p)[key];
  stagnation = (p: FieldPoint) => fieldStagnation(this.vracu.data(), p);
  mixer = (p: FieldPoint) => hasMixer(this.vracu.data(), p);
  sample = (p: FieldPoint, c: 'ACS' | 'AFS') => fieldSample(this.vracu.data(), p, c);
  hasSample = (p: FieldPoint, kind: SampleKind) => hasFieldSample(this.vracu.data(), p, kind);
  locked = (p: FieldPoint, kind: SampleKind) => sampleHasResult(this.vracu.data(), p, kind);
  destinations = (p: FieldPoint) => fieldPointDestinations(this.vracu.data(), p);
  findings = (p: FieldPoint) => fieldPointFindings(this.vracu.data(), p);
  terminal = (p: FieldPoint) => isTerminalKind(p.tipo);
  check = (p: FieldPoint) => terminalCheckCode(p.tipo);
  question = (c: FieldConfirmation) => questionText(c.target, c.code);
  sampledCircuits = (p: FieldPoint) => (['ACS', 'AFS'] as const).filter((c) => this.hasSample(p, c));

  text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value.trim();
  }
  kindValue = (e: Event) => this.text(e) as FieldPointKind;
  lineValue = (e: Event) => this.text(e) as FieldStagnation['linea'];
  yesNoValue = (e: Event) => this.text(e) as FieldStagnation['intercettabile'];
  modeValue = (e: Event) => this.text(e) as 'primo_getto' | 'dopo_scorrimento' | '';
  place = (key: 'edificio' | 'piano' | 'zona' | 'locale', e: Event): Partial<FieldPoint> => ({ [key]: this.text(e) });

  /** Il tipo di punto decide da solo il circuito (es. serbatoio AFS): nulla da chiedere. */
  fixedCircuit(p: FieldPoint): boolean {
    return isPlantKind(p.tipo) && circuitsForKind(p.tipo) !== '';
  }

  summary(p: FieldPoint): string {
    const r = fieldReadings(this.vracu.data(), p);
    const parts = [
      r.tempAcs && `ACS ${r.tempAcs} °C`, r.tempAfs && `AFS ${r.tempAfs} °C`, r.tempRitorno && `ritorno ${r.tempRitorno} °C`,
      r.tempAccumulo && `accumulo ${r.tempAccumulo} °C`,
      r.portata && `${r.portata} l/min`, r.disinfettante && `disinfettante ${r.disinfettante} mg/l`,
      this.stagnation(p).condizione && 'ristagno', this.mixer(p) && 'miscelatore',
      ...this.sampledCircuits(p).map((c) => `Legionella ${c}${this.sample(p, c)?.tempPrelievo ? ' prelevata' : ' da prelevare'}`),
      this.hasSample(p, 'PB') && 'piombo'
    ].filter(Boolean);
    return parts.join(' · ') || (p.tipo ? 'Da compilare' : 'Da compilare · tipo da scegliere');
  }

  fields(p: FieldPoint): ReadingField[] {
    if (p.tipo === 'ritorno_ricircolo') return [{ key: 'tempMandata', label: 'T mandata', unit: '°C' }, { key: 'tempRitorno', label: 'T ritorno', unit: '°C' }];
    if (p.tipo === 'fondo_bollitore' || p.tipo === 'serbatoio_afs') return [{ key: 'tempAccumulo', label: p.tipo === 'serbatoio_afs' ? 'T nel punto più caldo' : 'T al fondo', unit: '°C' }];
    const acs = hasCircuit(p, 'ACS');
    const afs = hasCircuit(p, 'AFS');
    return [
      ...(acs ? [{ key: 'tempAcs' as const, label: this.mixer(p) ? 'T ACS a monte' : 'T ACS', unit: '°C' }] : []),
      ...(this.mixer(p) ? [{ key: 'tempMiscelata' as const, label: 'T miscelata', unit: '°C' }] : []),
      ...(afs ? [{ key: 'tempAfs' as const, label: 'T AFS', unit: '°C' }] : []),
      ...(acs || afs ? [
        { key: 'scorrimento' as const, label: 'Scorrimento', unit: 's' },
        { key: 'portata' as const, label: 'Portata', unit: 'l/min' },
        { key: 'portataContemporanea' as const, label: 'Con altri aperti', unit: 'l/min' },
        { key: 'disinfettante' as const, label: 'Disinfettante', unit: 'mg/l' },
        { key: 'ph' as const, label: 'pH', unit: '' }
      ] : [])
    ];
  }

  verdict(key: FieldReadingKey, raw: string): 'good' | 'bad' | '' {
    const p = this.points().find((x) => x.id === this.openId());
    const kind = ({ tempAcs: 'terminale', tempAfs: 'terminale', tempRitorno: 'ricircolo', tempAccumulo: 'accumulo' } as const)[key as string as 'tempAcs'];
    if (!kind) return '';
    const cold = key === 'tempAfs' || (key === 'tempAccumulo' && p?.tipo === 'serbatoio_afs');
    const bad = outOfAlert({ kind, circuit: cold ? 'AFS' : 'ACS', measure: readMeasure(raw) }, this.vracu.alertThresholds());
    return bad === null ? '' : bad ? 'bad' : 'good';
  }

  sampleOptions(p: FieldPoint): { kind: SampleKind; label: string }[] {
    return [
      ...(hasCircuit(p, 'ACS') || this.hasSample(p, 'ACS') ? [{ kind: 'ACS' as const, label: 'Legionella calda' }] : []),
      ...(hasCircuit(p, 'AFS') || this.hasSample(p, 'AFS') ? [{ kind: 'AFS' as const, label: 'Legionella fredda' }] : []),
      ...(hasCircuit(p, 'AFS') || this.hasSample(p, 'PB') ? [{ kind: 'PB' as const, label: 'Piombo' }] : [])
    ];
  }

  /** Punti del piano dello stesso circuito non ancora assegnati a un altro campione. */
  planChoices(c: 'ACS' | 'AFS', current: string | undefined): RecommendedSamplingPoint[] {
    const taken = new Set(this.vracu.data().legionellaRows.map((r) => r.planPointId).filter(Boolean));
    return this.vracu.samplingPlan().puntiConsigliati.filter((pt) => pt.circuito === c && (pt.id === current || (pt.stato === 'programmato' && !taken.has(pt.id))));
  }

  photos(p: FieldPoint): number {
    return (this.vracu.data().photos || []).filter((x) => x.componentLabel.startsWith(`${p.codice} · `)).length;
  }

  toggle(id: string): void {
    this.openId.update((cur) => (cur === id ? '' : id));
  }

  private open(id: string): void {
    this.openId.set(id);
    setTimeout(() => document.getElementById(`campo-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  add(): void {
    let id = '';
    this.vracu.updateFieldSheet((d) => { const r = addFieldPoint(d); id = r.id; return r.data; });
    this.open(id);
  }

  duplicate(p: FieldPoint): void {
    let id = '';
    this.vracu.updateFieldSheet((d) => { const r = duplicateFieldPoint(d, p.id, this.vracu.alertThresholds()); id = r.id; return r.data; });
    this.open(id);
  }

  remove(p: FieldPoint): void {
    const kept = (['ACS', 'AFS', 'PB'] as const).some((k) => this.locked(p, k));
    this.vracu.openConfirmModal({
      title: `Elimina ${p.codice}`,
      message: `Si eliminano il punto «${fieldPointLabel(p)}» e le sue misure nelle sezioni collegate.${kept ? ' I prelievi con referto restano nella pratica.' : ''}`,
      confirmLabel: 'Elimina',
      isDanger: true,
      onConfirm: () => this.vracu.updateFieldSheet((d) => removeFieldPoint(d, p.id))
    });
  }

  update(p: FieldPoint, patch: Partial<FieldPoint>): void {
    this.vracu.updateFieldSheet((d) => updateFieldPoint(d, p.id, patch));
  }

  setCode(p: FieldPoint, event: Event): void {
    this.update(p, { codice: this.text(event) });
    const saved = this.points().find((x) => x.id === p.id)?.codice || '';
    if (saved !== this.text(event)) {
      (event.target as HTMLInputElement).value = saved;
      this.vracu.showSaveNotification('Codice vuoto o già usato da un altro punto: resta quello precedente.', 'warning');
    }
  }

  setReading(p: FieldPoint, key: FieldReadingKey, event: Event): void {
    this.vracu.updateFieldSheet((d) => setFieldReading(d, p.id, key, this.text(event)));
  }

  setMixer(p: FieldPoint, on: boolean): void {
    this.vracu.updateFieldSheet((d) => setFieldMixer(d, p.id, on));
  }

  setStagnation(p: FieldPoint, patch: Partial<FieldStagnation>): void {
    this.vracu.updateFieldSheet((d) => setFieldStagnation(d, p.id, patch));
  }

  setSample(p: FieldPoint, kind: SampleKind, on: boolean): void {
    this.vracu.updateFieldSheet((d) => setFieldSample(d, p.id, kind, on, this.vracu.alertThresholds()));
  }

  patchSample(p: FieldPoint, c: 'ACS' | 'AFS', patch: Parameters<typeof patchFieldSample>[3]): void {
    this.vracu.updateFieldSheet((d) => patchFieldSample(d, p.id, c, patch));
  }

  confirm(items: FieldConfirmation[]): void {
    this.vracu.updateFieldSheet((d) => applyFieldConfirmations(d, items));
    this.vracu.showSaveNotification(`Confermate come «Sì»: ${items.map((c) => c.code).join(', ')}.`);
  }

  importPlan(): void {
    let added = 0;
    this.vracu.updateFieldSheet((d) => { const r = importPlanPoints(d, this.vracu.samplingPlan(), this.vracu.alertThresholds()); added = r.added; return r.data; });
    this.vracu.showSaveNotification(`${added} punti del piano pronti nella scheda: indica dove si trovano e misura.`);
  }

  importSection8(): void {
    let added = 0;
    this.vracu.updateFieldSheet((d) => { const r = importSection8Points(d); added = r.added; return r.data; });
    this.vracu.showSaveNotification(`${added} punti ripresi dalla Sez. 8. Le misure restano dov’erano.`);
  }

  addPhoto(p: FieldPoint, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) void this.vracu.processImageUpload(file, isPlantKind(p.tipo) ? 'sez7_B' : 'sez7_D', `${p.codice} · ${fieldPointLabel(p)}`);
    input.value = '';
  }
}

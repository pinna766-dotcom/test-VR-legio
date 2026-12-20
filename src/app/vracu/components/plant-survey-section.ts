import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { buildNetworkDiagram, DIAGRAM_DISCLAIMER, svgDataUrl } from '../vracu.network-diagram';
import type { FourState } from '../vracu.types';
import {
  BASIS_LABELS,
  createEmptyPlantSurvey,
  createSurveyColumn,
  createSurveyConnection,
  createSurveyZone,
  NETWORK_LABELS,
  newSurveyId,
  POINT_OF_USE_LABELS,
  totalPointsOfUse,
  zoneLabel,
  type ConnectionNetwork,
  type PlantSurvey,
  type PointOfUseKind,
  type SurveyColumn,
  type SurveyConnection,
  type SurveyDelivery,
  type SurveyZone
} from '../vracu.plant-survey';

interface LinkableReading {
  id: string;
  label: string;
}

/**
 * Sez. 3.5 · Rilievo della rete. Editor a elenco (non a disegno) di consegna, colonne,
 * zone con punti d'uso e connessioni con altre reti. Alimenta il capitolo 5 e lo schema funzionale.
 */
@Component({
  selector: 'app-plant-survey-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-5 text-xs">
      <div>
        <div class="font-bold text-slate-900 text-sm">3.5 · Rilievo della rete</div>
        <p class="text-stone-500 max-w-3xl">
          Dove si trova ogni parte della rete e che cosa alimenta (ISTISAN 22/32 § 5.4.2). Tutto facoltativo: ciò che compili
          entra nel capitolo 5 della relazione e nella descrizione della rete; ciò che lasci vuoto non viene supposto.
        </p>
      </div>

      <!-- Base del rilievo -->
      <fieldset class="space-y-1.5">
        <legend class="font-semibold text-stone-700">Base del rilievo</legend>
        <div class="flex flex-wrap gap-x-4 gap-y-1">
          @for (b of basisOptions; track b.value) {
            <label class="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" name="survey-basis" [checked]="survey().baseRilievo === b.value" (change)="patch({ baseRilievo: b.value })" />
              <span>{{ b.label }}</span>
            </label>
          }
        </div>
      </fieldset>

      <!-- Punto di consegna -->
      <div class="p-3 rounded-xl border border-stone-200 bg-stone-50 space-y-2">
        <div class="font-semibold text-stone-800">Punto di consegna</div>
        <div class="grid sm:grid-cols-2 gap-2">
          <label class="space-y-0.5 sm:col-span-2 block">
            <span class="text-stone-600">Ubicazione</span>
            <input type="text" [value]="survey().consegna.ubicazione" (input)="patchDelivery({ ubicazione: value($event) })"
                   placeholder="Es. pozzetto esterno lato strada, vano contatori interrato"
                   class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg" />
          </label>
          @for (f of deliveryFlags; track f.key) {
            <label class="space-y-0.5 block">
              <span class="text-stone-600">{{ f.label }}</span>
              <select (change)="patchDeliveryFlag(f.key, fourValue($event))"
                      class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg">
                @for (o of fourOptions; track o.value) { <option [value]="o.value" [selected]="o.value === survey().consegna[f.key]">{{ o.label }}</option> }
              </select>
            </label>
          }
          <label class="space-y-0.5 sm:col-span-2 block">
            <span class="text-stone-600">Note (trattamenti in ingresso, by-pass, stato delle tubazioni)</span>
            <input type="text" [value]="survey().consegna.note" (input)="patchDelivery({ note: value($event) })"
                   class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg" />
          </label>
        </div>
      </div>

      <!-- Colonne -->
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-semibold text-stone-800">Colonne montanti</div>
            <span class="text-stone-500">Per l’ACS indica la centrale che la alimenta e, se c’è, la riga di Sez. 8 con le temperature di mandata e ritorno.</span>
          </div>
          <div class="flex gap-2">
            <button type="button" (click)="addColumn('AFS')" class="px-2.5 py-1.5 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg font-semibold cursor-pointer flex items-center gap-1">
              <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon> Colonna AFS
            </button>
            <button type="button" (click)="addColumn('ACS')" class="px-2.5 py-1.5 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg font-semibold cursor-pointer flex items-center gap-1">
              <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon> Colonna ACS
            </button>
          </div>
        </div>
        @for (col of survey().colonne; track col.id) {
          <div class="p-2.5 rounded-xl border border-stone-200 grid sm:grid-cols-6 gap-2 items-end">
            <label class="block space-y-0.5">
              <span class="text-stone-600">Codice</span>
              <input type="text" [value]="col.codice" (input)="patchColumn(col.id, { codice: value($event) })" placeholder="C1"
                     class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" />
            </label>
            <label class="block space-y-0.5">
              <span class="text-stone-600">Linea</span>
              <select (change)="patchColumn(col.id, { linea: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                <option value="AFS" [selected]="col.linea === 'AFS'">AFS</option>
                <option value="ACS" [selected]="col.linea === 'ACS'">ACS</option>
              </select>
            </label>
            @if (col.linea === 'ACS') {
              <label class="block space-y-0.5">
                <span class="text-stone-600">Ricircolata</span>
                <select (change)="patchColumn(col.id, { ricircolata: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                  @for (o of fourOptions; track o.value) { <option [value]="o.value" [selected]="o.value === col.ricircolata">{{ o.label }}</option> }
                </select>
              </label>
              <label class="block space-y-0.5">
                <span class="text-stone-600">Centrale ACS</span>
                <select (change)="patchColumn(col.id, { generatoreId: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                  <option value="" [selected]="col.generatoreId === ''">—</option>
                  @for (g of generators(); track g.id) { <option [value]="g.id" [selected]="g.id === col.generatoreId">{{ g.label }}</option> }
                </select>
              </label>
            } @else {
              <div class="sm:col-span-2 text-stone-400 pb-2">Alimentata dalla rete AFS</div>
            }
            <label class="block space-y-0.5">
              <span class="text-stone-600">Edificio</span>
              <input type="text" [value]="col.edificio" (input)="patchColumn(col.id, { edificio: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" />
            </label>
            <label class="block space-y-0.5">
              <span class="text-stone-600">Piani serviti</span>
              <input type="text" [value]="col.pianiServiti" (input)="patchColumn(col.id, { pianiServiti: value($event) })" placeholder="PT-3" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" />
            </label>
            @if (col.linea === 'ACS') {
              <label class="block space-y-0.5 sm:col-span-2">
                <span class="text-stone-600">Temperature di ricircolo (Sez. 8)</span>
                <select (change)="patchColumn(col.id, { ricircoloRowId: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                  <option value="" [selected]="col.ricircoloRowId === ''">—</option>
                  @for (r of recirculationRows(); track r.id) { <option [value]="r.id" [selected]="r.id === col.ricircoloRowId">{{ r.label }}</option> }
                </select>
              </label>
            }
            <label class="block space-y-0.5" [class.sm:col-span-3]="col.linea === 'ACS'" [class.sm:col-span-5]="col.linea !== 'ACS'">
              <span class="text-stone-600">Note</span>
              <input type="text" [value]="col.note" (input)="patchColumn(col.id, { note: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" />
            </label>
            <button type="button" (click)="removeColumn(col.id)" class="px-2 py-1.5 text-red-700 hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer" title="Elimina colonna">
              <mat-icon class="text-sm! w-4! h-4! leading-none!">delete</mat-icon>
            </button>
          </div>
        }
      </div>

      <!-- Zone -->
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-semibold text-stone-800">Zone servite e punti d’uso</div>
            <span class="text-stone-500">Una zona per piano o reparto. Per i piani uguali usa “Duplica”.</span>
          </div>
          <button type="button" (click)="addZone()" class="px-2.5 py-1.5 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg font-semibold cursor-pointer flex items-center gap-1">
            <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon> Zona
          </button>
        </div>
        @for (z of survey().zone; track z.id) {
          <div class="p-3 rounded-xl border border-stone-200 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-semibold text-stone-800">{{ zoneName(z) }} · {{ total(z) }} punti d’uso</span>
              <div class="flex gap-1.5">
                <button type="button" (click)="duplicateZone(z.id)" class="px-2 py-1 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg cursor-pointer flex items-center gap-1">
                  <mat-icon class="text-sm! w-4! h-4! leading-none!">content_copy</mat-icon> Duplica
                </button>
                <button type="button" (click)="removeZone(z.id)" class="px-2 py-1 text-red-700 hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer" title="Elimina zona">
                  <mat-icon class="text-sm! w-4! h-4! leading-none!">delete</mat-icon>
                </button>
              </div>
            </div>
            <div class="grid sm:grid-cols-4 gap-2">
              <label class="block space-y-0.5"><span class="text-stone-600">Edificio</span>
                <input type="text" [value]="z.edificio" (input)="patchZone(z.id, { edificio: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" /></label>
              <label class="block space-y-0.5"><span class="text-stone-600">Piano</span>
                <input type="text" [value]="z.piano" (input)="patchZone(z.id, { piano: value($event) })" placeholder="P1" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" /></label>
              <label class="block space-y-0.5"><span class="text-stone-600">Zona / reparto</span>
                <input type="text" [value]="z.nome" (input)="patchZone(z.id, { nome: value($event) })" placeholder="Degenza" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" /></label>
              <label class="block space-y-0.5"><span class="text-stone-600">Uso</span>
                <select (change)="patchZone(z.id, { uso: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                  <option value="" [selected]="z.uso === ''">—</option>
                  <option value="continuo" [selected]="z.uso === 'continuo'">Continuo</option>
                  <option value="intermittente" [selected]="z.uso === 'intermittente'">Intermittente</option>
                  <option value="stagionale" [selected]="z.uso === 'stagionale'">Stagionale</option>
                </select></label>
            </div>
            <label class="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" [checked]="z.utenzaFragile" (change)="patchZone(z.id, { utenzaFragile: checked($event) })" />
              <span>Utenza fragile (anziani, immunodepressi, neonati)</span>
            </label>
            @if (survey().colonne.length) {
              <div class="space-y-1">
                <span class="text-stone-600">Colonne che servono la zona</span>
                <div class="flex flex-wrap gap-x-3 gap-y-1">
                  @for (col of survey().colonne; track col.id) {
                    <label class="inline-flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" [checked]="z.colonneIds.includes(col.id)" (change)="toggleZoneList(z.id, 'colonneIds', col.id, checked($event))" />
                      <span>{{ col.codice || 'senza codice' }} ({{ col.linea }})</span>
                    </label>
                  }
                </div>
              </div>
            }
            <div class="space-y-1">
              <span class="text-stone-600">Punti d’uso (numero)</span>
              <div class="grid grid-cols-2 sm:grid-cols-6 gap-2">
                @for (k of pointKinds; track k.key) {
                  <label class="block space-y-0.5">
                    <span class="text-[10px] text-stone-500">{{ k.label }}</span>
                    <input type="number" min="0" inputmode="numeric" [value]="z.puntiUso[k.key] || ''" (input)="setPoints(z.id, k.key, value($event))"
                           class="w-full px-2 py-1 border border-stone-300 rounded-lg" />
                  </label>
                }
              </div>
            </div>
            <div class="grid sm:grid-cols-2 gap-2">
              <label class="block space-y-0.5"><span class="text-stone-600">Rompigetto installati</span>
                <select (change)="patchZone(z.id, { rompigetto: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                  @for (o of fourOptions; track o.value) { <option [value]="o.value" [selected]="o.value === z.rompigetto">{{ o.label }}</option> }
                </select></label>
              <label class="block space-y-0.5"><span class="text-stone-600">Filtri al punto d’uso</span>
                <select (change)="patchZone(z.id, { filtriPuntoUso: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                  @for (o of fourOptions; track o.value) { <option [value]="o.value" [selected]="o.value === z.filtriPuntoUso">{{ o.label }}</option> }
                </select></label>
            </div>
            @if (readings().length) {
              <div class="space-y-1">
                <span class="text-stone-600">Misure e dispositivi in questa zona (Sez. 8 e miscelatori)</span>
                <div class="flex flex-wrap gap-x-3 gap-y-1">
                  @for (r of readings(); track r.id) {
                    <label class="inline-flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" [checked]="z.rilieviIds.includes(r.id)" (change)="toggleZoneList(z.id, 'rilieviIds', r.id, checked($event))" />
                      <span>{{ r.label }}</span>
                    </label>
                  }
                </div>
              </div>
            }
            <label class="block space-y-0.5"><span class="text-stone-600">Note</span>
              <input type="text" [value]="z.note" (input)="patchZone(z.id, { note: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" /></label>
          </div>
        }
      </div>

      <!-- Connessioni -->
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-semibold text-stone-800">Connessioni con altre reti</div>
            <span class="text-stone-500">Antincendio, acque piovane, irrigazione, impianti tecnici: con o senza dispositivo antiriflusso (DM 25/2012, UNI EN 1717).</span>
          </div>
          <button type="button" (click)="addConnection()" class="px-2.5 py-1.5 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg font-semibold cursor-pointer flex items-center gap-1">
            <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon> Connessione
          </button>
        </div>
        @for (x of survey().connessioni; track x.id) {
          <div class="p-2.5 rounded-xl border border-stone-200 grid sm:grid-cols-6 gap-2 items-end">
            <label class="block space-y-0.5 sm:col-span-2"><span class="text-stone-600">Rete</span>
              <select (change)="patchConnection(x.id, { rete: networkValue($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                @for (n of networks; track n.value) { <option [value]="n.value" [selected]="n.value === x.rete">{{ n.label }}</option> }
              </select></label>
            <label class="block space-y-0.5 sm:col-span-2"><span class="text-stone-600">Descrizione</span>
              <input type="text" [value]="x.descrizione" (input)="patchConnection(x.id, { descrizione: value($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" /></label>
            <label class="block space-y-0.5"><span class="text-stone-600">Antiriflusso</span>
              <select (change)="patchConnection(x.id, { antiriflusso: fourValue($event) })" class="w-full px-2 py-1.5 border border-stone-300 rounded-lg bg-white">
                @for (o of fourOptions; track o.value) { <option [value]="o.value" [selected]="o.value === x.antiriflusso">{{ o.label }}</option> }
              </select></label>
            <button type="button" (click)="removeConnection(x.id)" class="px-2 py-1.5 text-red-700 hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer" title="Elimina connessione">
              <mat-icon class="text-sm! w-4! h-4! leading-none!">delete</mat-icon>
            </button>
          </div>
        }
      </div>

      <!-- Schema funzionale generato -->
      @if (diagram(); as d) {
        <details class="rounded-xl border border-stone-200" open>
          <summary class="px-3 py-2 font-semibold text-stone-800 cursor-pointer">Schema funzionale generato (va nel § 5.1 della relazione)</summary>
          <div class="p-3 space-y-2 overflow-x-auto">
            <img [src]="d.url" alt="Schema funzionale della rete" class="w-full h-auto min-w-[700px]" />
            <p class="text-stone-500">{{ disclaimer }}</p>
            @if (d.findings.length) {
              <p class="text-red-700">Evidenziati in rosso: {{ d.findings.join('; ') }}.</p>
            }
          </div>
        </details>
      }
    </div>
  `
})
export class PlantSurveySection {
  private readonly vracu = inject(VracuService);

  readonly survey = computed<PlantSurvey>(() => this.vracu.data().rilievoImpianto ?? createEmptyPlantSurvey());

  readonly diagram = computed(() => {
    const d = buildNetworkDiagram(this.vracu.data());
    return d ? { url: svgDataUrl(d.svg), width: d.width, findings: d.findings } : null;
  });

  readonly generators = computed(() =>
    (this.vracu.data().hotWater.compartiGeneratori || []).map((g) => ({
      id: g.id,
      label: [g.compartoEdificio, g.generatore].filter(Boolean).join(' · ') || 'Generatore senza nome'
    }))
  );

  readonly recirculationRows = computed<LinkableReading[]>(() =>
    (this.vracu.data().ricircoloRows || []).map((r) => ({ id: r.id, label: r.colonnaMontante || 'Colonna senza nome' }))
  );

  readonly readings = computed<LinkableReading[]>(() => {
    const d = this.vracu.data();
    return [
      ...(d.temperatureRows || []).filter((r) => r.puntoControllo).map((r) => ({ id: r.id, label: `T · ${r.puntoControllo}` })),
      ...(d.ramiMortiRows || []).filter((r) => r.ubicazione).map((r) => ({ id: r.id, label: `Ristagno · ${r.ubicazione}` })),
      ...(d.tmvAudit?.devices || []).filter((r) => r.ubicazione).map((r) => ({ id: r.id, label: `TMV · ${r.ubicazione}` }))
    ];
  });

  readonly basisOptions = (Object.keys(BASIS_LABELS) as (keyof typeof BASIS_LABELS)[]).map((value) => ({ value, label: BASIS_LABELS[value] }));
  readonly fourOptions: { value: FourState; label: string }[] = [
    { value: '', label: '—' },
    { value: 'SI', label: 'Sì' },
    { value: 'NO', label: 'No' },
    { value: 'NON_VERIFICATO', label: 'Non verificato' },
    { value: 'NA', label: 'N.A.' }
  ];
  readonly deliveryFlags: { key: 'contatore' | 'valvolaNonRitorno' | 'pressurizzazione'; label: string }[] = [
    { key: 'contatore', label: 'Contatore presente e leggibile' },
    { key: 'valvolaNonRitorno', label: 'Valvola di non ritorno' },
    { key: 'pressurizzazione', label: 'Gruppo di pressurizzazione / autoclave' }
  ];
  readonly pointKinds = (Object.keys(POINT_OF_USE_LABELS) as PointOfUseKind[]).map((key) => ({ key, label: POINT_OF_USE_LABELS[key] }));
  readonly networks = (Object.keys(NETWORK_LABELS) as ConnectionNetwork[]).map((value) => ({ value, label: NETWORK_LABELS[value] }));

  readonly disclaimer = DIAGRAM_DISCLAIMER;
  zoneName = zoneLabel;
  total = totalPointsOfUse;

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  fourValue(event: Event): FourState {
    return this.value(event) as FourState;
  }

  networkValue(event: Event): ConnectionNetwork {
    return this.value(event) as ConnectionNetwork;
  }

  private update(updater: (s: PlantSurvey) => PlantSurvey): void {
    this.vracu.data.update((d) => ({ ...d, rilievoImpianto: updater(d.rilievoImpianto ?? createEmptyPlantSurvey()) }));
  }

  patch(changes: Partial<PlantSurvey>): void {
    this.update((s) => ({ ...s, ...changes }));
  }

  patchDelivery(changes: Partial<Record<keyof SurveyDelivery, string>>): void {
    this.update((s) => ({ ...s, consegna: { ...s.consegna, ...(changes as Partial<SurveyDelivery>) } }));
  }

  patchDeliveryFlag(key: 'contatore' | 'valvolaNonRitorno' | 'pressurizzazione', v: FourState): void {
    this.update((s) => ({ ...s, consegna: { ...s.consegna, [key]: v } }));
  }

  addColumn(linea: SurveyColumn['linea']): void {
    this.update((s) => ({ ...s, colonne: [...s.colonne, createSurveyColumn(linea)] }));
  }

  patchColumn(id: string, changes: Partial<Record<keyof SurveyColumn, string>>): void {
    this.update((s) => ({ ...s, colonne: s.colonne.map((c) => (c.id === id ? { ...c, ...(changes as Partial<SurveyColumn>) } : c)) }));
  }

  removeColumn(id: string): void {
    this.update((s) => ({
      ...s,
      colonne: s.colonne.filter((c) => c.id !== id),
      zone: s.zone.map((z) => ({ ...z, colonneIds: z.colonneIds.filter((x) => x !== id) }))
    }));
  }

  addZone(): void {
    this.update((s) => ({ ...s, zone: [...s.zone, createSurveyZone()] }));
  }

  duplicateZone(id: string): void {
    this.update((s) => {
      const index = s.zone.findIndex((z) => z.id === id);
      if (index < 0) return s;
      const copy: SurveyZone = { ...s.zone[index], id: newSurveyId('zona'), piano: '', puntiUso: { ...s.zone[index].puntiUso }, colonneIds: [...s.zone[index].colonneIds], rilieviIds: [] };
      return { ...s, zone: [...s.zone.slice(0, index + 1), copy, ...s.zone.slice(index + 1)] };
    });
  }

  patchZone(id: string, changes: Partial<Record<keyof SurveyZone, string | boolean>>): void {
    this.update((s) => ({ ...s, zone: s.zone.map((z) => (z.id === id ? { ...z, ...(changes as Partial<SurveyZone>) } : z)) }));
  }

  setPoints(id: string, kind: PointOfUseKind, raw: string): void {
    const n = Math.max(0, Math.floor(Number(raw)));
    this.update((s) => ({
      ...s,
      zone: s.zone.map((z) => {
        if (z.id !== id) return z;
        const puntiUso = { ...z.puntiUso };
        if (Number.isFinite(n) && n > 0) puntiUso[kind] = n;
        else delete puntiUso[kind];
        return { ...z, puntiUso };
      })
    }));
  }

  toggleZoneList(id: string, key: 'colonneIds' | 'rilieviIds', value: string, on: boolean): void {
    this.update((s) => ({
      ...s,
      zone: s.zone.map((z) => {
        if (z.id !== id) return z;
        const list = z[key].filter((x) => x !== value);
        return { ...z, [key]: on ? [...list, value] : list };
      })
    }));
  }

  removeZone(id: string): void {
    this.update((s) => ({ ...s, zone: s.zone.filter((z) => z.id !== id) }));
  }

  addConnection(): void {
    this.update((s) => ({ ...s, connessioni: [...s.connessioni, createSurveyConnection()] }));
  }

  patchConnection(id: string, changes: Partial<SurveyConnection>): void {
    this.update((s) => ({ ...s, connessioni: s.connessioni.map((x) => (x.id === id ? { ...x, ...changes } : x)) }));
  }

  removeConnection(id: string): void {
    this.update((s) => ({ ...s, connessioni: s.connessioni.filter((x) => x.id !== id) }));
  }
}

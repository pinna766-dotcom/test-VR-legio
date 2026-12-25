import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { hasTypedResults, LAB_OUTCOMES, moveResultsToReports, resultsInReports, type LabReportsOutcome } from '../vracu.lab-reports';
import { VracuService } from '../vracu.service';
import { LabImportSection } from './lab-import-section';

/** Sez. 8.8 · i risultati restano nei referti allegati; la trascrizione nell'app è una scelta. */
@Component({
  selector: 'app-lab-reports-section',
  imports: [LabImportSection],
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div id="lab-reports" class="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-3">
      @if (attached()) {
        <div>
          <p class="m-0 text-sm font-bold text-slate-900">Risultati nei referti allegati</p>
          <p class="m-0 mt-1 text-slate-700">Non devi trascrivere i valori: la relazione rimanda ai referti del laboratorio, che alleghi al documento.</p>
        </div>
        <label class="block font-semibold text-slate-800">Esito dei referti (facoltativo)
          <select id="lab-reports-outcome" [value]="outcome()" (change)="setOutcome($any($event.target).value)"
                  class="mt-1 block w-full max-w-md rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-normal">
            <option value="" [selected]="!outcome()">Non indicato</option>
            @for (o of outcomes; track o.value) {
              <option [value]="o.value" [selected]="outcome() === o.value">{{ o.label }}</option>
            }
          </select>
        </label>
        @if (!outcome()) {
          <p class="m-0 text-slate-600">Se un referto riporta un superamento, indicalo qui: l’app propone le azioni correttive. Senza indicazione, la relazione dichiara che il giudizio sul rischio non tiene conto delle analisi.</p>
        }
        <button type="button" class="rounded border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800" (click)="typeResults()">Trascrivi i risultati nell’app</button>
      } @else {
        <p class="m-0 text-slate-700">I risultati sono trascritti nell’app e compaiono nella relazione.</p>
        @if (confirming()) {
          <div role="alert" class="space-y-2 rounded border border-amber-300 bg-amber-50 p-3 text-amber-950">
            <p class="m-0">I risultati di Legionella e piombo già inseriti vengono tolti dalla pratica. Punti e date di prelievo restano.</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="rounded bg-slate-800 px-3 py-2 font-bold text-white" (click)="useReports()">Togli i risultati</button>
              <button type="button" class="rounded border border-slate-300 bg-white px-3 py-2 font-semibold" (click)="confirming.set(false)">Annulla</button>
            </div>
          </div>
        } @else {
          <button type="button" class="rounded border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800" (click)="askReports()">Usa solo i referti allegati</button>
        }
        <app-lab-import-section />
      }
    </div>
  `
})
export class LabReportsSection {
  private readonly service = inject(VracuService);
  readonly outcomes = LAB_OUTCOMES;
  readonly confirming = signal(false);
  readonly attached = computed(() => resultsInReports(this.service.data()));
  readonly outcome = computed(() => this.service.data().legionellaHeader.esitoReferti ?? '');

  setOutcome(value: LabReportsOutcome | ''): void {
    this.service.setData((d) => {
      const legionellaHeader = { ...d.legionellaHeader };
      if (value) legionellaHeader.esitoReferti = value;
      else delete legionellaHeader.esitoReferti;
      return { ...d, legionellaHeader };
    });
  }

  typeResults(): void {
    this.confirming.set(false);
    this.service.setData((d) => ({ ...d, legionellaHeader: { ...d.legionellaHeader, risultatiInApp: true } }));
  }

  askReports(): void {
    if (hasTypedResults(this.service.data())) this.confirming.set(true);
    else this.useReports();
  }

  useReports(): void {
    this.confirming.set(false);
    this.service.setData(moveResultsToReports);
  }
}

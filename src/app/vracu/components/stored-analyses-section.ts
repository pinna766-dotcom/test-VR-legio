import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { removeStoredAnalyses, storedAnalyses } from '../vracu.lab-reports';
import { VracuService } from '../vracu.service';

/** Solo per le pratiche che contengono analisi inserite quando esisteva la Sez. 8.8: si leggono o si tolgono, non si compilano. */
@Component({
  selector: 'app-stored-analyses-section',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (stored(); as s) {
      <div id="sec-8-legionella" tabindex="-1" class="rounded-xl border border-amber-300 bg-amber-50/60 p-4 text-xs space-y-3">
        <div>
          <h3 class="m-0 text-sm font-bold text-slate-900">Analisi registrate in precedenza</h3>
          <p class="m-0 mt-1 text-slate-700">La relazione usa ancora questi dati. Se i risultati sono nei referti allegati, puoi toglierli dalla pratica.</p>
        </div>
        @if (s.laboratory) { <p class="m-0 text-slate-700">Laboratorio e consegna: {{ s.laboratory }}</p> }
        <ul class="m-0 list-none divide-y divide-amber-200 p-0">
          @for (r of s.legionella; track r.id) {
            <li [id]="'cross-punto-' + r.id" tabindex="-1" class="py-1.5">
              <strong>{{ r.puntoPrelievo.trim() || 'Punto da identificare' }}</strong> · Legionella {{ r.circuito }}{{ r.tempPrelievo.trim() ? ' · ' + r.tempPrelievo + ' °C' : '' }} · {{ r.valoreRilevato?.trim() || 'nessun risultato' }}
            </li>
          }
          @for (r of s.lead; track r.id) {
            <li class="py-1.5"><strong>{{ r.puntoPrelievo.trim() || 'Punto da identificare' }}</strong> · Piombo · {{ r.valoreRilevatoUgL.trim() ? r.valoreRilevatoUgL + ' µg/L' : 'nessun risultato' }}</li>
          }
        </ul>
        @if (confirming()) {
          <div role="alert" class="space-y-2 rounded border border-amber-400 bg-white p-3 text-amber-950">
            <p class="m-0">Un superamento registrato qui smette di contare nella valutazione. Prima di togliere i dati l’app salva una copia della pratica tra le versioni precedenti.</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="rounded bg-slate-800 px-3 py-2 font-bold text-white" (click)="remove()">Togli le analisi</button>
              <button type="button" class="rounded border border-slate-300 bg-white px-3 py-2 font-semibold" (click)="confirming.set(false)">Annulla</button>
            </div>
          </div>
        } @else {
          <button type="button" class="rounded border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800" (click)="confirming.set(true)">Togli dalla pratica</button>
        }
      </div>
    }
  `
})
export class StoredAnalysesSection {
  private readonly service = inject(VracuService);
  readonly confirming = signal(false);
  readonly stored = computed(() => storedAnalyses(this.service.data()));

  remove(): void {
    this.confirming.set(false);
    this.service.createSnapshot('manuale', this.service.data());
    this.service.setData(removeStoredAnalyses);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { resultsInReports } from '../vracu.lab-reports';
import { VracuService } from '../vracu.service';
import {
  chooseSamplingHistory, editSamplingNote, previousSamples, SAMPLING_CHOICES, samplingHistory, samplingHistoryNote
} from '../vracu.sampling-history';
import type { SamplingReports } from '../vracu.types';

/** Sez. 2 · campionamenti precedenti: tre risposte, ciascuna con la sua nota per la relazione. */
@Component({
  selector: 'app-sampling-history-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset id="field-structure-campionamenti" tabindex="-1" class="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
      <legend class="float-left w-full mb-2 font-semibold text-stone-700">Campionamenti precedenti per la ricerca di Legionella spp.:</legend>
      <div class="clear-both flex flex-col gap-1">
        @for (c of choices; track c.value) {
          <label class="flex items-center gap-2 py-1.5 cursor-pointer">
            <input type="radio" name="campionamentiEffettuati" [value]="c.value" [checked]="history() === c.value" (change)="choose(c.value)" />
            <span>{{ c.label }}</span>
          </label>
        }
        @if (history() === 'na') {
          <label class="flex items-center gap-2 py-1.5">
            <input type="radio" name="campionamentiEffettuati" value="na" checked />
            <span>N.A. (risposta salvata in precedenza)</span>
          </label>
          <input type="text" aria-label="Motivazione N.A. campionamenti" [value]="naMotivo()" (input)="setNaMotivo(value($event))"
                 placeholder="Motivazione N.A. campionamenti microbiologici..." class="w-full px-2.5 py-1 bg-amber-50 border border-amber-300 rounded text-xs" />
        }
        <label class="flex items-center gap-2 py-1.5 cursor-pointer text-slate-600">
          <input type="radio" name="campionamentiEffettuati" value="non_verificato" [checked]="history() === 'non_verificato'" (change)="choose('non_verificato')" />
          <span>Non verificato</span>
        </label>
      </div>
      @if (history() === 'da_precisare') {
        <p role="status" class="p-2 rounded bg-amber-50 border border-amber-300 text-amber-900">
          Questa pratica riporta solo «Sì». Indica se i referti sono stati visionati oppure no.
        </p>
      }
      @if (note()) {
        <label class="block space-y-1">
          <span class="text-stone-600">Nota per la relazione (modificabile; se la svuoti torna il testo standard)</span>
          <textarea id="sampling-history-note" rows="4" [value]="note()" (change)="edit($any($event.target))"
                    class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg"></textarea>
        </label>
      }
      @if (history() === 'visionati') {
        <p class="text-stone-600">{{ inReports() ? 'Allega i referti alla relazione: i risultati non vanno trascritti.' : 'Inserisci in Sez. 8.8 punti, date di prelievo e risultati dei referti.' }}</p>
      } @else if (previous() && (history() === 'mai' || history() === 'non_disponibili')) {
        <p role="status" class="p-2 rounded bg-amber-50 border border-amber-300 text-amber-900">
          In Sez. 8.8 ci sono campioni ({{ previous() }}) non riferiti a questa valutazione: senza referti non vanno usati.
          Se li hai prelevati tu, indica in Sez. 8.8 la data di prelievo.
        </p>
      }
    </fieldset>
  `
})
export class SamplingHistorySection {
  private readonly service = inject(VracuService);
  readonly choices = SAMPLING_CHOICES;
  readonly history = computed(() => samplingHistory(this.service.data()));
  readonly inReports = computed(() => resultsInReports(this.service.data()));
  readonly note = computed(() => samplingHistoryNote(this.service.data()));
  readonly previous = computed(() => previousSamples(this.service.data()).length);
  readonly naMotivo = computed(() => this.service.data().naMotivi?.['campionamentiEffettuati'] ?? '');

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  choose(choice: SamplingReports | 'mai' | 'non_verificato'): void {
    this.service.updateSamplingHistory((d) => chooseSamplingHistory(d, choice));
  }

  edit(field: HTMLTextAreaElement): void {
    this.service.updateSamplingHistory((d) => editSamplingNote(d, field.value));
    field.value = this.note();
  }

  setNaMotivo(text: string): void {
    this.service.updateNaMotivo('campionamentiEffettuati', text);
  }
}

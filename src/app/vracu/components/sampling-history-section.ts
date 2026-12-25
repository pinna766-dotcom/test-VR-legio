import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { VracuService } from '../vracu.service';
import {
  chooseSamplingHistory, editSamplingNote, previousSamples, SAMPLING_CHOICES, samplingHistory, samplingHistoryNote
} from '../vracu.sampling-history';
import { reportsAttached } from '../vracu.lab-reports';
import type { SamplingReports } from '../vracu.types';

/** Sez. 2 · stato dei referti: tre risposte, ciascuna con la sua nota per la relazione. */
@Component({
  selector: 'app-sampling-history-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset id="field-structure-campionamenti" tabindex="-1" class="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
      <legend class="float-left w-full mb-2 font-semibold text-stone-700">Referti delle analisi per la ricerca di Legionella spp.:</legend>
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
          Questa pratica riporta solo «Sì». Indica se i referti sono disponibili oppure no.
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
        <p class="text-stone-600">Allega i referti alla relazione: i risultati non vanno trascritti.</p>
        @if (askExceedance()) {
          <fieldset id="field-structure-superamenti" tabindex="-1" class="p-3 rounded-lg border bg-white space-y-1" [class.border-amber-400]="!exceedance()" [class.border-stone-300]="exceedance()">
            <legend class="float-left w-full font-semibold text-stone-700">Superamenti nei referti:</legend>
            <p id="superamenti-help" class="clear-both text-stone-600">Rispondi Sì se anche un solo campione supera 100 UFC/L, oppure il valore più basso previsto per i reparti a rischio.</p>
            <div class="flex gap-6">
              @for (x of [['SI', 'Sì'], ['NO', 'No']]; track x[0]) {
                <label class="flex items-center gap-2 py-2 cursor-pointer">
                  <input type="radio" name="superamentiReferti" aria-describedby="superamenti-help" [value]="x[0]" [checked]="exceedance() === x[0]" (change)="setExceedance(x[0])" />
                  <span>{{ x[1] }}</span>
                </label>
              }
            </div>
            @if (exceedance() === 'SI') {
              <label class="block space-y-1">
                <span class="text-stone-600">Valore e punto di prelievo (facoltativo, compare nella relazione)</span>
                <input type="text" [value]="exceedanceNote()" (change)="setExceedanceNote(value($event))" placeholder="es. 1.200 UFC/L, doccia camera 12"
                       class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg" />
              </label>
              <p class="text-stone-600">Il superamento è una criticità: serve un’azione correttiva nella sezione Azioni Correttive, altrimenti la relazione resta in bozza.</p>
            } @else if (!exceedance()) {
              <p class="text-amber-900">Senza risposta la relazione resta in bozza.</p>
            }
          </fieldset>
        }
      } @else if (previous() && (history() === 'mai' || history() === 'non_disponibili')) {
        <p role="status" class="p-2 rounded bg-amber-50 border border-amber-300 text-amber-900">
          La pratica contiene analisi registrate in precedenza ({{ previous() }}): senza referti non vanno usate. Puoi toglierle in Sez. 8.
        </p>
      }
    </fieldset>
  `
})
export class SamplingHistorySection {
  private readonly service = inject(VracuService);
  readonly choices = SAMPLING_CHOICES;
  readonly history = computed(() => samplingHistory(this.service.data()));
  readonly note = computed(() => samplingHistoryNote(this.service.data()));
  readonly previous = computed(() => previousSamples(this.service.data()).length);
  readonly askExceedance = computed(() => reportsAttached(this.service.data()));
  readonly exceedance = computed(() => this.service.data().structure.superamentiReferti);
  readonly exceedanceNote = computed(() => this.service.data().structure.superamentiRefertiNota ?? '');
  readonly naMotivo = computed(() => this.service.data().naMotivi?.['campionamentiEffettuati'] ?? '');

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  choose(choice: SamplingReports | 'mai' | 'non_verificato'): void {
    this.service.updateSamplingHistory((d) => chooseSamplingHistory(d, choice));
  }

  setExceedance(answer: string): void {
    this.service.updateSamplingHistory((d) => {
      const structure = { ...d.structure, superamentiReferti: answer as 'SI' | 'NO' };
      if (answer === 'NO') delete structure.superamentiRefertiNota;
      return { ...d, structure };
    });
  }

  setExceedanceNote(text: string): void {
    this.service.updateSamplingHistory((d) => ({ ...d, structure: { ...d.structure, superamentiRefertiNota: text.trim() } }));
  }

  edit(field: HTMLTextAreaElement): void {
    this.service.updateSamplingHistory((d) => editSamplingNote(d, field.value));
    field.value = this.note();
  }

  setNaMotivo(text: string): void {
    this.service.updateNaMotivo('campionamentiEffettuati', text);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { VracuService } from '../vracu.service';

const LABEL = { SI: 'Sì', NO: 'No', NA: 'N.A.' } as const;

/** Suggerimento accanto a una domanda di Sez. 5 o 7, ricavato da quanto già dichiarato o misurato. */
@Component({
  selector: 'app-answer-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hint(); as h) {
      <div class="mt-2 px-3 py-2 rounded-lg border text-xs flex flex-wrap items-center gap-2"
           [class]="h.contrasto ? 'border-red-300 bg-red-50 text-red-950' : h.esito === 'GUIDA' ? 'border-slate-300 bg-slate-50 text-slate-800' : 'border-sky-300 bg-sky-50 text-sky-950'">
        <span class="flex-1 min-w-48">
          @if (h.esito !== 'GUIDA') { <strong>{{ h.contrasto ? 'Risposta in contrasto con i dati. Coerente: ' : 'Risposta coerente con i dati: ' }}{{ label(h.esito) }}.</strong> }
          {{ h.note }}
        </span>
        @if (h.esito !== 'GUIDA') {
          <button type="button" (click)="vracu.acceptAnswerHints([h])" [attr.aria-label]="'Imposta ' + h.code + ' a ' + label(h.esito)"
                  class="shrink-0 min-h-9 px-3 py-1.5 rounded-lg bg-white border border-current font-bold cursor-pointer">Imposta {{ label(h.esito) }}</button>
        }
      </div>
    }
  `
})
export class AnswerHintBox {
  readonly vracu = inject(VracuService);
  readonly code = input.required<string>();
  readonly target = input.required<'fr' | 'sez7'>();
  readonly hint = computed(() => this.vracu.answerHints().get((this.target() === 'fr' ? 'fr:' : 's7:') + this.code()));
  label = (e: 'SI' | 'NO' | 'NA' | 'GUIDA') => (e === 'GUIDA' ? '' : LABEL[e]);
}

/** Voci non applicabili ancora da allineare alle dichiarazioni (es. fascicoli compilati in precedenza). */
@Component({
  selector: 'app-answer-hints-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open().length > 1) {
      <div class="p-3 rounded-xl border border-sky-300 bg-sky-50 text-sky-950 text-xs flex flex-wrap items-center justify-between gap-2">
        <span><strong>{{ open().length }} voci non si applicano</strong> secondo quanto già dichiarato: {{ codes() }}.</span>
        <button type="button" (click)="vracu.acceptAnswerHints(open())" class="min-h-9 px-3 py-1.5 rounded-lg bg-white border border-current font-bold cursor-pointer">Imposta tutte N.A.</button>
      </div>
    }
  `
})
export class AnswerHintsBar {
  readonly vracu = inject(VracuService);
  readonly target = input.required<'fr' | 'sez7'>();
  readonly open = computed(() => [...this.vracu.answerHints().values()].filter((h) => h.target === this.target() && h.esito === 'NA' && !h.contrasto));
  readonly codes = computed(() => this.open().map((h) => h.code).join(', '));
}

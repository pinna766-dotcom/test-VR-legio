import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { FindingCoverage } from '../vracu.findings';
import { VracuService } from '../vracu.service';
import { SEVERITY_LABEL } from '../vracu.severity';
import type { FindingSeverity } from '../vracu.types';

/** Gravità di una criticità, con il criterio che la giustifica. Il tecnico può cambiarla solo scrivendo il motivo. */
@Component({
  selector: 'app-finding-severity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block text-xs' },
  template: `
    @let f = finding();
    <p class="break-words whitespace-pre-line"><strong class="inline-block rounded px-1.5 py-0.5 mr-1 border"
        [class]="f.gravitaPropria === 'grave' ? 'bg-red-100 text-red-900 border-red-300' : f.gravitaPropria === 'media' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-sky-100 text-sky-900 border-sky-300'">
        Gravità {{ label[f.gravitaPropria].toLowerCase() }}</strong>{{ f.criterio }}.@if (f.gravita !== f.gravitaPropria) { Nella scheda vale la gravità più alta: {{ label[f.gravita].toLowerCase() }}. }</p>
    @if (f.livelli.length > 1) {
      <details [open]="open()" (toggle)="open.set($any($event.target).open)">
        <summary class="cursor-pointer py-2 font-semibold underline">Cambia la gravità</summary>
        <div class="space-y-2 pb-2">
          <label class="block font-semibold">Gravità
            <select #level (change)="picked.set($any(level.value))" class="mt-1 block w-full sm:w-auto px-2 py-2.5 bg-white border border-stone-400 rounded-lg font-normal">
              @for (l of f.livelli; track l) { <option [value]="l" [selected]="l === (picked() ?? f.gravitaPropria)">{{ label[l] }}</option> }
            </select>
          </label>
          <label class="block font-semibold">{{ needsEffect() ? 'Perché pulizia e disinfezione non si possono fare (compare nella relazione)' : 'Motivo (compare nella relazione)' }}
            <textarea #why rows="2" [value]="reason()" (input)="typed.set($any($event.target).value)"
              class="mt-1 block w-full px-2 py-2 bg-white border border-stone-400 rounded-lg font-normal text-sm"></textarea>
          </label>
          @if (needsEffect()) {
            <label class="block font-semibold">Perché l’effetto dell’alternativa è almeno equivalente (compare nella relazione)
              <textarea rows="2" [value]="effect()" (input)="typedEffect.set($any($event.target).value)"
                class="mt-1 block w-full px-2 py-2 bg-white border border-stone-400 rounded-lg font-normal text-sm"></textarea>
            </label>
          }
          <div class="flex flex-wrap gap-2">
            <button type="button" class="px-3 py-2.5 rounded-lg bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50" [disabled]="!(typed() ?? reason()).trim() || (needsEffect() && !effect().trim())"
              (click)="save($any(level.value), why.value)">Salva la gravità</button>
            @if (f.scelta) {
              <button type="button" class="px-3 py-2.5 rounded-lg border border-stone-400 bg-white font-semibold cursor-pointer" (click)="reset()">Torna al criterio</button>
            }
          </div>
        </div>
      </details>
    }
  `
})
export class FindingSeverityEditor {
  readonly s = inject(VracuService);
  readonly finding = input.required<FindingCoverage>();
  readonly label = SEVERITY_LABEL;
  readonly open = signal(false);
  readonly typed = signal<string | null>(null);
  readonly reason = computed(() => (this.finding().scelta ? this.s.data().gravitaCriticita?.[this.finding().key]?.motivo : '') ?? '');

  readonly picked = signal<FindingSeverity | null>(null);
  readonly typedEffect = signal<string | null>(null);
  /** Serbatoi e bollitori: l'alternativa alla disinfezione va giustificata anche nell'effetto. */
  readonly needsEffect = computed(() => this.finding().equivalenza && (this.picked() ?? this.finding().gravitaPropria) === 'bassa');
  readonly effect = computed(() => this.typedEffect() ?? (this.finding().scelta ? this.s.data().gravitaCriticita?.[this.finding().key]?.equivalenza : '') ?? '');

  save(level: FindingSeverity, reason: string): void {
    this.s.setFindingSeverity(this.finding().key, level, reason, this.needsEffect() ? this.effect() : '');
    this.open.set(false);
  }

  reset(): void {
    this.s.setFindingSeverity(this.finding().key);
    this.typed.set(null);
    this.typedEffect.set(null);
    this.picked.set(null);
    this.open.set(false);
  }
}

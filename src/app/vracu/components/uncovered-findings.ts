import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import type { FindingCoverage } from '../vracu.findings';
import { VracuService } from '../vracu.service';

/** Criticità senza azione risolutiva: ognuna si risolve prescrivendo un'azione, collegandone una del piano o correggendo la risposta. */
@Component({
  selector: 'app-uncovered-findings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (uncovered().length) {
      <section [id]="anchors() ? 'criticita-scoperte' : null" aria-label="Criticità senza azione risolutiva"
        class="rounded-xl border border-red-300 bg-red-50 text-red-950 p-3 text-sm space-y-2">
        <h3 class="font-bold">Criticità senza azione risolutiva · {{ uncovered().length }}</h3>
        <p class="text-xs">La relazione resta in bozza finché ogni criticità non ha un’azione che ne rimuove la causa. Una misura mitigante da sola non basta. Puoi adattare l’azione proposta (testo, termine, misura provvisoria), sostituirla con una personalizzata o, se il rilievo non è reale, correggere la risposta.</p>
        <ul class="space-y-2">
          @for (f of uncovered(); track f.key) {
            <li [id]="anchors() ? 'criticita-' + f.key : null" class="rounded-lg border border-red-200 bg-white text-slate-900 p-2.5 space-y-2" [attr.data-finding]="f.key">
              <p class="break-words">@if (f.impianto) {<strong>{{ f.impianto }}</strong> · }{{ f.label }}
                @if (rejected(f)) {<span class="block text-xs text-red-800">Hai respinto l’azione proposta: serve un’altra azione.</span>}
                @if (f.contrasto) {<span class="block text-xs text-red-800">L’impianto è dichiarato assente: correggi la risposta o la dichiarazione.</span>}
                @if (f.mitigate.length) {<span class="block text-xs text-red-800">Hai approvato solo una misura mitigante: resta da prescrivere l’azione risolutiva.</span>}
              </p>
              <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 text-xs">
                @for (id of f.proposte; track id) {
                  <button type="button" class="px-3 py-2.5 rounded-lg bg-emerald-800 text-white font-bold text-left cursor-pointer"
                    (click)="s.prescribeForFinding(f.key, id)">Prescrivi {{ id }} · {{ title(id) }}
                    <span class="block font-normal">Fonte: {{ s.catalogSource(id) }}</span></button>
                }
                @if (linkable(f).length) {
                  <select class="w-full sm:w-auto sm:max-w-xs px-2 py-2.5 bg-white border border-stone-400 rounded-lg text-slate-900"
                    [attr.aria-label]="'Collega a un’azione del piano: ' + f.label" (change)="link(f.key, $any($event.target))">
                    <option value="">Collega a un’azione del piano…</option>
                    @for (a of linkable(f); track a.id) { <option [value]="a.id">{{ a.id }} · {{ a.title }}</option> }
                  </select>
                }
                @if (f.sectionId !== 'sec-azioni') {
                  <button type="button" class="py-2 text-left font-semibold underline cursor-pointer" (click)="goTo.emit({ sectionId: f.sectionId, targetId: f.targetId })">Vai alla risposta</button>
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
    @if (links().length) {
      <details class="mt-2 rounded-xl border border-stone-200 bg-stone-50 text-slate-900 px-3 py-2 text-xs">
        <summary class="font-semibold cursor-pointer py-1">Criticità collegate da te · {{ links().length }}</summary>
        @for (x of links(); track x.action.id + x.finding.key) {
          <p class="py-1 flex flex-wrap items-center gap-x-3">
            <span class="flex-1 min-w-48 break-words">{{ x.finding.label }}<strong class="block">{{ x.action.id }} · {{ x.action.title }}</strong></span>
            <button type="button" class="py-2 underline font-semibold cursor-pointer" (click)="s.unlinkFinding(x.finding.key, x.action.id)">Scollega</button>
          </p>
        }
      </details>
    }
  `
})
export class UncoveredFindings {
  readonly s = inject(VracuService);
  /** Solo il riquadro della sezione Azioni è la meta dei rimandi: nella verifica finale gli id sarebbero doppi. */
  readonly anchors = input(false);
  readonly goTo = output<{ sectionId: string; targetId?: string }>();
  readonly uncovered = computed(() => this.s.finalReview().uncovered);
  readonly plan = computed(() => this.s.finalReview().actions.map((x) => x.action));
  readonly links = computed(() => this.s.finalReview().findings.flatMap((finding) =>
    finding.azioni.filter((a) => a.gestisce?.includes(finding.key)).map((action) => ({ finding, action }))));

  title(id: string): string {
    return this.s.catalogTitle(id);
  }

  rejected(f: FindingCoverage): boolean {
    return f.proposte.length > 0 && f.proposte.every((id) => this.s.rejectedActionIds().has(id));
  }

  /** Una misura che per questa criticità è solo mitigante non si può collegare come risolutiva. */
  linkable(f: FindingCoverage) {
    return this.plan().filter((a) => !f.mitiganti.includes(a.catalogId || a.id));
  }

  link(key: string, select: HTMLSelectElement): void {
    if (select.value) this.s.linkFinding(key, select.value);
  }
}

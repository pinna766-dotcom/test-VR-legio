import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { VracuService } from '../vracu.service';

/** Misure mitiganti proposte: il tecnico le approva una per una. Quelle non approvate non compaiono nella relazione. */
@Component({
  selector: 'app-mitigation-proposals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (proposals().length) {
      <section aria-labelledby="mitigazioni-titolo" class="rounded-xl border border-sky-300 bg-sky-50 text-sky-950 p-3 text-sm space-y-2">
        <h3 id="mitigazioni-titolo" class="font-bold">Misure mitiganti proposte · {{ approved() }} di {{ proposals().length }} approvate</h3>
        <p class="text-xs">Riducono il rischio finché l’azione risolutiva non è completata. Entrano nella relazione solo se le approvi, una per una. Da sole bastano solo per le criticità di gravità bassa in cui è indicato.</p>
        <ul class="space-y-2">
          @for (m of proposals(); track m.item.id) {
            <li class="rounded-lg border bg-white text-slate-900 p-2.5 space-y-2" [attr.data-mitigation]="m.item.id"
              [class.border-emerald-500]="!m.daApprovare.length" [class.border-sky-200]="m.daApprovare.length">
              <p class="break-words"><strong>{{ m.item.id }} · {{ m.item.title }}</strong>
                <span class="block text-xs mt-0.5">{{ m.item.description }}</span>
                <span class="block text-xs mt-1 text-slate-600">Fonte: {{ m.item.fonte }}</span>
              </p>
              <details class="text-xs">
                <summary class="cursor-pointer py-1 font-semibold">Criticità mitigate · {{ m.criticita.length }}</summary>
                <ul class="list-disc pl-5">
                  @for (f of m.criticita; track f.key) {
                    <li class="break-words">{{ f.impianto ? f.impianto + ' · ' : '' }}{{ f.label }}@if (m.daApprovare.length < m.criticita.length && m.daApprovare.includes(f.key)) { <strong> · da approvare</strong> }@if (f.bastano.includes(m.item.id)) { <strong> · gravità bassa: basta da sola</strong> }</li>
                  }
                </ul>
              </details>
              <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 text-xs">
                @if (m.daApprovare.length) {
                  <button type="button" class="px-3 py-2.5 rounded-lg bg-sky-800 text-white font-bold cursor-pointer" (click)="s.approveMitigation(m.item.id)">
                    {{ m.daApprovare.length < m.criticita.length ? 'Approva anche per le nuove criticità' : 'Approva per la relazione' }}</button>
                } @else {
                  <span class="font-bold text-emerald-800">Approvata: compare nella relazione</span>
                }
                @if (m.daApprovare.length < m.criticita.length) {
                  <button type="button" class="px-3 py-2.5 rounded-lg border border-stone-400 bg-white font-semibold cursor-pointer" (click)="s.withdrawMitigation(m.item.id)">Togli dalla relazione</button>
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `
})
export class MitigationProposals {
  readonly s = inject(VracuService);
  readonly proposals = computed(() => this.s.finalReview().mitigations);
  readonly approved = computed(() => this.proposals().filter((m) => !m.daApprovare.length).length);
}

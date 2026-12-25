import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { DraftReason } from '../vracu.final-check';
import { VracuService } from '../vracu.service';

export interface MissingDataTarget { sectionId: string; targetId?: string }

const SECTIONS: Record<string, string> = {
  'sec-1': 'Sez. 1 · Dati generali', 'sec-2': 'Sez. 2 · Struttura', 'sec-3': 'Sez. 3 · Impianti',
  'sec-5': 'Sez. 5 · Fattori di rischio', 'sec-6': 'Sez. 6 · Matrice del rischio', 'sec-7': 'Sez. 7 · Rilievi per componente',
  'sec-8': 'Sez. 8 · Misure di campo', 'sec-tmv': 'Sez. 8-ter · Miscelatori', 'sec-9': 'Sez. 9 · Stato di fatto',
  'sec-10': 'Sez. 10 · Firme', 'sec-azioni': 'Criticità e piano di intervento', 'sec-diag': 'Altri controlli'
};

/** Avviso dei dati che tengono la relazione in bozza. Ogni voce porta alla domanda interessata. */
@Component({
  selector: 'app-missing-data-alert',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block print:hidden' },
  template: `
    @if (reasons().length) {
      <section aria-label="Dati mancanti per la relazione definitiva"
        class="rounded-2xl border border-red-300 bg-red-50 text-red-950 text-sm shadow-sm">
        <div class="px-3 sm:px-4 py-3 flex flex-wrap items-center gap-2">
          <mat-icon class="text-red-700 shrink-0">error</mat-icon>
          <p class="flex-1 min-w-48" role="status">
            <strong class="block">Relazione in bozza · {{ reasons().length }} {{ reasons().length === 1 ? 'punto da completare' : 'punti da completare' }}</strong>
            <span class="text-xs">La scritta «Bozza / Dati da verificare» sparisce quando l’elenco è vuoto.</span>
          </p>
          <button type="button" class="px-3 py-2.5 rounded-lg border border-red-300 bg-white text-xs font-bold cursor-pointer"
            [attr.aria-expanded]="open()" (click)="open.set(!open())">{{ open() ? 'Nascondi elenco' : 'Mostra elenco' }}</button>
          <button type="button" class="px-3 py-2.5 rounded-lg bg-red-800 text-white text-xs font-bold cursor-pointer"
            data-next (click)="next()">{{ lastId ? 'Vai al prossimo' : 'Vai al primo' }}</button>
        </div>
        @if (open()) {
          <div class="border-t border-red-200 px-3 sm:px-4 py-2 max-h-[40dvh] overflow-y-auto overscroll-contain">
            @for (group of groups(); track group.sectionId) {
              <h3 class="pt-2 text-xs font-bold">{{ group.title }} · {{ group.items.length }}</h3>
              <ul>
                @for (reason of group.items; track reason.id) {
                  <li class="border-b border-red-100 last:border-0">
                    <button type="button" class="w-full text-left py-2.5 flex items-start gap-2 cursor-pointer hover:underline"
                      [attr.data-missing]="reason.id" (click)="visit(reason)">
                      <span class="flex-1 min-w-0 break-words">{{ reason.message }}@if (reason.hint) {<span class="block text-xs text-red-900/80">{{ reason.hint }}</span>}</span>
                      <span class="shrink-0 text-xs font-bold underline">{{ reason.include ? 'Includi' : 'Vai' }}</span>
                    </button>
                    @if ((reason.targets?.length ?? 0) > 1) {
                      <div class="pb-2 flex flex-wrap gap-x-3">
                        @for (target of reason.targets; track $index) {
                          <button type="button" class="py-1.5 text-xs text-left underline cursor-pointer" (click)="goTo.emit(target)">{{ target.label }}</button>
                        }
                      </div>
                    }
                  </li>
                }
              </ul>
            }
          </div>
        }
      </section>
    }
  `
})
export class MissingDataAlert {
  private readonly s = inject(VracuService);
  readonly inPreview = input(false);
  readonly goTo = output<MissingDataTarget>();
  readonly open = linkedSignal(() => this.inPreview());
  lastId = '';
  private lastIndex = 0;

  readonly groups = computed(() => {
    const groups = new Map<string, DraftReason[]>();
    for (const reason of this.s.finalReview().reasons) {
      groups.set(reason.sectionId, [...(groups.get(reason.sectionId) ?? []), reason]);
    }
    const order = Object.keys(SECTIONS);
    return [...groups].map(([sectionId, items]) => ({ sectionId, title: SECTIONS[sectionId] ?? 'Altri controlli', items }))
      .sort((a, b) => order.indexOf(a.sectionId) - order.indexOf(b.sectionId));
  });
  /** Nell'ordine in cui compaiono, così «Vai al prossimo» segue l'elenco. */
  readonly reasons = computed(() => this.groups().flatMap(group => group.items));

  visit(reason: DraftReason): void {
    this.lastId = reason.id;
    this.lastIndex = this.reasons().indexOf(reason);
    if (reason.include) {
      this.s.toggleReportSection(reason.include);
    } else if (reason.review) {
      this.s.reviewFocus.set(reason.review);
      this.s.reviewRequest.set('review');
    } else {
      this.goTo.emit(reason);
    }
  }

  /** Se la voce visitata è stata risolta, quella successiva ha preso il suo posto. */
  next(): void {
    const list = this.reasons();
    const current = list.findIndex(reason => reason.id === this.lastId);
    this.visit(list[(current >= 0 ? current + 1 : this.lastId ? this.lastIndex : 0) % list.length]);
  }
}

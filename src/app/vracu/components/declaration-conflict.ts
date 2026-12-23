import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import type { DeclarationConflict } from '../vracu.declared-answers';
import type { ReviewTarget } from '../vracu.types';
import { VracuService } from '../vracu.service';

/** Sotto una domanda di presenza: che cosa contraddice l'assenza dichiarata e come risolvere. */
@Component({
  selector: 'app-declaration-conflict',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (c of conflicts(); track $index) {
      <div role="status" class="mt-2 px-3 py-2.5 rounded-lg border border-red-300 bg-red-50 text-red-950 text-xs space-y-2" data-conflict>
        <p><strong>Dati in contrasto.</strong> {{ c.note }}, ma altrove risulta presente. Passare da «No» a «N.A.» non cambia nulla: vanno corretti i dati qui sotto, oppure la risposta a questa domanda se il componente c’è.</p>
        <div class="flex flex-wrap items-center gap-2">
          @for (x of c.risposte; track x.code) {
            <button type="button" class="min-h-9 px-2 underline cursor-pointer" (click)="open(x)">{{ x.code }} = {{ x.risposta === 'SI' ? 'Sì' : 'No' }}</button>
          }
          @for (m of c.misure; track m.targetId) {
            <button type="button" class="min-h-9 px-2 underline text-left cursor-pointer" (click)="goTo.emit(m)">Misura {{ m.label }}</button>
          }
        </div>
        @if (c.risposte.length) {
          <button type="button" (click)="vracu.alignToDeclaration(c)" class="min-h-9 px-3 py-1.5 rounded-lg bg-white border border-current font-bold cursor-pointer">Il componente non c’è: porta a N.A. {{ codes(c) }}</button>
        }
      </div>
    }
  `
})
export class DeclarationConflictBox {
  readonly vracu = inject(VracuService);
  /** Id del campo in cui si dichiara la presenza del componente. */
  readonly source = input.required<string>();
  readonly goTo = output<ReviewTarget>();
  readonly conflicts = computed(() => this.vracu.declarationConflicts().filter((x) => x.source.targetId === this.source()));
  codes = (c: DeclarationConflict) => c.risposte.map((x) => x.code).join(', ');
  open(x: DeclarationConflict['risposte'][number]): void {
    this.goTo.emit(x.target === 'fr' ? { sectionId: 'sec-5', targetId: `fr-${x.code}`, label: x.code } : { sectionId: 'sec-7', targetId: `sez7-${x.code}`, label: x.code });
  }
}

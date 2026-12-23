import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { VracuService } from '../vracu.service';
import { applyStorageSituation, currentStorageSituation, storageSituations, type StorageSituationId } from '../vracu.storage-situations';

/** Sotto FR.AC.7 e B5: la situazione trovata compila insieme risposta e nota di B4, B5 e FR.AC.7. */
@Component({
  selector: 'app-storage-situation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (situations().length) {
      <div role="group" [attr.aria-label]="'Temperatura dell’accumulo non misurata · ' + code()"
           class="mt-2 px-3 py-2.5 rounded-lg border border-stone-300 bg-stone-50 text-xs text-slate-800 space-y-2">
        <p class="m-0 font-semibold">Accumulo ACS senza misura: scegli la situazione trovata</p>
        <div class="flex flex-wrap gap-2">
          @for (s of situations(); track s.id) {
            <button type="button" (click)="choose(s.id)" [attr.aria-pressed]="current() === s.id"
                    class="min-h-10 max-w-full px-3 py-1.5 rounded-lg border text-left font-medium cursor-pointer"
                    [class]="current() === s.id ? 'bg-sky-800 border-sky-900 text-white' : 'bg-white border-stone-300 text-slate-900 hover:bg-stone-100'">{{ s.label }}</button>
          }
        </div>
        @if (effect(); as text) { <p class="m-0" role="status">{{ text }} La nota si può modificare.</p> }
        @else { <p class="m-0 text-stone-600">Compila insieme risposta e nota di B4, B5 e FR.AC.7. Se hai la misura, scrivila in Sez. 8.7.</p> }
      </div>
    }
  `
})
export class StorageSituationSection {
  private readonly service = inject(VracuService);
  readonly code = input.required<string>();
  readonly situations = computed(() => storageSituations(this.service.data()));
  readonly current = computed(() => currentStorageSituation(this.service.data()));
  readonly effect = computed(() => this.situations().find((s) => s.id === this.current())?.effect);

  choose(id: StorageSituationId): void {
    this.service.updateStorageSituation((d) => applyStorageSituation(d, id));
  }
}

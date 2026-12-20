import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { UncompiledFieldItem } from '../vracu.types';
import { VracuService } from '../vracu.service';

/**
 * Field mode: shows only the risk factors (Sez. 5) and the inspections (Sez. 7) still to verify or to justify,
 * jumps to the next missing field and signals the corrections proposed before delivery.
 */
@Component({
  selector: 'app-field-quick-mode-bar',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block print:hidden' },
  template: `
    <div role="region" aria-label="Modalità rapida sul campo"
      class="rounded-xl border px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs"
      [class.border-brand-700]="active()" [class.bg-sky-50]="active()" [class.border-slate-200]="!active()" [class.bg-white]="!active()">
      <button type="button" [attr.aria-pressed]="active()" (click)="toggleMode.emit()"
        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold cursor-pointer"
        [class.bg-brand-900]="active()" [class.text-white]="active()" [class.bg-slate-100]="!active()" [class.text-slate-800]="!active()">
        <mat-icon class="text-base! w-4! h-4! leading-none!">{{ active() ? 'filter_alt' : 'bolt' }}</mat-icon>
        {{ active() ? 'Modalità rapida attiva' : 'Modalità rapida sul campo' }}
      </button>
      <span class="text-slate-700 tabular-nums">
        {{ missing().length }} {{ missing().length === 1 ? 'voce da completare' : 'voci da completare' }}
      </span>
      @if (missing().length) {
        <button type="button" class="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
          (click)="goNext()">Prossima <mat-icon class="text-base! w-4! h-4! leading-none!">arrow_forward</mat-icon></button>
      }
      @if (s.qualityFixes().length) {
        <button type="button" class="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-brand-700 text-brand-900 font-bold cursor-pointer"
          (click)="s.reviewRequest.set('review')">
          <mat-icon class="text-base! w-4! h-4! leading-none!">auto_fix_high</mat-icon>
          {{ s.qualityFixes().length }} {{ s.qualityFixes().length === 1 ? 'correzione proposta' : 'correzioni proposte' }}
        </button>
      }
      @if (active()) {
        <span class="basis-full text-[11px] text-slate-600">In Sezione 5 e Sezione 7 restano visibili solo le voci non verificate e le risposte NO o N.A. senza nota.</span>
      }
    </div>
  `
})
export class FieldQuickModeBar {
  readonly s = inject(VracuService);
  readonly active = input(false);
  readonly toggleMode = output<void>();
  readonly next = output<UncompiledFieldItem>();
  readonly missing = computed(() => this.s.uncompiledFields());
  private cursor = 0;

  goNext(): void {
    const list = this.missing();
    if (!list.length) return;
    this.cursor = this.cursor % list.length;
    this.next.emit(list[this.cursor]);
    this.cursor++;
  }
}

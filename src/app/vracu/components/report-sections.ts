import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-report-sections',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block print:hidden' },
  template: `
    <div class="rounded-2xl bg-white border border-slate-200 shadow-sm text-slate-800">
      <div class="p-3 sm:px-5 flex flex-wrap items-center gap-3">
        <button type="button" class="flex items-center gap-3 text-left flex-1 min-w-48 cursor-pointer"
          [attr.aria-expanded]="open()" (click)="open.set(!open())">
          <mat-icon class="text-emerald-700 shrink-0">{{open() ? 'expand_less' : 'expand_more'}}</mat-icon>
          <span>
            <strong class="block text-sm text-brand-950">Relazione finale · {{service.sectionCount()}}/{{service.chapterIds.length}} capitoli</strong>
            <span class="text-xs text-emerald-800">{{open() ? 'Nascondi' : 'Scegli'}} capitoli e sottocapitoli</span>
          </span>
        </button>
        <button type="button" class="px-3 py-2.5 rounded-lg text-xs font-bold border border-brand-700 text-brand-900 cursor-pointer"
          data-review (click)="service.reviewRequest.set('review')">Verifica finale</button>
        @if (!inPreview()) {
          <div class="flex flex-wrap gap-2 text-xs font-bold">
            <button type="button" class="px-3 py-2.5 rounded-lg text-brand-800 bg-brand-50 cursor-pointer"
              (click)="service.isWordPreviewModalOpen.set(true)">Anteprima</button>
            <button type="button" class="px-3 py-2.5 rounded-lg bg-brand-800 text-white disabled:opacity-40 cursor-pointer"
              [disabled]="!service.sectionCount()" (click)="service.exportWordDocx()">Scarica Word</button>
            <button type="button" class="px-3 py-2.5 rounded-lg bg-emerald-700 text-white disabled:opacity-40 cursor-pointer"
              [disabled]="!service.sectionCount()" (click)="service.exportPdf()">Scarica PDF</button>
          </div>
        }
      </div>
      @if (open()) {
        <div class="border-t border-slate-200 px-4 py-3 text-sm">
          <p class="text-slate-600 mb-3">Le scelte si salvano in questo sopralluogo e valgono per Word e PDF. Se escludi una parte, le altre si rinumerano in sequenza e la copertina indica che cosa manca. Le tabelle disponibili dipendono dai rilievi.</p>
          <input type="search" aria-label="Cerca capitolo o sottocapitolo" placeholder="Cerca per numero o titolo"
            class="w-full px-3 py-2 border border-slate-300 rounded-lg text-base" [value]="query()" (input)="query.set($any($event.target).value)">
          <div class="flex flex-wrap gap-x-4 text-emerald-800 font-bold py-1">
            <button type="button" class="py-2 cursor-pointer" (click)="service.setSections([])">Seleziona tutto</button>
            <button type="button" class="py-2 cursor-pointer" (click)="service.clearSections()">Deseleziona tutto</button>
          </div>
          <div class="max-h-[42dvh] overflow-y-auto overscroll-contain border-t border-slate-200">
            @for (item of filtered(); track item.id) {
              <label class="flex gap-3 items-center py-2.5 cursor-pointer hover:bg-emerald-50 rounded"
                [style.padding-left.rem]="item.depth * 1.15" [class.font-bold]="!item.parent">
                <input type="checkbox" class="size-5 shrink-0 accent-emerald-700" [attr.data-section]="item.id"
                  [checked]="service.sectionChecked(item.id)" [indeterminate]="service.sectionPartial(item.id)"
                  (change)="service.toggleReportSection(item.id)">
                {{ item.title }}
              </label>
            } @empty { <p class="py-4">Nessuna sezione corrisponde alla ricerca.</p> }
          </div>
        </div>
      }
      @if (!service.sectionCount()) {
        <p class="px-4 pb-3 text-sm text-amber-800" role="status">Seleziona almeno un capitolo per scaricare la relazione.</p>
      }
    </div>
  `
})
export class ReportSections {
  readonly service = inject(VracuService);
  readonly inPreview = input(false);
  readonly open = signal(false);
  readonly query = signal('');
  readonly filtered = computed(() => {
    const term = this.query().trim().toLocaleLowerCase('it');
    const items = this.service.orderedSectionItems();
    if (!term) return items;
    const matches = items.filter(s => s.title.toLocaleLowerCase('it').includes(term));
    return items.filter(s => matches.some(m => m.id === s.id ||
      m.id.startsWith(s.id + '.') || s.id.startsWith(m.id + '.')));
  });
}

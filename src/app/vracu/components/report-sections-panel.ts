import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { includesReportSection, type ReportSectionId, TECH_REPORT_SECTIONS, WORD_REPORT_SECTIONS } from '../vracu-report-sections';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-report-sections-panel',
  imports: [CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-3 print:hidden">
      <div cdkTrapFocus [cdkTrapFocusAutoCapture]="true" role="dialog" aria-modal="true" aria-labelledby="report-sections-heading"
           class="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl bg-white text-slate-800 shadow-xl"
           (keydown.escape)="service.isReportSectionsOpen.set(false)">
        <div class="flex flex-wrap justify-between items-start p-4 gap-3 border-b border-slate-200">
          <div class="min-w-0 flex-1">
            <h2 id="report-sections-heading" class="text-lg font-extrabold text-brand-950">Sezioni del report</h2>
            <p class="text-xs text-slate-600 mt-1">La scelta si salva nel fascicolo. Non modifica i dati, i blocchi di consegna o le revisioni già emesse.</p>
          </div>
          <button cdkFocusInitial type="button" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                  (click)="service.isReportSectionsOpen.set(false)">Chiudi</button>
        </div>
        <div class="p-4 overflow-y-auto min-h-0 space-y-4">
          <fieldset class="border border-slate-200 rounded-xl p-3">
            <legend class="px-1 text-sm font-bold text-brand-950">Tutti i formati</legend>
            <label class="flex items-start gap-2 text-sm cursor-pointer">
              <input type="checkbox" class="mt-1" [checked]="included('congruence')"
                     (change)="service.setReportSectionIncluded('congruence', $any($event.target).checked)" />
              <span>Matrice di congruenza e controlli incrociati</span>
            </label>
          </fieldset>
          <div class="grid md:grid-cols-2 gap-4">
            <fieldset class="rounded-xl border border-slate-200 p-3 space-y-2">
              <legend class="px-1 text-sm font-bold text-brand-950">Relazione Word (.docx)</legend>
              @for (section of wordSections; track section.id) {
                <label class="flex items-start gap-2 p-1 text-xs cursor-pointer">
                  <input type="checkbox" class="mt-0.5" [checked]="included(section.id)"
                         (change)="service.setReportSectionIncluded(section.id, $any($event.target).checked)" />
                  <span>{{ section.label }}</span>
                </label>
              }
            </fieldset>
            <fieldset class="rounded-xl border border-slate-200 p-3 space-y-2">
              <legend class="px-1 text-sm font-bold text-brand-950">Report tecnico</legend>
              @for (section of techSections; track section.id) {
                <label class="flex items-start gap-2 p-1 text-xs cursor-pointer">
                  <input type="checkbox" class="mt-0.5" [checked]="included(section.id)"
                         (change)="service.setReportSectionIncluded(section.id, $any($event.target).checked)" />
                  <span>{{ section.label }}<small class="block text-slate-500">{{ section.formats }}</small></span>
                </label>
              }
            </fieldset>
          </div>
          <p class="text-xs text-slate-600">La copertina e gli identificativi restano visibili. Prima della consegna verifica che il documento selezionato contenga tutte le informazioni necessarie.</p>
        </div>
        <div class="flex justify-between gap-2 p-4 border-t border-slate-200">
          <button type="button" class="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                  (click)="service.restoreDefaultReportSections()">Seleziona tutte</button>
          <button type="button" class="px-3 py-2 rounded-lg bg-brand-800 text-white text-xs font-bold cursor-pointer"
                  (click)="service.isReportSectionsOpen.set(false)">Fatto</button>
        </div>
      </div>
    </div>
  `
})
export class ReportSectionsPanel {
  readonly service = inject(VracuService);
  readonly wordSections = WORD_REPORT_SECTIONS;
  readonly techSections = TECH_REPORT_SECTIONS;

  included(id: ReportSectionId): boolean {
    return includesReportSection(this.service.data(), id);
  }
}

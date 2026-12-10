import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { buildCongruenceReportSection } from '../vracu-report-sections';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-congruence-report-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (model(); as section) {
      <div class="my-5 space-y-3" data-testid="report-congruence">
        <h2 class="text-sm font-bold text-brand-950">{{ section.title }}</h2>
        <div class="overflow-x-auto print:overflow-visible">
          <table class="w-full text-[10px] border-collapse">
            <thead class="bg-brand-900 text-white text-left">
              <tr>@for (label of section.headers; track $index) { <th class="p-1.5">{{ label }}</th> }</tr>
            </thead>
            <tbody>
              @for (row of section.rows; track $index) {
                <tr>@for (text of row; track $index) { <td class="border border-slate-200 p-1.5">{{ text }}</td> }</tr>
              }
            </tbody>
          </table>
        </div>
        <h3 class="text-xs font-bold">Tracciabilità dei controlli automatici</h3>
        <p class="text-xs">Regole {{ section.ruleset }}</p>
        <ul class="text-[11px] list-disc pl-4 space-y-1">
          @for (text of section.checks; track $index) { <li>{{ text }}</li> }
        </ul>
      </div>
    }
  `
})
export class CongruenceReportPreview {
  private readonly service = inject(VracuService);
  readonly model = computed(() => buildCongruenceReportSection(
    this.service.data(), this.service.alertThresholds(), this.service.crossConsistencyReport()
  ));
}

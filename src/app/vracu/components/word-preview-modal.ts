import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { buildFinalReport } from '../vracu.final-report';
import { reportDate, emphasizedColumn, reportColor, reportFont, reportSize, tableSize } from '../vracu.report-style';
import { hasReportTextOverride } from '../vracu.report-text';
import { VracuService } from '../vracu.service';
import { EditableReportText } from './editable-report-text';
import { ReportSections } from './report-sections';

@Component({
  selector: 'app-word-preview-modal',
  imports: [EditableReportText, ReportSections],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = report();
    <div role="dialog" aria-modal="true" aria-label="Anteprima relazione finale"
      class="print-report fixed inset-0 z-50 flex flex-col bg-slate-800 print:static print:bg-white">
      <header class="shrink-0 flex flex-wrap gap-2 items-center justify-between bg-brand-950 text-white p-3 print:hidden">
        <strong class="text-sm">Relazione finale · Word e PDF</strong>
        <div class="flex flex-wrap gap-2 items-center text-xs font-bold">
          <button type="button" class="hidden sm:block p-2" (click)="zoom.set(zoom() === 1 ? 1.15 : 1)">{{zoom() === 1 ? 'Ingrandisci' : 'Dimensione normale'}}</button>
          <button type="button" class="px-3 py-2.5 bg-brand-700 rounded-lg disabled:opacity-40"
            [disabled]="!r.contents.length" (click)="s.exportWordDocx()">Scarica Word</button>
          <button type="button" class="px-3 py-2.5 bg-emerald-700 rounded-lg disabled:opacity-40"
            [disabled]="!r.contents.length" (click)="s.exportPdf()">Scarica PDF</button>
          <button type="button" class="p-2.5 rounded-lg border border-white/40" (click)="closeModal.emit()">Chiudi</button>
        </div>
      </header>
      <div #viewport class="flex-1 overflow-auto p-2 sm:p-5 print:p-0 print:overflow-visible">
        <div class="max-w-4xl mx-auto mb-3"><app-report-sections [inPreview]="true" /></div>
        @if (r.contents.length) {
          <article class="max-w-4xl mx-auto bg-white p-4 sm:p-10 leading-relaxed rounded-lg space-y-3 break-words"
            [style.color]="ink" [style.font-family]="font" [style.font-size.pt]="size.body"
            [style.zoom]="zoom()">
            <section id="doc-cover" class="space-y-3 pb-6">
              <div class="flex justify-between gap-3 text-neutral-800 border-b-2 pb-3 font-bold">
                <span [style.font-size.pt]="size.identity">VRACU</span><span class="text-xs self-end">{{r.draft ? 'BOZZA / DATI DA VERIFICARE' : 'RELAZIONE TECNICA'}}</span>
              </div>
              @if (r.organization) { <p>{{r.organization}}</p> }
              @for (f of fields; track f.key) {
                <app-editable-report-text [label]="f.label" [value]="r[f.field]" [textClass]="f.style"
                  [isCustomized]="custom(f.key)" (valueChange)="s.setReportTextOverride('report', f.key, $event)"
                  (resetValue)="s.resetReportTextOverride('report', f.key)" />
              }
              <p class="uppercase text-xs tracking-wide font-bold text-neutral-800 pt-4">Struttura oggetto di valutazione</p>
              <p class="text-xl font-bold">{{r.structure}}</p>
              <p>{{r.address}}</p>
              <table class="w-full text-left text-sm">
                <thead><tr class="bg-neutral-200 text-neutral-800"><th class="p-2">Sopralluogo</th><th class="p-2">Dati di riferimento</th></tr></thead>
                <tbody>
                  @for (row of r.details; track $index) {
                    <tr class="border-b border-neutral-300 even:bg-neutral-50"><td class="p-2">{{row[0]}}</td><td class="p-2">{{row[1]}}</td></tr>
                  }
                </tbody>
              </table>
              @for (notice of r.notices; track $index) { <p class="text-xs text-neutral-600">{{notice}}</p> }
            </section>
            <nav id="doc-indice" aria-label="Sommario" class="border-y border-neutral-300 py-5 print:break-before-page">
              <h2 class="text-xl text-neutral-800 font-bold mb-3">Sommario</h2>
              @for (h of r.contents; track h.id) {
                <button type="button" class="text-left block w-full py-1 hover:underline cursor-pointer"
                  [class.pl-6]="h.sub" [class.font-bold]="!h.sub" (click)="jump('doc-cap-' + h.id)">{{h.text}}</button>
              }
            </nav>
            <p class="text-xs text-neutral-500 print:hidden">Tocca il titolo di copertina o aggiungi un testo sotto un’intestazione. Le modifiche valgono per entrambi i file. Per correggere i rilievi, torna al sopralluogo.</p>
            @for (b of r.blocks; track $index) {
              @switch (b.kind) {
                @case ('heading') {
                  @if (b.sub) {
                    <h3 [id]="'doc-cap-' + b.id" [style.font-size.pt]="size.section" class="pt-2 font-bold text-neutral-800">{{b.text}}</h3>
                  } @else {
                    <h2 [id]="'doc-cap-' + b.id" [style.font-size.pt]="size.chapter" class="flex items-center justify-between gap-2 pt-3 pb-1 text-neutral-800 border-b border-neutral-800 font-bold">
                      {{b.text}} <button type="button" class="text-xs ml-2 print:hidden" (click)="jump('doc-indice')">↑ Sommario</button>
                    </h2>
                  }
                }
                @case ('editorial') {
                  <app-editable-report-text [label]="b.legacy ? 'Testo personalizzato precedente' : 'Integrazione della sezione'"
                    [value]="b.text" [isCustomized]="b.legacy || custom(b.key)" [hideEmptyInPrint]="true"
                    placeholder="+ Aggiungi testo alla sezione"
                    (valueChange)="s.setReportTextOverride(b.legacy ? 'word' : 'report', b.key, $event)"
                    (resetValue)="s.resetReportTextOverride(b.legacy ? 'word' : 'report', b.key)" />
                }
                @case ('paragraph') { <p class="whitespace-pre-line">{{b.text}}</p> }
                @case ('label') { <h4 class="text-neutral-800 font-bold">{{b.text}}</h4> }
                @case ('note') { <p class="text-xs text-neutral-600 whitespace-pre-line">{{b.text}}</p> }
                @case ('bullets') {
                  <ul class="list-disc pl-5 space-y-1">@for (item of b.items; track $index) { <li>{{item}}</li> }</ul>
                }
                @case ('table') {
                  <div class="overflow-x-auto">
                    <table class="w-full text-left leading-relaxed" [style.font-size.pt]="cellSize(b.headers.length)">
                      <thead><tr class="bg-neutral-200 text-neutral-800">
                        @for (header of b.headers; track $index) { <th class="p-2">{{header}}</th> }
                      </tr></thead>
                      <tbody>
                        @for (row of b.rows; track $index) {
                          <tr class="even:bg-neutral-50">
                            @for (cell of row; track $index) {
                              <td class="p-2 align-top border border-neutral-300 whitespace-pre-wrap" [class.font-bold]="emphasis(b.headers[$index])">{{cell}}</td>
                            }
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
                @case ('signatures') {
                  <h4 class="font-bold text-neutral-800">Firme del sopralluogo</h4>
                  <div class="grid sm:grid-cols-2 gap-6">
                    @for (p of b.people; track p.role) {
                      <div class="pb-2 border-b"><strong>{{p.role}}</strong><p>{{p.name}} {{date(p.date)}}</p>
                        @if (p.url) { <img class="h-16 max-w-full object-contain" [src]="p.url" alt="Firma"> }
                      </div>
                    }
                  </div>
                }
                @case ('figure') {
                  <h4 class="font-bold text-neutral-800">{{b.title}}</h4>
                  <img class="w-full border rounded" [src]="b.url" [alt]="b.title">
                  <p class="text-xs text-neutral-600">{{b.caption}}</p>
                }
                @case ('photo') {
                  <h4 class="font-bold text-neutral-800">Foto {{b.number}} · {{b.title}}</h4>
                  <img class="max-h-80 max-w-full" [src]="b.url" alt="Foto del sopralluogo">
                  <p>{{b.caption}}</p>
                }
              }
            }
            <div class="border-t pt-3">
              <app-editable-report-text label="Piè di pagina" [value]="r.footer" textClass="text-xs text-neutral-600"
                [isCustomized]="custom('footer.text')" (valueChange)="s.setReportTextOverride('report', 'footer.text', $event)"
                (resetValue)="s.resetReportTextOverride('report', 'footer.text')" />
            </div>
          </article>
        }
      </div>
    </div>
  `
})
export class WordPreviewModal {
  readonly closeModal = output<void>();
  readonly s = inject(VracuService);
  readonly report = computed(() => buildFinalReport(this.s.reportData(), this.s.alertThresholds()));
  readonly zoom = signal(1);
  readonly date = reportDate;
  readonly font = reportFont;
  readonly size = reportSize;
  readonly ink = '#' + reportColor.ink;
  readonly cellSize = tableSize;
  readonly emphasis = emphasizedColumn;
  readonly fields = [
    { field: 'title', key: 'header.title', label: 'Titolo', style: 'text-[21pt] leading-tight font-bold text-neutral-800' },
    { field: 'subtitle', key: 'header.subtitle', label: 'Sottotitolo', style: 'text-[13pt] font-bold' },
    { field: 'tagline', key: 'header.tagline', label: 'Descrizione', style: 'text-xs text-neutral-600' }
  ] as const;

  custom(key: string) { return hasReportTextOverride(this.s.data().reportTextOverrides, 'report', key); }
  jump(id: string) { document.getElementById(id)?.scrollIntoView({ block: 'start' }); }
}

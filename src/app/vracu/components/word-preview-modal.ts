import { ChangeDetectionStrategy, Component, computed, effect, inject, output, signal } from '@angular/core';
import { buildFinalReport } from '../vracu.final-report';
import { reportDate, emphasizedColumn, resolveReportStyle, tableSize } from '../vracu.report-style';
import type { PrintPage } from '../vracu.print-model';
import { hasReportTextOverride } from '../vracu.report-text';
import { VracuService } from '../vracu.service';
import { EditableReportText } from './editable-report-text';
import { MissingDataAlert, type MissingDataTarget } from './missing-data-alert';
import { PrintPageView } from './print-page';
import { ReportDesignPanel } from './report-design-panel';
import { ReportSections } from './report-sections';

@Component({
  selector: 'app-word-preview-modal',
  imports: [EditableReportText, MissingDataAlert, PrintPageView, ReportDesignPanel, ReportSections],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = report();
    @let st = look();
    <div role="dialog" aria-modal="true" aria-label="Anteprima relazione finale"
      class="print-report fixed inset-0 z-50 flex flex-col bg-slate-800 print:static print:bg-white">
      <header class="shrink-0 flex flex-wrap gap-2 items-center justify-between bg-brand-950 text-white p-3 print:hidden">
        <strong class="text-sm">Relazione finale · Word e PDF</strong>
        <div class="flex flex-wrap gap-2 items-center text-xs font-bold">
          <button type="button" class="px-3 py-2.5 rounded-lg border border-white/40 disabled:opacity-40" data-view
            [disabled]="!r.contents.length" [attr.aria-pressed]="sheets()" (click)="sheets.set(!sheets())">{{sheets() ? 'Torna ai testi' : 'Vedi pagine A4'}}</button>
          <button type="button" class="hidden sm:block p-2" (click)="zoom.set(zoom() === 1 ? 1.15 : 1)">{{zoom() === 1 ? 'Ingrandisci' : 'Dimensione normale'}}</button>
          <button type="button" class="px-3 py-2.5 bg-brand-700 rounded-lg disabled:opacity-40"
            [disabled]="!r.contents.length" (click)="s.exportWordDocx()">Scarica Word</button>
          <button type="button" class="px-3 py-2.5 bg-emerald-700 rounded-lg disabled:opacity-40"
            [disabled]="!r.contents.length" (click)="s.exportPdf()">Scarica PDF</button>
          <button type="button" class="p-2.5 rounded-lg border border-white/40" (click)="closeModal.emit()">Chiudi</button>
        </div>
      </header>
      <div #viewport class="flex-1 overflow-auto p-2 sm:p-5 print:p-0 print:overflow-visible">
        <div class="max-w-4xl mx-auto mb-3 space-y-3"><app-missing-data-alert [inPreview]="true" (goTo)="goTo.emit($event)" /><app-report-design-panel /><app-report-sections [inPreview]="true" /></div>
        @if (r.contents.length && sheets()) {
          <p role="status" class="max-w-4xl mx-auto mb-3 text-xs text-white">
            @if (failed()) { Impossibile impaginare la relazione. Torna ai testi e riprova. }
            @else if (pages().length) { {{pages().length}} pagine, le stesse del PDF e del Word. Per modificare i testi scegli «Torna ai testi». }
            @else { Preparazione delle pagine… }
          </p>
          <div class="max-w-4xl mx-auto space-y-4" [style.zoom]="zoom()">
            @for (page of pages(); track page.number) {
              <app-print-page class="shadow-lg" [page]="page" [look]="st" [attr.data-page]="page.number" (jump)="jumpToSheet($event)" />
            }
          </div>
        } @else if (r.contents.length) {
          <article class="max-w-4xl mx-auto bg-white p-4 sm:p-10 leading-relaxed rounded-lg space-y-3 break-words"
            [style.color]="'#' + st.color.ink" [style.font-family]="st.css" [style.font-size.pt]="st.size.body"
            [style.line-height]="1.45 + (st.space - 1) * 0.35" [style.zoom]="zoom()">
            <section id="doc-cover" class="space-y-3 pb-6">
              @if (st.cover === 'fascia') {
                <div class="-mx-4 sm:-mx-10 -mt-4 sm:-mt-10 px-4 sm:px-10 pt-6 pb-8 space-y-3"
                  [style.background]="'#' + st.color.band" [style.color]="'#' + st.color.bandText">
                  <div class="flex justify-between gap-3 font-bold">
                    <span [style.font-size.pt]="st.size.identity">VRACU</span>
                    <span class="text-xs self-end text-right">{{status(r.draft)}}@if (st.label) {<br>{{st.label}}}</span>
                  </div>
                  @for (f of fields.slice(0, 2); track f.key) {
                    <app-editable-report-text [label]="f.label" [value]="r[f.field]" [textClass]="f.style"
                      [isCustomized]="custom(f.key)" (valueChange)="s.setReportTextOverride('report', f.key, $event)"
                      (resetValue)="s.resetReportTextOverride('report', f.key)" />
                  }
                </div>
                @if (st.logo) { <img [src]="st.logo" alt="Logo dello studio" class="h-14 max-w-48 object-contain"> }
                @if (r.organization) { <p [style.color]="'#' + st.color.muted">{{r.organization}}</p> }
                <app-editable-report-text [label]="fields[2].label" [value]="r.tagline" [textClass]="fields[2].style"
                  [isCustomized]="custom(fields[2].key)" (valueChange)="s.setReportTextOverride('report', fields[2].key, $event)"
                  (resetValue)="s.resetReportTextOverride('report', fields[2].key)" />
              } @else {
                <div class="flex justify-between gap-3 border-b-2 pb-3 font-bold" [style.color]="'#' + st.color.title"
                  [style.border-color]="'#' + st.color.accent">
                  <span [style.font-size.pt]="st.size.identity">VRACU</span>
                  <span class="text-xs self-end" [style.color]="'#' + st.color.muted">{{status(r.draft)}}</span>
                </div>
                @if (st.label) { <p class="text-xs font-bold text-right" [style.color]="'#' + st.color.accent">{{st.label}}</p> }
                @if (st.logo) { <img [src]="st.logo" alt="Logo dello studio" class="h-14 max-w-48 object-contain ml-auto"> }
                @if (r.organization) { <p [style.color]="'#' + st.color.muted">{{r.organization}}</p> }
                <div class="space-y-3" [class.border-l-4]="st.cover === 'istituzionale'" [class.pl-4]="st.cover === 'istituzionale'"
                  [style.border-color]="'#' + st.color.band" [style.color]="'#' + st.color.title">
                  @for (f of fields.slice(0, 2); track f.key) {
                    <app-editable-report-text [label]="f.label" [value]="r[f.field]" [textClass]="f.style"
                      [isCustomized]="custom(f.key)" (valueChange)="s.setReportTextOverride('report', f.key, $event)"
                      (resetValue)="s.resetReportTextOverride('report', f.key)" />
                  }
                </div>
                <app-editable-report-text [label]="fields[2].label" [value]="r.tagline" [textClass]="fields[2].style"
                  [isCustomized]="custom(fields[2].key)" (valueChange)="s.setReportTextOverride('report', fields[2].key, $event)"
                  (resetValue)="s.resetReportTextOverride('report', fields[2].key)" />
              }
              <p class="uppercase text-xs tracking-wide font-bold pt-4" [style.color]="'#' + st.color.muted">Struttura oggetto di valutazione</p>
              <p class="text-xl font-bold" [style.color]="'#' + st.color.title">{{r.structure}}</p>
              <p [style.color]="'#' + st.color.muted">{{r.address}}</p>
              <table class="w-full text-left text-sm">
                <thead><tr [style.background]="'#' + st.color.head" [style.color]="'#' + st.color.headText"><th class="p-2">Sopralluogo</th><th class="p-2">Dati di riferimento</th></tr></thead>
                <tbody>
                  @for (row of r.details; track $index) {
                    <tr class="border-b" [style.border-color]="'#' + st.color.rule" [style.background]="$odd ? '#' + st.color.alternate : ''"><td class="p-2">{{row[0]}}</td><td class="p-2">{{row[1]}}</td></tr>
                  }
                </tbody>
              </table>
              @for (notice of r.notices; track $index) { <p class="text-xs" [style.color]="'#' + st.color.muted">{{notice}}</p> }
            </section>
            <nav id="doc-indice" aria-label="Sommario" class="border-y py-5 print:break-before-page" [style.border-color]="'#' + st.color.rule">
              <h2 class="text-xl font-bold mb-3" [style.color]="'#' + st.color.title">Sommario</h2>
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
                    <h3 [id]="'doc-cap-' + b.id" [style.font-size.pt]="st.size.section" [style.color]="'#' + st.color.title" class="pt-2 font-bold">{{b.text}}</h3>
                  } @else {
                    <h2 [id]="'doc-cap-' + b.id" [style.font-size.pt]="st.size.chapter" [style.color]="'#' + st.color.title" [style.border-color]="'#' + st.color.accent"
                      class="flex items-center justify-between gap-2 pt-3 pb-1 border-b font-bold">
                      {{b.text}} <button type="button" class="text-xs ml-2 print:hidden" (click)="jump('doc-indice')">↑ Sommario</button>
                    </h2>
                  }
                }
                @case ('editorial') {
                  <app-editable-report-text [label]="b.legacy ? 'Testo personalizzato precedente' : 'Integrazione della sezione'"
                    [value]="b.text" [isCustomized]="b.legacy || custom(b.key)" [hideEmptyInPrint]="true"
                    placeholder="+ Aggiungi testo alla sezione"
                    (valueChange)="s.setFinalReportText(b.legacy ? 'word' : 'report', b.key, $event)"
                    (resetValue)="s.resetReportTextOverride(b.legacy ? 'word' : 'report', b.key)" />
                }
                @case ('paragraph') { <p class="whitespace-pre-line">{{b.text}}</p> }
                @case ('label') { <h4 class="font-bold" [style.color]="'#' + st.color.title">{{b.text}}</h4> }
                @case ('note') { <p class="text-xs whitespace-pre-line" [style.color]="'#' + st.color.muted">{{b.text}}</p> }
                @case ('bullets') {
                  <ul class="list-disc pl-5 space-y-1">@for (item of b.items; track $index) { <li>{{item}}</li> }</ul>
                }
                @case ('table') {
                  <div class="overflow-x-auto">
                    <table class="w-full text-left leading-relaxed" [style.font-size.pt]="cellSize(b.headers.length, st.size)">
                      <thead><tr [style.background]="'#' + st.color.head" [style.color]="'#' + st.color.headText">
                        @for (header of b.headers; track $index) { <th class="p-2">{{header}}</th> }
                      </tr></thead>
                      <tbody>
                        @for (row of b.rows; track $index) {
                          <tr [style.background]="$odd ? '#' + st.color.alternate : ''">
                            @for (cell of row; track $index) {
                              <td class="p-2 align-top border whitespace-pre-wrap" [style.border-color]="'#' + st.color.rule" [class.font-bold]="emphasis(b.headers[$index])">{{cell}}</td>
                            }
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
                @case ('signatures') {
                  <h4 class="font-bold" [style.color]="'#' + st.color.title">Firme del sopralluogo</h4>
                  <div class="grid sm:grid-cols-2 gap-6">
                    @for (p of b.people; track p.role) {
                      <div class="pb-2 border-b"><strong>{{p.role}}</strong><p>{{p.name}} {{date(p.date)}}</p>
                        @if (p.url) { <img class="h-16 max-w-full object-contain" [src]="p.url" alt="Firma"> }
                      </div>
                    }
                  </div>
                }
                @case ('photo') {
                  <h4 class="font-bold" [style.color]="'#' + st.color.title">Foto {{b.number}} · {{b.title}}</h4>
                  <img class="max-h-80 max-w-full" [src]="b.url" alt="Foto del sopralluogo">
                  <p>{{b.caption}}</p>
                }
              }
            }
            <div class="border-t pt-3">
              @if (st.label) { <p class="text-xs font-bold" [style.color]="'#' + st.color.muted">{{st.label}}</p> }
              <app-editable-report-text label="Piè di pagina" [value]="r.footer" textClass="text-xs"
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
  readonly goTo = output<MissingDataTarget>();
  readonly s = inject(VracuService);
  readonly report = computed(() => buildFinalReport(this.s.reportData(), this.s.alertThresholds()));
  readonly zoom = signal(1);
  /** A4 pages of the PDF and Word file, laid out only on request. */
  readonly sheets = signal(false);
  readonly pages = signal<PrintPage[]>([]);
  readonly failed = signal(false);
  readonly look = computed(() => resolveReportStyle(this.s.data().reportStyle));
  readonly date = reportDate;
  readonly cellSize = tableSize;
  readonly emphasis = emphasizedColumn;
  readonly fields = [
    { field: 'title', key: 'header.title', label: 'Titolo', style: 'text-[21pt] leading-tight font-bold' },
    { field: 'subtitle', key: 'header.subtitle', label: 'Sottotitolo', style: 'text-[13pt] font-bold' },
    { field: 'tagline', key: 'header.tagline', label: 'Descrizione', style: 'text-xs opacity-80' }
  ] as const;

  constructor() {
    effect(onCleanup => {
      if (!this.sheets()) return;
      const report = this.report(), look = this.look();
      let active = true;
      onCleanup(() => { active = false; });
      this.failed.set(false);
      this.pages.set([]);
      import('../vracu.print-layout').then(m => m.layoutReport(report, look))
        .then(pages => { if (active) this.pages.set(pages); })
        .catch(() => { if (active) this.failed.set(true); });
    });
  }

  jumpToSheet(id: string) {
    document.querySelector(`app-print-page [data-heading="${id}"]`)?.scrollIntoView({ block: 'start' });
  }

  status(draft: boolean) { return draft ? 'BOZZA / DATI DA VERIFICARE' : 'RELAZIONE TECNICA'; }
  custom(key: string) { return hasReportTextOverride(this.s.data().reportTextOverrides, 'report', key); }
  jump(id: string) { document.getElementById(id)?.scrollIntoView({ block: 'start' }); }
}

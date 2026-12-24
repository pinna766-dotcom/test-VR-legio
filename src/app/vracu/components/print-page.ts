import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { baseline, cellOffset, printGeometry, sheet, type PrintPage, type PrintTable } from '../vracu.print-model';
import type { ResolvedReportStyle } from '../vracu.report-style';

/** The layout already wrapped the text: only turn rows and cells into page coordinates. */
function positionTable(table: PrintTable) {
  let y = table.y;
  const rows = table.rows.map(row => {
    let x = sheet.left;
    const cells = row.cells.map((cell, index) => {
      const width = table.columns[index], left = x;
      x += width;
      return { ...cell, width, x: left, top: y + cellOffset(row, cell, table.lineHeight) };
    });
    const top = y;
    y += row.height;
    return { ...row, y: top, cells };
  });
  return { ...table, rows };
}

/** One sheet of the final report, with the same lines and positions as the PDF. */
@Component({
  selector: 'app-print-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = page();
    @let c = look().color;
    @let running = look().size.running;
    <svg xmlns="http://www.w3.org/2000/svg" [attr.viewBox]="viewBox" role="group" [attr.aria-label]="p.pagination"
      [attr.font-family]="look().css" [attr.font-size]="running" [attr.fill]="'#' + c.muted">
      @for (item of items(); track $index) {
        @switch (item.kind) {
          @case ('box') {
            <rect [attr.x]="item.x" [attr.y]="item.y" [attr.width]="item.width" [attr.height]="item.height" [attr.fill]="'#' + item.color" />
          }
          @case ('text') {
            @let first = item.y + baseline(item.lineHeight, item.size);
            <g [attr.font-size]="item.size" [attr.font-weight]="item.bold ? 700 : 400" [attr.fill]="'#' + item.color"
              [attr.data-heading]="item.heading?.id" [attr.data-toc]="item.toc?.id" [attr.role]="item.toc ? 'link' : null"
              [attr.tabindex]="item.toc ? 0 : null" [attr.aria-label]="item.toc ? item.toc.text + ', pagina ' + item.right : null"
              (click)="open(item.toc?.id)" (keydown.enter)="open(item.toc?.id)">
              @if (item.toc) {
                <rect [attr.x]="item.x" [attr.y]="item.y" [attr.width]="right - item.x" [attr.height]="item.height" fill="transparent" />
              }
              @if (item.bullet === 'start') {
                <circle [attr.cx]="item.x - grid.bulletIndent" [attr.cy]="item.y + item.lineHeight / 2" [attr.r]="grid.bulletRadius" />
              }
              @for (line of item.lines; track $index) {
                <text [attr.x]="item.x" [attr.y]="first + $index * item.lineHeight" [attr.text-anchor]="item.align ? 'end' : null">{{line.text}}</text>
              }
              @if (item.right) {
                <text [attr.x]="right" [attr.y]="first" text-anchor="end" [attr.font-size]="item.rightSize ?? item.size"
                  [attr.fill]="'#' + (item.toc ? item.color : c.muted)" [attr.font-weight]="item.toc && item.bold ? 700 : 400">{{item.right}}</text>
              }
            </g>
          }
          @case ('rule') {
            <line [attr.x1]="sheet.left" [attr.x2]="right" [attr.y1]="item.y" [attr.y2]="item.y"
              [attr.stroke]="'#' + (item.strong ? c.accent : c.rule)" [attr.stroke-width]="item.strong ? grid.strongRuleWidth : grid.ruleWidth" />
          }
          @case ('table') {
            @for (row of item.rows; track $index) {
              @for (cell of row.cells; track $index) {
                <g [attr.font-size]="item.size" [attr.font-weight]="cell.bold ? 700 : 400" [attr.fill]="'#' + (row.header ? c.headText : c.ink)">
                  <rect [attr.x]="cell.x" [attr.y]="row.y" [attr.width]="cell.width" [attr.height]="row.height"
                    [attr.fill]="'#' + row.fill" [attr.stroke]="'#' + c.rule" [attr.stroke-width]="grid.cellBorderWidth" />
                  @for (line of cell.lines; track $index) {
                    <text [attr.x]="cell.x + sheet.padX"
                      [attr.y]="cell.top + baseline(item.lineHeight, item.size) + $index * item.lineHeight">{{line.text}}</text>
                  }
                  @if (cell.image; as image) {
                    <image [attr.href]="image.url" [attr.x]="cell.x + (cell.width - image.width) / 2"
                      [attr.y]="cell.top + cell.lines.length * item.lineHeight" [attr.width]="image.width" [attr.height]="image.height"
                      role="img" aria-label="Firma" />
                  }
                </g>
              }
            }
          }
          @case ('photo') {
            <image [attr.href]="item.url" [attr.x]="item.x" [attr.y]="item.y" [attr.width]="item.width" [attr.height]="item.height"
              role="img" [attr.aria-label]="item.alt" />
          }
        }
      }
      @if (p.number > 1) {
        <text [attr.x]="sheet.left" [attr.y]="grid.headerBaseline">{{p.header}}</text>
        <text [attr.x]="right" [attr.y]="grid.headerBaseline" text-anchor="end" font-weight="700" [attr.fill]="'#' + c.title">RELAZIONE TECNICA</text>
        <line [attr.x1]="sheet.left" [attr.x2]="right" [attr.y1]="grid.headerRule" [attr.y2]="grid.headerRule"
          [attr.stroke]="'#' + c.rule" [attr.stroke-width]="grid.ruleWidth" />
      }
      <line [attr.x1]="sheet.left" [attr.x2]="right" [attr.y1]="grid.footerRule" [attr.y2]="grid.footerRule"
        [attr.stroke]="'#' + c.rule" [attr.stroke-width]="grid.ruleWidth" />
      <text [attr.x]="sheet.left" [attr.y]="grid.footerBaseline">{{p.footer}}</text>
      <text [attr.x]="right" [attr.y]="grid.footerBaseline" text-anchor="end">{{p.pagination}}</text>
    </svg>
  `,
  styles: [`
    :host, svg { display: block; width: 100%; }
    svg { height: auto; background: white; font-kerning: none; font-variant-ligatures: none; }
    text { white-space: pre; user-select: text; }
    [role=link] { cursor: pointer; }
    [role=link]:hover text, [role=link]:focus-visible text { text-decoration: underline; }
  `]
})
export class PrintPageView {
  readonly page = input.required<PrintPage>();
  readonly look = input.required<ResolvedReportStyle>();
  readonly jump = output<string>();
  readonly sheet = sheet;
  readonly viewBox = `0 0 ${sheet.width} ${sheet.height}`;
  readonly grid = printGeometry;
  readonly right = printGeometry.right;
  readonly baseline = baseline;
  readonly items = computed(() => this.page().items.map(item => item.kind === 'table' ? positionTable(item) : item));

  open(id?: string) { if (id) this.jump.emit(id); }
}

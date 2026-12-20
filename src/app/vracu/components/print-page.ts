import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { baseline, printGeometry, sheet, type PrintPage, type PrintTable, type PrintText } from '../vracu.print-model';
import { reportColor, reportFont, reportSize } from '../vracu.report-style';

// The text is already wrapped by the document layout. Only translate each
// row and cell to its page coordinates, without measuring any browser text.
function positionTable(table: PrintTable) {
  let y = table.y;
  const rows = table.rows.map(row => {
    let x = sheet.left;
    const cells = row.cells.map((cell, index) => {
      const width = table.columns[index];
      const positioned = { ...cell, width, x };
      x += width;
      return positioned;
    });
    const positioned = { ...row, y, cells };
    y += row.height;
    return positioned;
  });
  return { ...table, rows };
}

@Component({
  selector: 'app-print-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './print-page.html',
  styles: [`
    :host, svg { display: block; width: 100%; }
    svg {
      height: auto; background: white; print-color-adjust: exact;
      font-variant-numeric: normal; font-feature-settings: normal; font-kerning: none;
      font-variant-ligatures: none;
    }
    text { white-space: pre; user-select: text; }
    @media screen {
      [tabindex] { cursor: pointer; }
      [tabindex]:hover text, [tabindex]:focus-visible text { fill: #075985; text-decoration: underline; }
      [tabindex]:focus-visible { outline: 1px solid #075985; outline-offset: 2px; }
    }
    @media print { [tabindex] { outline: none; } }
  `]
})
export class PrintPageView {
  readonly page = input.required<PrintPage>();
  readonly jump = output<string>();
  readonly edit = output<string>();
  readonly sheet = sheet;
  readonly viewBox = `0 0 ${sheet.width} ${sheet.height}`;
  readonly grid = printGeometry;
  readonly right = printGeometry.right;
  readonly color = reportColor;
  readonly font = reportFont;
  readonly running = reportSize.running;
  readonly items = computed(() => this.page().items.map(item => item.kind === 'table' ? positionTable(item) : item));

  readonly baseline = baseline;

  editKey(item: PrintText) {
    return item.heading ? 'final.' + item.heading.id : item.editKey;
  }

  activate(item: PrintText, event: Event): void {
    if (item.toc) {
      event.preventDefault();
      this.jump.emit(item.toc.id);
    } else {
      const key = this.editKey(item);
      if (key) {
        event.preventDefault();
        this.edit.emit(key);
      }
    }
  }
}

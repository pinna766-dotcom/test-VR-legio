import type { jsPDF } from 'jspdf';
import { builtInFontText } from './vracu.pdf-fonts';
import { baseline, bodyWidth, cellOffset, printGeometry as grid, sheet, type PrintImage, type PrintPage, type PrintTable } from './vracu.print-model';
import type { ResolvedReportStyle } from './vracu.report-style';

export interface PdfWriter {
  /** Optional content is registered and selected at the point where it is printed. */
  include?(id: string, title: string): boolean;
  chapter(n: number, title: string): void;
  section(num: string, title: string): void;
  label(title: string): void;
  paragraph(text: string): void;
  bullets(items: string[]): void;
  table(headers: string[], rows: string[][], widths?: number[]): void;
  note(text: string): void;
  ensure(height: number): void;
}

const { left, padX } = sheet;
const { right } = grid;

/** Draws the lines and page breaks already planned by the shared layout. */
export function drawReportPages(doc: jsPDF, font: string, pages: PrintPage[], look: ResolvedReportStyle): void {
  const c = look.color, pt = look.size;
  const destinations = new Map<string, { pageNumber: number; top: number }>();
  const index = pages.find(page => page.kind === 'index');
  for (const page of pages) for (const item of page.items) {
    if (item.kind === 'text' && item.heading) {
      destinations.set(item.heading.id, { pageNumber: page.number, top: Math.max(0, item.y - 8) });
    }
  }

  /** The built-in font lacks some characters: print the nearest readable form. */
  function write(text: string, x: number, y: number, align?: 'right'): void {
    doc.text(font === 'helvetica' ? builtInFontText(text) : text, x, y, align && { align });
  }

  function style(size: number, color: string, bold = false): void {
    doc.setFont(font, bold ? 'bold' : 'normal').setFontSize(size).setTextColor('#' + color);
  }

  function rule(y: number, strong = false): void {
    doc.setDrawColor('#' + (strong ? c.accent : c.rule)).setLineWidth(strong ? grid.strongRuleWidth : grid.ruleWidth).line(left, y, right, y);
  }

  function image(item: PrintImage, x: number, y: number): void {
    doc.addImage(item.url, x, y, item.width, item.height);
  }

  function table(t: PrintTable): void {
    let y = t.y;
    for (const row of t.rows) {
      let x = left;
      row.cells.forEach((cell, column) => {
        const width = t.columns[column];
        doc.setFillColor('#' + row.fill).setDrawColor('#' + c.rule).setLineWidth(grid.cellBorderWidth)
          .rect(x, y, width, row.height, 'FD');
        style(t.size, row.header ? c.headText : c.ink, cell.bold);
        const top = y + cellOffset(row, cell, t.lineHeight);
        cell.lines.forEach((line, i) => write(line.text, x + padX, top + baseline(t.lineHeight, t.size) + i * t.lineHeight));
        if (cell.image) image(cell.image, x + (width - cell.image.width) / 2, top + cell.lines.length * t.lineHeight);
        x += width;
      });
      y += row.height;
    }
  }

  for (const page of pages) {
    if (page.number > 1) {
      doc.addPage();
      style(pt.running, c.muted);
      write(page.header, left, grid.headerBaseline);
      // Same running head as Word: the document type, never a section name.
      style(pt.running, c.title, true);
      write('RELAZIONE TECNICA', right, grid.headerBaseline, 'right');
      rule(grid.headerRule);
      // Invisible shortcut back to the contents page.
      if (index && page.kind === 'body') {
        const width = doc.getTextWidth('RELAZIONE TECNICA') + 6;
        doc.link(right - width, 11, width, 25, { pageNumber: index.number });
      }
    }
    for (const item of page.items) {
      switch (item.kind) {
        case 'text': {
          const first = item.y + baseline(item.lineHeight, item.size);
          style(item.size, item.color, item.bold);
          if (item.bullet === 'start') {
            doc.setFillColor('#' + item.color).circle(item.x - grid.bulletIndent, item.y + item.lineHeight / 2, grid.bulletRadius, 'F');
          }
          item.lines.forEach((line, i) => write(line.text, item.x, first + i * item.lineHeight, item.align));
          if (item.right) {
            style(item.rightSize ?? item.size, item.toc ? item.color : c.muted, !!item.toc && item.bold);
            write(item.right, right, first, 'right');
          }
          const target = item.toc && destinations.get(item.toc.id);
          if (target) doc.link(left, item.y, bodyWidth, item.height, target);
          break;
        }
        case 'rule': rule(item.y, item.strong); break;
        case 'box': doc.setFillColor('#' + item.color).rect(item.x, item.y, item.width, item.height, 'F'); break;
        case 'table': table(item); break;
        case 'photo': image(item, item.x, item.y); break;
      }
    }
    rule(grid.footerRule);
    style(pt.running, c.muted);
    write(page.footer, left, grid.footerBaseline);
    write(page.pagination, right, grid.footerBaseline, 'right');
  }
}

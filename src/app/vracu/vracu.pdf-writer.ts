import type { jsPDF } from 'jspdf';
import { reportColor as c, reportSize as pt } from './vracu.report-style';
import { baseline, bodyWidth, printGeometry as grid, sheet, type PrintImage, type PrintPage, type PrintTable } from './vracu.print-model';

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

const { left, padX, padY } = sheet;
const { right } = grid;

/** Draw only the lines and page breaks already planned for the print preview. */
export function drawReportPages(doc: jsPDF, font: string, pages: PrintPage[]): void {
  const destinations = new Map<string, { pageNumber: number; top: number }>();
  const index = pages.find(page => page.kind === 'index');
  for (const page of pages) {
    for (const item of page.items) {
      if (item.kind === 'text' && item.heading) {
        destinations.set(item.heading.id, { pageNumber: page.number, top: Math.max(0, item.y - 8) });
      }
    }
  }

  function style(size: number, color: string, bold = false): void {
    doc.setFont(font, bold ? 'bold' : 'normal').setFontSize(size).setTextColor('#' + color);
  }

  function rule(y: number, strong = false): void {
    doc.setDrawColor('#' + (strong ? c.title : c.rule)).setLineWidth(strong ? grid.strongRuleWidth : grid.ruleWidth).line(left, y, right, y);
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
        style(t.size, row.header ? c.title : c.ink, cell.bold);
        const first = y + padY + baseline(t.lineHeight, t.size);
        cell.lines.forEach((line, i) => doc.text(line, x + padX, first + i * t.lineHeight));
        if (cell.image) {
          image(cell.image, x + (width - cell.image.width) / 2, y + padY + cell.lines.length * t.lineHeight);
        }
        x += width;
      });
      y += row.height;
    }
  }

  for (const page of pages) {
    if (page.number > 1) {
      doc.addPage();
      style(pt.running, c.muted);
      doc.text(page.header, left, grid.headerBaseline);
      style(pt.running, c.title, true);
      doc.text('RELAZIONE TECNICA', right, grid.headerBaseline, { align: 'right' });
      rule(grid.headerRule);
      if (index && page.kind === 'body') doc.link(left, 0, bodyWidth, grid.headerRule, { pageNumber: index.number, top: 0 });
    }
    for (const item of page.items) {
      switch (item.kind) {
        case 'text': {
          const first = item.y + baseline(item.lineHeight, item.size);
          style(item.size, item.color, item.bold);
          if (item.bullet) {
            doc.setFillColor('#' + item.color).circle(item.x - grid.bulletIndent, item.y + item.lineHeight / 2, grid.bulletRadius, 'F');
          }
          item.lines.forEach((line, i) => doc.text(line, item.x, first + i * item.lineHeight));
          if (item.right) {
            style(item.rightSize ?? item.size, item.toc ? item.color : c.muted, item.toc ? item.bold : page.kind === 'cover');
            doc.text(item.right, right, first, { align: 'right' });
          }
          const target = item.toc && destinations.get(item.toc.id);
          if (target) doc.link(left, item.y, bodyWidth, item.height, target);
          break;
        }
        case 'rule': rule(item.y, item.strong); break;
        case 'table': table(item); break;
        case 'photo': image(item, (sheet.width - item.width) / 2, item.y); break;
      }
    }
    rule(grid.footerRule);
    style(pt.running, c.muted);
    doc.text(page.footer, left, grid.footerBaseline);
    doc.text(page.pagination, right, grid.footerBaseline, { align: 'right' });
  }
}

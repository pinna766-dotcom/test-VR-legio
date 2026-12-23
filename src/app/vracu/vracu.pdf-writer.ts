import { reportDate, emphasizedColumn, fitColumns, resolveReportStyle, tableSize, type ResolvedReportStyle } from './vracu.report-style';
import { builtInFontText } from './vracu.pdf-fonts';
import type { FinalReport } from './vracu.final-report';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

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

const left = 17;
const top = 19;
const bottom = 17;

/** Footer text shared by the PDF and the Word file. */
export function runningFooter(footer: string, draft: boolean, label = ''): string {
  return [draft && 'BOZZA', label, footer].filter(Boolean).join('   /   ');
}

/** A single page cursor for text, AutoTable, photos, signatures and the linked contents page. */
export class ReportLayout {
  private y = top;
  private readonly width: number;
  private readonly height: number;
  private indexPage = 0;
  private readonly contents: { text: string; page: number; y: number; sub: boolean }[] = [];

  private readonly c: ResolvedReportStyle['color'];
  private readonly pt: ResolvedReportStyle['size'];
  private readonly gap: number;

  constructor(private readonly doc: jsPDF, private readonly font: string,
    private readonly look: ResolvedReportStyle = resolveReportStyle()) {
    this.c = look.color;
    this.pt = look.size;
    this.gap = look.space;
    this.width = doc.internal.pageSize.getWidth() - left * 2;
    this.height = doc.internal.pageSize.getHeight();
  }

  /** Text as the selected font can print it. */
  private printable(text: string): string {
    return this.font === 'helvetica' ? builtInFontText(text) : text;
  }

  private style(size: number, color: string, bold = false): void {
    this.doc.setFont(this.font, bold ? 'bold' : 'normal').setFontSize(size).setTextColor('#' + color);
  }

  private page(): void {
    this.doc.addPage();
    this.y = top;
  }

  ensure(height: number): void {
    if (this.y + height > this.height - bottom && this.y > top) this.page();
  }

  private lines(text: string, width: number): string[] {
    return this.doc.splitTextToSize(this.printable(text.trim()), width);
  }

  private singleLine(text: string, width: number): string {
    const lines = this.lines(text.replace(/\s+/g, ' '), width - 4);
    return lines.length > 1 ? lines[0].trimEnd() + '…' : (lines[0] || '');
  }

  private block(text: string, size: number, color: string, bold = false, indent = 0): void {
    if (!text?.trim()) return;
    this.style(size, color, bold);
    const lines = this.lines(text, this.width - indent);
    const step = size * 0.465;
    this.ensure(Math.min(3, lines.length) * step);
    for (const [i, line] of lines.entries()) {
      this.ensure(step);
      if (indent && !i) this.doc.setFillColor('#' + this.c.ink).circle(left + 1.7, this.y + step * 0.53, 0.64, 'F');
      this.doc.text(line, left + indent, this.y + step * 0.76);
      this.y += step;
    }
    this.y += 2.2 * this.gap;
  }

  paragraph(text: string): void { this.block(text, this.pt.body, this.c.ink); }
  note(text: string): void { this.block(text, this.pt.note, this.c.muted); }
  bullets(items: string[]): void {
    for (const item of items) this.block(item, this.pt.body, this.c.ink, false, 5);
  }
  label(title: string): void {
    this.ensure(32);
    this.block(title, this.pt.label, this.c.title, true);
  }

  heading(text: string, sub = false, annex = false): void {
    if (annex) this.page();
    const size = sub ? this.pt.section : this.pt.chapter;
    this.style(size, this.c.title, true);
    const lines = this.lines(text, this.width);
    const step = size * 0.465;
    const h = step * lines.length;
    this.ensure(h + (sub ? 36 : 50));
    if (this.y > top) this.y += (sub ? 2 : 4) * this.gap;
    this.contents.push({ text, sub, page: this.doc.getNumberOfPages(), y: this.y });
    lines.forEach((line, i) => this.doc.text(line, left, this.y + (i + 0.8) * step));
    this.y += h;
    if (!sub) {
      this.y += 1.8;
      this.rule(this.y, true);
    }
    this.y += 3 * this.gap;
  }

  private rule(y: number, strong = false) {
    this.doc.setDrawColor('#' + (strong ? this.c.accent : this.c.rule)).setLineWidth(strong ? 0.34 : 0.18)
      .line(left, y, left + this.width, y);
  }

  table(headers: string[], rows: string[][], widths?: number[]): void {
    if (!rows.length) return;
    const weights = widths || headers.map(() => 1);
    const size = tableSize(headers.length, this.pt);
    // Una parola più larga della colonna verrebbe spezzata a metà: la colonna si allarga a spese delle altre.
    const widest = (text: string, bold: boolean) => {
      this.style(size, this.c.ink, bold);
      return Math.max(0, ...this.printable(text).split(/\s+/).map(word => this.doc.getTextWidth(word)));
    };
    const cols = fitColumns(weights, this.width, headers.map((h, i) => 3.9 + Math.max(widest(h, true),
      ...rows.map(row => widest(String(row[i] ?? ''), emphasizedColumn(h))))));
    const rowHeight = (row: string[], bold: boolean) => {
      this.style(size, this.c.ink, bold);
      return 4 + Math.max(...row.map((v, i) => this.lines(String(v ?? ''), cols[i] - 4).length)) * size * 0.42;
    };
    this.ensure(rowHeight(headers, true) + rowHeight(rows[0], false));
    autoTable(this.doc, {
      startY: this.y, head: [headers.map(h => this.printable(h))], body: rows.map(row => row.map(v => this.printable(String(v ?? '')))),
      margin: { left, right: left, top, bottom }, theme: 'grid', rowPageBreak: 'avoid',
      styles: {
        font: this.font, fontSize: size, textColor: '#' + this.c.ink, lineColor: '#' + this.c.rule,
        lineWidth: 0.14, cellPadding: 1.7, valign: 'middle', overflow: 'linebreak'
      },
      headStyles: { fillColor: '#' + this.c.head, textColor: '#' + this.c.headText, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: '#' + this.c.alternate },
      columnStyles: Object.fromEntries(cols.map((cellWidth, i) => [i, { cellWidth }])),
      didParseCell: ({ section, column, cell }) => {
        if (section === 'body' && emphasizedColumn(headers[column.index])) cell.styles.fontStyle = 'bold';
      }
    });
    this.y = (this.doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4.5;
  }

  cover({ title, subtitle, tagline, organization, structure, address, details, notices, draft }: FinalReport): void {
    const doc = this.doc, right = left + this.width, look = this.look;
    const status = draft ? 'BOZZA   /   DATI DA VERIFICARE' : 'RELAZIONE TECNICA';
    if (look.cover === 'fascia') {
      // A full-bleed band with identity, title and subtitle in the paper colour.
      this.style(this.pt.title, this.c.bandText, true);
      const titleLines = this.lines(title, this.width);
      this.style(this.pt.subtitle, this.c.bandText, true);
      const subLines = this.lines(subtitle, this.width);
      const bandHeight = 44 + titleLines.length * this.pt.title * 0.465 + subLines.length * this.pt.subtitle * 0.465;
      doc.setFillColor('#' + this.c.band).rect(0, 0, doc.internal.pageSize.getWidth(), bandHeight, 'F');
      this.style(this.pt.identity, this.c.bandText, true);
      doc.text('VRACU', left, 20);
      this.style(this.pt.note, this.c.bandText, true);
      doc.text(status, right, 20, { align: 'right' });
      if (look.label) doc.text(this.printable(look.label), right, 25, { align: 'right' });
      this.y = 34;
      this.block(title, this.pt.title, this.c.bandText, true);
      this.block(subtitle, this.pt.subtitle, this.c.bandText, true);
      this.y = bandHeight + 6;
      if (this.image(look.logo, left, this.y, 40, 16)) this.y += 19;
      this.block(organization, this.pt.note, this.c.muted);
      this.block(tagline, this.pt.note, this.c.muted);
      this.y += 6;
    } else {
      this.style(this.pt.identity, this.c.title, true);
      doc.text('VRACU', left, 25);
      this.style(this.pt.note, this.c.muted, true);
      doc.text(status, right, 25, { align: 'right' });
      if (look.label) {
        this.style(this.pt.note, this.c.accent, true);
        doc.text(this.printable(look.label), right, 29.5, { align: 'right' });
      }
      this.rule(31, true);
      this.y = 36;
      const logo = look.logo && this.image(look.logo, right - 45, this.y, 45, 18);
      this.block(organization, this.pt.note, this.c.muted);
      if (logo) this.y = Math.max(this.y, 56);
      this.y += 15 * this.gap;
      const from = this.y;
      this.block(title, this.pt.title, this.c.title, true);
      this.block(subtitle, this.pt.subtitle, this.c.ink, true);
      // Same vertical bar as the left border of the title paragraphs in Word.
      if (look.cover === 'istituzionale') doc.setFillColor('#' + this.c.band).rect(left - 5, from, 1.3, this.y - from - 2, 'F');
      this.block(tagline, this.pt.note, this.c.muted);
      this.y += 12 * this.gap;
    }
    this.ensure(47);
    this.rule(this.y);
    this.y += 5;
    this.block('STRUTTURA OGGETTO DI VALUTAZIONE', this.pt.note, this.c.muted, true);
    this.block(structure, this.pt.structure, this.c.title, true);
    this.block(address, this.pt.body, this.c.muted);
    this.y += 8;
    this.table(['Sopralluogo', 'Dati di riferimento'], details, [32, 68]);
    for (const notice of notices) this.note(notice);
    this.page();
    this.indexPage = doc.getNumberOfPages();
    this.page();
  }

  /** Fit the original aspect ratio inside the available space. Invalid media are reported in print. */
  private image(url: string, x: number, y: number, width: number, height: number): boolean {
    if (!/^data:image\/(?:png|jpe?g|webp);base64,/i.test(url)) return false;
    try {
      const props = this.doc.getImageProperties(url);
      const scale = Math.min(width / props.width, height / props.height);
      const w = props.width * scale, h = props.height * scale;
      this.doc.addImage(url, props.fileType, x + (width - w) / 2, y + (height - h) / 2, w, h);
      return true;
    } catch { return false; }
  }

  photo(number: number, title: string, url: string, caption: string): void {
    this.ensure(107);
    this.label('Foto ' + number + ' · ' + title);
    this.ensure(94);
    if (this.image(url, left, this.y, this.width, 82)) this.y += 85;
    else this.note('Immagine non riproducibile. Verificare il file originale.');
    this.paragraph(caption);
    this.y += 3;
  }

  signatures(people: { role: string; name: string; date: string; url: string }[]): void {
    const col = (this.width - 8) / 2;
    this.style(this.pt.note, this.c.ink);
    const names = people.map(p => this.lines([p.name, reportDate(p.date)].filter(Boolean).join(' · '), col));
    const h = Math.max(...names.map(lines => lines.length)) * 4.5;
    this.ensure(43 + h);
    this.label('Firme del sopralluogo');
    people.forEach((p, i) => {
      const x = left + i * (col + 8);
      this.style(this.pt.note, this.c.ink, true);
      this.doc.text(this.printable(p.role), x, this.y + 4);
      this.style(this.pt.note, this.c.ink);
      this.doc.text(names[i], x, this.y + 9);
      if (!this.image(p.url, x, this.y + 7 + h, col, 17) && p.url) {
        this.doc.text('Firma non riproducibile. Verificare l’originale.', x, this.y + 19 + h);
      }
      this.doc.setDrawColor('#' + this.c.rule).setLineWidth(0.2).line(x, this.y + 25 + h, x + col, this.y + 25 + h);
    });
    this.y += 31 + h;
  }

  finish(structure: string, date: string, footer: string, draft: boolean): void {
    const doc = this.doc, right = left + this.width;
    doc.setPage(this.indexPage);
    this.style(this.pt.contents, this.c.title, true);
    doc.text('Sommario', left, 26);
    this.style(this.pt.running, this.c.muted);
    doc.text('PAGINA', right, 26, { align: 'right' });
    const row = Math.min(9, (this.height - 54) / this.contents.length);
    let at = 37;
    for (const item of this.contents) {
      this.style(item.sub ? this.pt.subIndex : this.pt.index, item.sub ? this.c.muted : this.c.ink, !item.sub);
      const x = left + (item.sub ? 8 : 0);
      doc.text(this.singleLine(item.text, right - x - 11), x, at);
      doc.text(String(item.page), right, at, { align: 'right' });
      doc.link(left, at - row * 0.68, this.width, row, { pageNumber: item.page, top: item.y - 3 });
      at += row;
    }
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      this.style(this.pt.running, this.c.muted);
      if (i > 1) {
        this.rule(13);
        doc.text(this.singleLine(['VRACU', structure, reportDate(date)].filter(Boolean).join('   /   '), this.width - 38), left, 10);
        this.style(this.pt.running, this.c.title, true);
        // Same running head as Word: the document type, never a section name.
        doc.text('RELAZIONE TECNICA', right, 10, { align: 'right' });
        // Kept as an invisible shortcut back to the contents page, as before.
        if (i !== this.indexPage) {
          const w = doc.getTextWidth('RELAZIONE TECNICA') + 2;
          doc.link(right - w, 4, w, 9, { pageNumber: this.indexPage });
        }
      }
      this.style(this.pt.running, this.c.muted);
      this.rule(this.height - 13);
      doc.text(this.singleLine(runningFooter(footer, draft, this.look.label), this.width - 28), left, this.height - 8);
      doc.text('Pagina ' + i + ' di ' + total, right, this.height - 8, { align: 'right' });
    }
  }
}

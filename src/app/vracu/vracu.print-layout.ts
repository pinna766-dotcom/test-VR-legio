import { jsPDF } from 'jspdf';
import { printableImage, type FinalReport, type Signer } from './vracu.final-report';
import { registerInterPdfFont } from './vracu.pdf-fonts';
import { bodyBottom, bodyWidth, sheet, type PrintCell, type PrintImage, type PrintPage,
  type PrintRow, type PrintTable, type PrintText } from './vracu.print-model';
import { emphasizedColumn, reportColor as c, reportDate, reportSize as pt, tableSize } from './vracu.report-style';

type TextStyle = Partial<Pick<PrintText, 'size' | 'lineHeight' | 'color' | 'bold' | 'bullet' | 'heading' |
  'toc' | 'right' | 'rightSize' | 'editKey'>>;

const gap = 6;
const tableStart = sheet.top + 4;
const available = bodyBottom - tableStart;
const mm = 72 / 25.4;

// The same measured lines, row groups and explicit page boundaries feed
// the editable DOCX, the PDF and the browser's A4 sheets.
export async function layoutReport(report: FinalReport): Promise<PrintPage[]> {
  if (!report.contents.length) return [];
  const metrics = new jsPDF({ unit: 'pt', format: 'a4' });
  const font = await registerInterPdfFont(metrics);
  const pages: PrintPage[] = [];
  let page: PrintPage;
  let y = sheet.top;

  function newPage(kind: PrintPage['kind'] = page.kind) {
    y = sheet.top;
    page = { number: pages.length + 1, items: [], kind, header: '', footer: '', pagination: '' };
    pages.push(page);
    return page;
  }

  function ensure(height: number) {
    if (y + height > bodyBottom && page.items.length) newPage();
  }

  function wrap(text: string, width: number, size: number, bold: boolean): string[] {
    metrics.setFont(font, bold ? 'bold' : 'normal').setFontSize(size);
    // Allow for small variations in glyph metrics between desktop editors.
    return text.replace(/\r\n?/g, '\n').split('\n').flatMap(line =>
      line ? metrics.splitTextToSize(line, width * 0.96) as string[] : ['']);
  }

  function running(text: string, width: number) {
    const lines = wrap(text.replace(/\s+/gu, ' ').trim(), width - 8, pt.running, false);
    return lines[0].trimEnd() + (lines.length > 1 ? '…' : '');
  }

  function rule(strong = false) {
    page.items.push({ kind: 'rule', y, strong });
  }

  function text(value: string, style: TextStyle = {}, keep = 0, after = gap) {
    if (!value?.trim()) return;
    const { size = pt.body, bold = false, color = c.ink, lineHeight = Math.ceil(size * 1.36) } = style;
    const indent = style.bullet ? 15 : style.toc?.sub ? 22 : 0;
    const lines = wrap(value.trim(), bodyWidth - indent - (style.right ? 54 : 0), size, bold);
    const count = lines.length;
    ensure((style.heading || style.toc || keep ? count : Math.min(count, 3)) * lineHeight + keep);
    for (let start = 0; start < count;) {
      ensure(lineHeight);
      const n = Math.min(count - start, Math.floor((bodyBottom - y) / lineHeight));
      const height = n * lineHeight;
      page.items.push({ ...style, kind: 'text', x: sheet.left + indent, y, height, size, lineHeight,
        lines: lines.slice(start, start + n), bold, color, bullet: !!style.bullet && !start });
      start += n;
      y += height;
    }
    y += after;
  }

  const note: TextStyle = { color: c.muted, size: pt.note };
  const label: TextStyle = { color: c.title, size: pt.label, bold: true };

  async function image(url: string, maxWidth: number, maxHeight: number): Promise<PrintImage | undefined> {
    if (!url) return;
    const src = await printableImage(url);
    if (!/^data:image\/(?:png|jpe?g);base64,/i.test(src)) return;
    try {
      const props = metrics.getImageProperties(src);
      if (!(props.width > 0 && props.height > 0)) return;
      const scale = Math.min(maxWidth / props.width, maxHeight / props.height);
      return { url: src, width: props.width * scale, height: props.height * scale };
    } catch { return; }
  }

  function rowHeight(cells: PrintCell[], lineHeight: number) {
    return sheet.padY * 2 + Math.max(...cells.map(cell => cell.lines.length * lineHeight + (cell.image?.height ?? 0)));
  }

  function addTable(columns: number[], rows: PrintRow[], size: number, lineHeight: number) {
    const height = rows.reduce((sum, row) => sum + row.height, 0);
    const table: PrintTable = { kind: 'table', y: Math.max(y, tableStart), height, columns, rows, size, lineHeight };
    page.items.push(table);
    y = table.y + height + 10;
  }

  function table(headers: string[], values: string[][], weights = headers.map(() => 1)) {
    if (!values.length) return;
    const total = weights.reduce((sum, n) => sum + n, 0);
    const columns = weights.map(n => bodyWidth * n / total);
    const size = tableSize(headers.length);
    const lineHeight = size + 3.5;
    const row = (cells: PrintCell[], header: boolean, fill: string): PrintRow =>
      ({ cells, header, fill, height: rowHeight(cells, lineHeight) });
    const cells = (values: string[], header: boolean) => headers.map((title, col) => {
      const bold = header || emphasizedColumn(title);
      const lines = wrap(String(values[col] ?? ''), columns[col] - 2 * sheet.padX, size, bold);
      return { lines, bold };
    });
    const head = row(cells(headers, true), true, c.head);
    const maxLines = Math.max(1, Math.floor((available - head.height - 2 * sheet.padY) / lineHeight));
    const rows: PrintRow[] = [];
    for (const [i, valuesRow] of values.entries()) {
      const content = cells(valuesRow, false);
      const count = Math.max(...content.map(cell => cell.lines.length));
      // A single, very long note may need more than a full sheet. Slice all
      // columns at the same line and never duplicate their earlier values.
      const freeLines = Math.floor((bodyBottom - Math.max(y, tableStart) - head.height - 2 * sheet.padY) / lineHeight);
      const onlyHeadings = page.items.every(item => item.kind === 'rule' || (item.kind === 'text' && item.heading));
      const startHere = !i && freeLines >= 3 && (count > maxLines || onlyHeadings);
      for (let first = 0; first < count;) {
        const end = first + (first === 0 && startHere ? freeLines : maxLines);
        rows.push(row(content.map(cell => ({ ...cell, lines: cell.lines.slice(first, end) })),
          false, i % 2 ? c.alternate : c.paper));
        first = end;
      }
    }
    if (values.every(r => r.every(v => !v.trim()))) {
      ensure(rows.reduce((h, r) => h + r.height, head.height));
    }
    for (let i = 0; i < rows.length;) {
      ensure(head.height + rows[i].height);
      let h = head.height;
      const start = i;
      do { h += rows[i++].height; }
      while (i < rows.length && Math.max(y, tableStart) + h + rows[i].height <= bodyBottom);
      addTable(columns, [head, ...rows.slice(start, i)], size, lineHeight);
    }
  }

  async function signatures(people: Signer[]) {
    const column = bodyWidth / people.length, width = column - 2 * sheet.padX;
    const lineHeight = 12.5;
    const cells = await Promise.all(people.map(async p => {
      const picture = await image(p.url, width - 6, 46);
      const lines = [p.role, [p.name, reportDate(p.date)].filter(Boolean).join(' · ')].flatMap(v => wrap(v, width, pt.note, false));
      if (p.url && !picture) lines.push(...wrap('Firma non riproducibile. Verificare l’originale.', width, pt.note, false));
      return { lines, bold: false, image: picture };
    }));
    const height = Math.max(76, rowHeight(cells, lineHeight));
    text('Firme del sopralluogo', label, height + gap);
    addTable(people.map(() => column), [{ cells, height, header: false, fill: c.paper }], pt.note, lineHeight);
  }

  newPage('cover');
  text('VRACU', { ...label, size: pt.identity, rightSize: pt.note,
    right: report.draft ? 'BOZZA   /   DATI DA VERIFICARE' : 'RELAZIONE TECNICA' }, 0, 10);
  rule(true);
  y += 14;
  text(report.organization, note);
  y += 38;
  text(report.title, { ...label, size: pt.title, editKey: 'header.title' }, 36);
  text(report.subtitle, { bold: true, size: pt.subtitle, editKey: 'header.subtitle' });
  text(report.tagline, { ...note, editKey: 'header.tagline' });
  y += 35;
  ensure(95);
  rule();
  y += 13;
  text('STRUTTURA OGGETTO DI VALUTAZIONE', { ...note, bold: true });
  text(report.structure, { ...label, size: pt.structure });
  text(report.address, note);
  y += 16;
  table(['Sopralluogo', 'Dati di riferimento'], report.details, [32, 68]);
  for (const notice of report.notices) text(notice, note);

  // Reserve the contents before laying out the body. Page references are
  // filled only after tables, photos and annexes have been paginated.
  newPage('index');
  text('Sommario', { ...label, size: pt.contents, right: 'PAGINA', rightSize: pt.running }, 0, 17);
  const toc = new Map<string, PrintText>();
  for (const h of report.contents) {
    text(h.text, { toc: h, size: h.sub ? pt.subIndex : pt.index, lineHeight: 15,
      color: h.sub ? c.muted : c.ink, bold: !h.sub, right: ' ' }, 0, 7);
    const entry = pages[pages.length - 1].items.at(-1);
    if (entry?.kind === 'text') toc.set(h.id, entry);
  }
  newPage('body');
  for (const [i, b] of report.blocks.entries()) {
    switch (b.kind) {
      case 'heading': {
        if (b.annex && pages[pages.length - 1].items.length) newPage();
        const size = b.sub ? pt.section : pt.chapter;
        ensure((b.sub ? 95 : 135) + Math.ceil(size * 1.36) * wrap(b.text, bodyWidth, size, true).length);
        if (y > sheet.top) y += b.sub ? 5 : 10;
        text(b.text, { ...label, size, heading: b }, 0, b.sub ? 7 : 5);
        const entry = toc.get(b.id);
        if (entry) entry.right = String(pages.length);
        if (!b.sub) { rule(true); y += 9; }
        break;
      }
      case 'editorial': text(b.text, { editKey: b.key }); break;
      case 'paragraph': text(b.text); break;
      case 'note': text(b.text, note, report.blocks[i + 1]?.kind === 'table' ? 65 : 0); break;
      case 'label': text(b.text, label, 66); break;
      case 'bullets': for (const item of b.items) text(item, { bullet: true }); break;
      case 'ensure': {
        const title = report.blocks[i + 1], info = report.blocks[i + 2];
        const register = title?.kind === 'label' && info?.kind === 'note';
        const min = register ? wrap(title.text, bodyWidth, pt.label, true).length * 15 +
          wrap(info.text, bodyWidth, pt.note, false).length * 13 + 154 : 0;
        ensure(Math.max(b.height * mm, min));
        break;
      }
      case 'table': table(b.headers, b.rows, b.widths); break;
      case 'signatures': await signatures(b.people); break;
      case 'photo': {
        const picture = await image(b.url, bodyWidth, 232);
        const caption = Math.min(3, wrap(b.caption || '', bodyWidth, pt.body, false).length) * 15;
        text('Foto ' + b.number + ' · ' + b.title, label, (picture?.height ?? 18) + caption + gap * 2);
        if (picture) {
          pages[pages.length - 1].items.push({ ...picture, y, kind: 'photo', alt: b.title });
          y += picture.height + gap;
        } else text('Immagine non riproducibile. Verificare il file originale.', note);
        text(b.caption);
        y += gap;
        break;
      }
    }
  }
  const header = running(['VRACU', report.structure, reportDate(report.date)].filter(Boolean).join('   /   '), bodyWidth - 114);
  const footer = running((report.draft ? 'BOZZA   /   ' : '') + report.footer, bodyWidth - 85);
  for (const p of pages) {
    p.header = p.number === 1 ? '' : header;
    p.footer = footer;
    p.pagination = 'Pagina ' + p.number + ' di ' + pages.length;
  }
  return pages;
}

import { jsPDF } from 'jspdf';
import { printableImage, type FinalReport, type Signer } from './vracu.final-report';
import { registerReportPdfFont } from './vracu.pdf-fonts';
import { baseline, bodyBottom, bodyWidth, printGeometry, sheet, type PrintCell, type PrintImage, type PrintLine, type PrintPage,
  type PrintRow, type PrintTable, type PrintText } from './vracu.print-model';
import { emphasizedColumn, fitColumns, reportDate, resolveReportStyle, tableSize } from './vracu.report-style';

type TextStyle = Partial<Pick<PrintText, 'size' | 'lineHeight' | 'color' | 'bold' | 'heading' | 'toc' | 'right' | 'rightSize'>> & { bullet?: boolean };

const mm = 72 / 25.4;
const half = (n: number) => Math.round(n * 2) / 2;
const lineOf = (size: number) => half(size * 1.32);
/** Lines are measured a little short, because Word and the browser space the glyphs slightly differently. */
const tolerance = 0.96;

/** Footer text shared by the preview, the PDF and the Word file. */
export function runningFooter(footer: string, draft: boolean, label = ''): string {
  return [draft && 'BOZZA', label, footer].filter(Boolean).join('   /   ');
}

/** The same lines, row groups and page breaks feed the A4 preview, the PDF and the Word file. */
export async function layoutReport(report: FinalReport, look = resolveReportStyle()): Promise<PrintPage[]> {
  if (!report.contents.length) return [];
  const { color: c, size: pt, space } = look;
  const gap = 6.2 * space;
  const metrics = new jsPDF({ unit: 'pt', format: 'a4' });
  const font = await registerReportPdfFont(metrics, look.font, look.fontFiles);
  const pages: PrintPage[] = [];
  let page: PrintPage;
  let y = sheet.top;

  function newPage(kind: PrintPage['kind'] = page.kind) {
    y = sheet.top;
    page = { number: pages.length + 1, items: [], kind, header: '', footer: '', pagination: '' };
    pages.push(page);
  }

  function ensure(height: number) {
    if (y + height > bodyBottom && page.items.length) newPage();
  }

  function wrap(text: string, width: number, size: number, bold: boolean): PrintLine[] {
    metrics.setFont(font, bold ? 'bold' : 'normal').setFontSize(size);
    return text.replace(/\r\n?/g, '\n').split('\n').flatMap(source => {
      const parts = source ? metrics.splitTextToSize(source, width * tolerance) as string[] : [''];
      let at = 0;
      return parts.map((part, i): PrintLine => {
        at += part.length;
        if (i === parts.length - 1) return { text: part, end: '\n' };
        const end = source[at] === ' ' ? ' ' : '';
        at += end.length;
        return { text: part, end };
      });
    });
  }

  function running(text: string, width: number) {
    const lines = wrap(text.replace(/\s+/gu, ' ').trim(), width, pt.running, false);
    return lines[0].text.trimEnd() + (lines.length > 1 ? '…' : '');
  }

  function rule(strong = false) { page.items.push({ kind: 'rule', y, strong }); }

  /** `keep` is the height that must follow the text on the same page. */
  function text(value: string, style: TextStyle = {}, keep = 0, after = gap) {
    if (!value?.trim()) return;
    const { bullet, ...rest } = style;
    const { size = pt.body, bold = false, color = c.ink, lineHeight = lineOf(size) } = style;
    const indent = bullet ? 14.2 : style.toc?.sub ? 22.7 : 0;
    const lines = wrap(value.trim(), bodyWidth - indent - (style.right ? 54 : 0), size, bold);
    const count = lines.length;
    ensure((style.heading || style.toc || keep ? count : Math.min(count, 3)) * lineHeight + keep);
    for (let start = 0; start < count;) {
      ensure(lineHeight);
      const n = Math.max(1, Math.min(count - start, Math.floor((bodyBottom - y) / lineHeight)));
      const height = n * lineHeight;
      page.items.push({ ...rest, kind: 'text', x: sheet.left + indent, y, height, size, lineHeight, bold, color,
        lines: lines.slice(start, start + n), bullet: bullet ? (start ? 'more' : 'start') : undefined });
      start += n;
      y += height;
    }
    y += after;
  }

  /** One line of the cover at a fixed baseline. */
  function mark(value: string, at: number, size: number, color: string, right = false) {
    if (!value) return;
    const lineHeight = lineOf(size);
    page.items.push({ kind: 'text', x: right ? printGeometry.right : sheet.left, align: right ? 'right' : undefined,
      y: at - baseline(lineHeight, size), height: lineHeight, lineHeight, size, color, bold: true,
      lines: [{ text: value, end: '\n' }] });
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

  const rowHeight = (cells: PrintCell[], lineHeight: number) =>
    sheet.padY * 2 + Math.max(...cells.map(cell => cell.lines.length * lineHeight + (cell.image?.height ?? 0)));

  function addTable(columns: number[], rows: PrintRow[], size: number, lineHeight: number) {
    const height = rows.reduce((sum, row) => sum + row.height, 0);
    const table: PrintTable = { kind: 'table', y, height, columns, rows, size, lineHeight };
    page.items.push(table);
    y += height + 12;
  }

  function table(headers: string[], values: string[][], weights = headers.map(() => 1)) {
    if (!values.length) return;
    const size = tableSize(headers.length, pt);
    const lineHeight = half(size * 1.2);
    // No column narrower than its longest word, or the word would be split.
    const widest = (value: string, bold: boolean) => {
      metrics.setFont(font, bold ? 'bold' : 'normal').setFontSize(size);
      return Math.max(0, ...value.split(/\s+/).map(word => metrics.getTextWidth(word)));
    };
    const columns = fitColumns(weights, bodyWidth, headers.map((h, i) => 2 * sheet.padX + 0.5 + Math.max(widest(h, true),
      ...values.map(row => widest(String(row[i] ?? ''), emphasizedColumn(h)))) / tolerance));
    const row = (cells: PrintCell[], header: boolean, fill: string): PrintRow =>
      ({ cells, header, fill, height: rowHeight(cells, lineHeight) });
    const cells = (texts: string[], header: boolean) => headers.map((title, col) => {
      const bold = header || emphasizedColumn(title);
      return { bold, lines: wrap(String(texts[col] ?? ''), columns[col] - 2 * sheet.padX, size, bold) };
    });
    const head = row(cells(headers, true), true, c.head);
    const linesIn = (height: number) => Math.floor((height - head.height - 2 * sheet.padY) / lineHeight);
    const maxLines = Math.max(1, linesIn(bodyBottom - sheet.top));
    const rows: PrintRow[] = [];
    for (const [i, valuesRow] of values.entries()) {
      const content = cells(valuesRow, false);
      const count = Math.max(...content.map(cell => cell.lines.length));
      // A row taller than a sheet is sliced at the same line in every column, starting below its heading.
      const freeLines = linesIn(bodyBottom - y);
      const first = !i && count > maxLines && freeLines >= 3 ? freeLines : maxLines;
      for (let from = 0, to = first; from < count; from = to, to += maxLines) {
        rows.push(row(content.map(cell => ({ ...cell, lines: cell.lines.slice(from, to) })), false, i % 2 ? c.alternate : c.paper));
      }
    }
    // The blank rows of a register form stay together with their heading.
    if (values.every(r => r.every(v => !v.trim()))) ensure(rows.reduce((h, r) => h + r.height, head.height));
    for (let i = 0; i < rows.length;) {
      ensure(head.height + rows[i].height);
      let height = head.height;
      const start = i;
      do { height += rows[i++].height; }
      while (i < rows.length && y + height + rows[i].height <= bodyBottom);
      addTable(columns, [head, ...rows.slice(start, i)], size, lineHeight);
    }
  }

  async function signatures(people: Signer[]) {
    if (!people.length) return;
    const column = bodyWidth / people.length, width = column - 2 * sheet.padX;
    const lineHeight = lineOf(pt.note);
    const cells = await Promise.all(people.map(async (p): Promise<PrintCell> => {
      const picture = await image(p.url, width - 6, 48);
      const lines = [p.role, [p.name, reportDate(p.date)].filter(Boolean).join(' · ')].flatMap(v => wrap(v, width, pt.note, false));
      if (p.url && !picture) lines.push(...wrap('Firma non riproducibile. Verificare l’originale.', width, pt.note, false));
      return { lines, bold: false, image: picture };
    }));
    const height = Math.max(82, rowHeight(cells, lineHeight));
    text('Firme del sopralluogo', label, height + gap);
    addTable(people.map(() => column), [{ cells, height, header: false, fill: c.paper }], pt.note, lineHeight);
  }

  async function cover() {
    newPage('cover');
    const status = report.draft ? 'BOZZA   /   DATI DA VERIFICARE' : 'RELAZIONE TECNICA';
    const right = printGeometry.right;
    if (look.cover === 'fascia') {
      const band = { kind: 'box' as const, x: 0, y: 0, width: sheet.width, height: 0, color: c.band };
      page!.items.push(band);
      mark('VRACU', 20 * mm, pt.identity, c.bandText);
      mark(status, 20 * mm, pt.note, c.bandText, true);
      mark(look.label, 25 * mm, pt.note, c.bandText, true);
      y = 34 * mm;
      text(report.title, { size: pt.title, bold: true, color: c.bandText });
      text(report.subtitle, { size: pt.subtitle, bold: true, color: c.bandText });
      // A title of several pages leaves the band on the first one only.
      band.height = page!.number === 1 ? y + 4 * mm : sheet.height;
      y += 10 * mm;
      const logo = await image(look.logo, 40 * mm, 16 * mm);
      if (logo) {
        page!.items.push({ ...logo, kind: 'photo', x: sheet.left, y, alt: 'Logo dello studio' });
        y += 19 * mm;
      }
      text(report.organization, note);
      text(report.tagline, note);
      y += 6 * mm;
    } else {
      mark('VRACU', 25 * mm, pt.identity, c.title);
      mark(status, 25 * mm, pt.note, c.muted, true);
      mark(look.label, 29.5 * mm, pt.note, c.accent, true);
      y = 31 * mm;
      rule(true);
      y = 36 * mm;
      const logo = await image(look.logo, 45 * mm, 18 * mm);
      if (logo) page!.items.push({ ...logo, kind: 'photo', x: right - logo.width, y, alt: 'Logo dello studio' });
      text(report.organization, note);
      if (logo) y = Math.max(y, 56 * mm);
      y += 15 * mm * space;
      const from = y, sheetOfTitle = page!;
      text(report.title, { ...label, size: pt.title });
      text(report.subtitle, { bold: true, size: pt.subtitle });
      if (look.cover === 'istituzionale' && sheetOfTitle === page!) {
        page!.items.push({ kind: 'box', x: sheet.left - 14, y: from, width: 3.7, height: y - from - 5, color: c.band });
      }
      text(report.tagline, note);
      y += 12 * mm * space;
    }
    ensure(47 * mm);
    rule();
    y += 5 * mm;
    text('STRUTTURA OGGETTO DI VALUTAZIONE', { ...note, bold: true });
    text(report.structure, { ...label, size: pt.structure });
    text(report.address, { color: c.muted });
    y += 8 * mm;
    table(['Sopralluogo', 'Dati di riferimento'], report.details, [32, 68]);
    for (const notice of report.notices) text(notice, note);
  }

  await cover();
  // The contents come before the body: the page numbers are filled in while the body is laid out.
  newPage('index');
  text('Sommario', { ...label, size: pt.contents, right: 'PAGINA', rightSize: pt.running }, 0, 17);
  const entryHeight = lineOf(pt.index);
  const entryGap = Math.min(9, Math.max(2, (bodyBottom - y) / report.contents.length - entryHeight - 0.5));
  const toc = new Map<string, PrintText>();
  for (const h of report.contents) {
    text(h.text, { toc: h, size: h.sub ? pt.subIndex : pt.index, lineHeight: entryHeight,
      color: h.sub ? c.muted : c.ink, bold: !h.sub, right: ' ' }, 0, entryGap);
    const entry = page!.items.at(-1);
    if (entry?.kind === 'text') toc.set(h.id, entry);
  }
  newPage('body');
  for (const [i, b] of report.blocks.entries()) {
    switch (b.kind) {
      case 'heading': {
        if (b.annex && page!.items.length) newPage();
        const size = b.sub ? pt.section : pt.chapter;
        ensure((b.sub ? 36 : 50) * mm + lineOf(size) * wrap(b.text, bodyWidth, size, true).length);
        if (y > sheet.top) y += (b.sub ? 2 : 4) * mm * space;
        text(b.text, { ...label, size, heading: b }, 0, b.sub ? 3 * mm * space : 5);
        const entry = toc.get(b.id);
        if (entry) entry.right = String(pages.length);
        if (!b.sub) { rule(true); y += 3 * mm * space; }
        break;
      }
      case 'editorial':
      case 'paragraph': text(b.text); break;
      case 'note': text(b.text, note, report.blocks[i + 1]?.kind === 'table' ? 65 : 0); break;
      case 'label': text(b.text, label, 66); break;
      case 'bullets': for (const item of b.items) text(item, { bullet: true }); break;
      case 'ensure': ensure(b.height * mm); break;
      case 'table': table(b.headers, b.rows, b.widths); break;
      case 'signatures': await signatures(b.people); break;
      case 'photo': {
        const picture = await image(b.url, bodyWidth, 82 * mm);
        const caption = Math.min(3, wrap(b.caption || '', bodyWidth, pt.body, false).length) * lineOf(pt.body);
        text('Foto ' + b.number + ' · ' + b.title, label, (picture?.height ?? 18) + caption + gap * 2);
        if (picture) {
          page!.items.push({ ...picture, kind: 'photo', x: (sheet.width - picture.width) / 2, y, alt: b.title });
          y += picture.height + gap;
        } else text('Immagine non riproducibile. Verificare il file originale.', note);
        text(b.caption);
        y += gap;
        break;
      }
    }
  }
  const header = running(['VRACU', report.structure, reportDate(report.date)].filter(Boolean).join('   /   '), bodyWidth - 108);
  const footer = running(runningFooter(report.footer, report.draft, look.label), bodyWidth - 80);
  for (const p of pages) {
    p.header = p.number === 1 ? '' : header;
    p.footer = footer;
    p.pagination = 'Pagina ' + p.number + ' di ' + pages.length;
  }
  return pages;
}

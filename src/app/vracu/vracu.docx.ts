import {
  AlignmentType, Bookmark, BorderStyle, Document, Footer, Header, HeadingLevel, HeightRule,
  ImageRun, InternalHyperlink, LineRuleType, Packer, PageNumber, SimpleField, Paragraph,
  Table, TableCell, TableLayoutType, TableRow, Tab, TabStopType, TextRun, VerticalAlignTable,
  WidthType, type ParagraphChild
} from 'docx';
import { buildFinalReport, type FinalReport } from './vracu.final-report';
import { loadReportFonts } from './vracu.pdf-fonts';
import { layoutReport } from './vracu.print-layout';
import {
  bodyWidth, sheet, type PrintImage, type PrintPage, type PrintTable, type PrintText
} from './vracu.print-model';
import { reportColor as c, reportFont as font, reportSize as pt } from './vracu.report-style';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';

const twips = (points: number) => Math.round(points * 20);
const width = twips(bodyWidth);
const border = { style: BorderStyle.SINGLE, size: 4, color: c.rule };
const rightTab = { type: TabStopType.RIGHT, position: width };
const language = { value: 'it-IT' };
const anchor = (id: string) => 'VRACU_' + id.replaceAll('.', '_');
const contentsStyle = (sub: boolean) => sub ? 'VRAcuContentsSection' : 'VRAcuContentsChapter';

function spacing(height: number, before = 0) {
  return { before: twips(before), after: 0, line: twips(height), lineRule: LineRuleType.EXACT };
}

// Keep the line breaks from the shared layout while retaining real editable text.
// A final space on wrapped lines also keeps words apart when extracting the XML text.
function runs(lines: string[], size: number, color: string, bold = false) {
  return lines.map((line, i) => new TextRun({
    text: line + (line && i < lines.length - 1 ? ' ' : ''), break: i ? 1 : undefined,
    font, size: size * 2, color, bold, language
  }));
}

function image(item: PrintImage) {
  const data = Uint8Array.from(atob(item.url.split(',')[1]), ch => ch.charCodeAt(0));
  return new ImageRun({
    type: /^data:image\/png/i.test(item.url) ? 'png' : 'jpg', data,
    // docx expects image dimensions in CSS pixels.
    transformation: { width: item.width * 4 / 3, height: item.height * 4 / 3 }
  });
}

function imageParagraph(item: PrintImage, before = 0) {
  return new Paragraph({
    alignment: AlignmentType.CENTER, spacing: spacing(item.height + 1, before),
    run: { size: 2 }, children: [image(item)]
  });
}

function table(item: PrintTable) {
  const columns = item.columns.map(twips);
  columns[columns.length - 1] += width - columns.reduce((sum, n) => sum + n, 0);
  return new Table({
    layout: TableLayoutType.FIXED, columnWidths: columns,
    width: { size: width, type: WidthType.DXA },
    margins: { top: twips(sheet.padY), bottom: 0, left: twips(sheet.padX), right: twips(sheet.padX) },
    borders: { top: border, bottom: border, left: border, right: border,
      insideHorizontal: border, insideVertical: border },
    rows: item.rows.map(row => new TableRow({
      tableHeader: row.header, cantSplit: true, height: { value: twips(row.height), rule: HeightRule.EXACT },
      children: row.cells.map((cell, j) => new TableCell({
        width: { size: columns[j], type: WidthType.DXA }, verticalAlign: VerticalAlignTable.TOP,
        shading: { fill: row.fill },
        children: [new Paragraph({
          spacing: spacing(item.lineHeight),
          children: runs(cell.lines, item.size, row.header ? c.title : c.ink, cell.bold)
        }), ...(cell.image ? [imageParagraph(cell.image)] : [])]
      }))
    }))
  });
}

// SimpleField's plain string cache would inherit the body font. Keep the
// live reference, with a styled result matching each level of the contents.
class ContentsPageNumber extends SimpleField {
  constructor(id: string, value: TextRun) {
    super('PAGEREF ' + anchor(id));
    this.root.push(value);
  }
}

function paragraph(item: PrintText, before: number, pageBreakBefore: boolean, cover: boolean) {
  const text = runs(item.lines, item.size, item.color, item.bold);
  const children: ParagraphChild[] = [];
  const left = twips(item.x - sheet.left);
  const tabs = [];
  if (item.bullet) {
    tabs.push({ type: TabStopType.LEFT, position: left });
    children.push(new TextRun({ font, size: item.size * 2, color: c.ink, children: ['•', new Tab()] }));
  }
  if (item.heading) {
    children.push(new Bookmark({ id: anchor(item.heading.id), children: text }));
  } else if (item.toc) {
    children.push(new InternalHyperlink({ anchor: anchor(item.toc.id), children: text }));
  } else {
    children.push(...text);
  }
  if (item.right) {
    tabs.push(rightTab);
    children.push(new TextRun({ font, size: item.size * 2, children: [new Tab()] }));
    const [value] = runs([item.right], item.rightSize ?? item.size,
      item.toc ? item.color : c.muted, item.toc ? item.bold : cover);
    children.push(item.toc ? new ContentsPageNumber(item.toc.id, value) : value);
  }
  return new Paragraph({
    style: item.toc ? contentsStyle(item.toc.sub) : undefined,
    heading: item.heading ? (item.heading.sub ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_1) : undefined,
    pageBreakBefore, keepNext: false, keepLines: false, widowControl: false,
    indent: { left, hanging: item.bullet ? left : undefined }, tabStops: tabs,
    spacing: spacing(item.lineHeight, before), children
  });
}

// Tables cannot carry pageBreakBefore. A small paragraph starts the new page
// in that case, and separates adjacent tables without inserting a blank page.
function pageBody(page: PrintPage) {
  const body: (Paragraph | Table)[] = [];
  let y = sheet.top;
  for (const item of page.items) {
    const gap = Math.max(0, item.y - y);
    const newPage = page.number > 1 && !body.length;
    if (item.kind === 'rule') {
      body.push(new Paragraph({
        pageBreakBefore: newPage, spacing: spacing(Math.max(1, gap)), run: { size: 2 },
        border: { bottom: item.strong ? { ...border, color: c.title, size: 8 } : border }
      }));
    } else if (item.kind === 'table') {
      if (newPage || gap > 0) body.push(new Paragraph({
        pageBreakBefore: newPage, spacing: spacing(Math.max(1, gap)), run: { size: 2 }
      }));
      body.push(table(item));
    } else if (item.kind === 'photo') {
      if (newPage) body.push(new Paragraph({ pageBreakBefore: true, spacing: spacing(1) }));
      body.push(imageParagraph(item, gap));
    } else {
      body.push(paragraph(item, gap, newPage, page.kind === 'cover'));
    }
    y = item.y + (item.kind === 'rule' ? 0 : item.height);
  }
  return body;
}

export async function generateVracuWordDoc(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): Promise<Blob> {
  const report = buildFinalReport(data, thresholds);
  return wordFromPages(report, await layoutReport(report));
}

export async function wordFromPages(report: FinalReport, pages: PrintPage[]): Promise<Blob> {
  if (!pages.length) throw new Error('Seleziona almeno un capitolo della relazione.');
  const files = await loadReportFonts();
  // docx declares Buffer, but its browser packer reads Uint8Array directly.
  const fonts = files ? [{ name: font, data: files.regular as Buffer,
    bold: files.bold as Buffer, italic: files.italic as Buffer }] : [];
  const heading = (size: number) => ({ run: { font, size: size * 2, bold: true, color: c.title } });
  // Editors that recalculate PAGEREF on opening use the paragraph style
  // instead of the cached run's formatting for the new page number.
  const paragraphStyles = [false, true].map(sub => ({
    id: contentsStyle(sub), name: sub ? 'Sommario sezioni' : 'Sommario capitoli',
    run: { font, size: (sub ? pt.subIndex : pt.index) * 2, bold: !sub, color: sub ? c.muted : c.ink }
  }));
  const footer = new Footer({ children: [new Paragraph({
    border: { top: { ...border, space: 4 } }, tabStops: [rightTab], spacing: spacing(11),
    children: [
      ...runs([pages[0].footer], pt.running, c.muted),
      new TextRun({ font, size: pt.running * 2, color: c.muted,
        children: [new Tab(), 'Pagina ', PageNumber.CURRENT, ' di ', PageNumber.TOTAL_PAGES] })
    ]
  })] });
  const doc = new Document({
    fonts,
    theme: {
      name: 'VRACU', fonts: { headings: font, body: font },
      colors: { dark1: c.ink, dark2: c.title, light1: c.paper, light2: c.head,
        accent1: c.title, accent2: c.ink, accent3: c.muted, accent4: c.rule,
        accent5: c.head, accent6: c.alternate, hyperlink: c.ink, followedHyperlink: c.ink }
    },
    styles: { paragraphStyles, default: {
      document: { run: { font, size: pt.body * 2, color: c.ink, language },
        paragraph: { spacing: { before: 0, after: 0 } } },
      title: heading(pt.title), heading1: heading(pt.chapter), heading2: heading(pt.section),
      heading3: heading(pt.label), heading4: heading(pt.label), heading5: heading(pt.label), heading6: heading(pt.label),
      hyperlink: { run: { font, color: c.ink } }
    } },
    creator: 'VR Legio', title: 'VRACU · ' + report.structure, subject: report.title,
    sections: [{
      properties: { page: {
        size: { width: twips(sheet.width), height: twips(sheet.height) },
        margin: {
          left: twips(sheet.left), right: twips(sheet.left), top: twips(sheet.top),
          bottom: twips(sheet.bottom - 12), header: twips(19), footer: twips(19)
        }
      }, titlePage: true },
      headers: { default: new Header({ children: [new Paragraph({
        border: { bottom: { ...border, space: 4 } }, tabStops: [rightTab], spacing: spacing(11),
        children: [...runs([pages[1]?.header ?? ''], pt.running, c.muted),
          new TextRun({ font, children: [new Tab()] }), ...runs(['RELAZIONE TECNICA'], pt.running, c.title, true)]
      })] }) },
      footers: { default: footer, first: footer },
      children: pages.flatMap(pageBody)
    }]
  });
  return Packer.toBlob(doc);
}

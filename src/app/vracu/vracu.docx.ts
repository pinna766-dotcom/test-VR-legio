import {
  AlignmentType, Bookmark, BorderStyle, Document, Footer, Header, HeadingLevel,
  HeightRule, ImageRun, InternalHyperlink, ShadingType, LineRuleType, Packer, PageNumber, Paragraph,
  SimpleField, Table, TableCell,
  TableLayoutType, TableRow, Tab, TabStopType, TextRun, VerticalAlignTable, WidthType, type ParagraphChild
} from 'docx';
import { jsPDF } from 'jspdf';
import { buildFinalReport, printableImage } from './vracu.final-report';
import type { AlertThresholdsPreferences, CrossConsistencyCheckResult, VracuChecklistData } from './vracu.types';
import type { SurveyIssueMetadata } from './vracu-workflow';
import { loadReportFonts } from './vracu.pdf-fonts';
import { reportDate, resolveReportStyle, type ResolvedReportStyle } from './vracu.report-style';
import { layoutReport, runningFooter } from './vracu.print-layout';
import { sheet, sourceText, type PrintImage, type PrintPage, type PrintTable, type PrintText } from './vracu.print-model';

const twips = (points: number) => Math.round(points * 20);
const page = { width: twips(sheet.width), height: twips(sheet.height) };
// The bottom margin leaves one spare line, so a small difference in Word does not push text to a new page.
const margin = { left: twips(sheet.left), right: twips(sheet.left), top: twips(sheet.top), bottom: twips(sheet.bottom - 11), header: 380, footer: 380 };
const width = page.width - margin.left - margin.right;
const rightTab = { type: TabStopType.RIGHT, position: width };
const language = { value: 'it-IT' };

const anchor = (id: string) => 'VRACU_' + id.replaceAll('.', '_');
const contentsStyle = (sub: boolean) => sub ? 'VRACUContentsSection' : 'VRACUContentsChapter';
const spacing = (line: number, before = 0) =>
  ({ before: twips(before), after: 0, line: twips(line), lineRule: LineRuleType.EXACT });

/** A live page reference that already shows its number, for viewers that do not update the fields. */
class ContentsPageNumber extends SimpleField {
  constructor(id: string, value: TextRun) {
    super('PAGEREF ' + anchor(id));
    this.root.push(value);
  }
}

/** Word building blocks bound to one report style. */
function wordKit(look: ResolvedReportStyle) {
  const c = look.color, pt = look.size, font = look.font, gap = look.space;
  const border = { style: BorderStyle.SINGLE, size: 4, color: c.rule };
  const headingBorder = { ...border, color: c.accent, size: 8, space: 5 };
  const sp = (n: number) => Math.round(n * gap);

  function runs(text: string, size = pt.body, color = c.ink, bold = false) {
    return String(text ?? '').split(/\r?\n/).map((line, i) => new TextRun({
      text: line, break: i ? 1 : undefined, font, size: size * 2, color, bold, language
    }));
  }

  function para(text: string, size = pt.body, color = c.ink, bold = false, before = 60, keepNext = bold) {
    return new Paragraph({
      keepNext, keepLines: keepNext, widowControl: true, spacing: { before: sp(before), after: sp(95) },
      children: runs(text, size, color, bold)
    });
  }

  function picture(item: PrintImage) {
    return new ImageRun({
      type: /^data:image\/png/i.test(item.url) ? 'png' : 'jpg',
      data: Uint8Array.from(atob(item.url.split(',')[1]), ch => ch.charCodeAt(0)),
      // docx expects CSS pixels.
      transformation: { width: Math.round(item.width * 4 / 3), height: Math.round(item.height * 4 / 3) }
    });
  }

  function pictureParagraph(item: PrintImage, before = 0, pageBreakBefore = false) {
    return new Paragraph({ alignment: AlignmentType.CENTER, pageBreakBefore, spacing: spacing(item.height + 1, before), children: [picture(item)] });
  }

  function table(item: PrintTable) {
    const columns = item.columns.map(twips);
    columns[columns.length - 1] += width - columns.reduce((sum, n) => sum + n, 0);
    // Slightly smaller than the planned padding: the planned row height applies, and grows if the text is edited.
    const pad = twips(sheet.padY - 0.6);
    return new Table({
      layout: TableLayoutType.FIXED, columnWidths: columns,
      width: { size: width, type: WidthType.DXA },
      margins: { top: pad, bottom: pad, left: twips(sheet.padX), right: twips(sheet.padX) },
      borders: { top: border, bottom: border, left: border, right: border,
        insideHorizontal: border, insideVertical: border },
      rows: item.rows.map(row => new TableRow({
        tableHeader: row.header, cantSplit: true, height: { value: twips(row.height), rule: HeightRule.ATLEAST },
        children: row.cells.map((cell, j) => new TableCell({
          width: { size: columns[j], type: WidthType.DXA }, shading: { fill: row.fill },
          verticalAlign: cell.image ? VerticalAlignTable.TOP : VerticalAlignTable.CENTER,
          children: [new Paragraph({
            spacing: spacing(item.lineHeight),
            children: runs(sourceText(cell.lines), item.size, row.header ? c.headText : c.ink, cell.bold)
          }), ...(cell.image ? [pictureParagraph(cell.image)] : [])]
        }))
      }))
    });
  }

  function textParagraph(item: PrintText, before: number, pageBreakBefore: boolean) {
    const text = runs(sourceText(item.lines), item.size, item.color, item.bold);
    const children: ParagraphChild[] = item.heading ? [new Bookmark({ id: anchor(item.heading.id), children: text })]
      : item.toc ? [new InternalHyperlink({ anchor: anchor(item.toc.id), children: text })] : text;
    if (item.right) {
      const [value] = runs(item.right, item.rightSize ?? item.size, item.toc ? item.color : c.muted, !!item.toc && item.bold);
      children.push(new TextRun({ font, size: item.size * 2, children: [new Tab()] }),
        item.toc ? new ContentsPageNumber(item.toc.id, value) : value);
    }
    const left = twips(item.x - sheet.left);
    return new Paragraph({
      style: item.toc ? contentsStyle(item.toc.sub) : undefined,
      heading: item.heading ? (item.heading.sub ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_1) : undefined,
      bullet: item.bullet === 'start' ? { level: 0 } : undefined,
      indent: { left, hanging: item.bullet === 'start' ? left : undefined },
      pageBreakBefore, widowControl: false, tabStops: item.right ? [rightTab] : undefined,
      spacing: spacing(item.lineHeight, before), children
    });
  }

  /** The page with the breaks planned by the shared layout. Tables cannot start a page: a tiny paragraph does it. */
  function pageBody(p: PrintPage) {
    const body: (Paragraph | Table)[] = [];
    let y = sheet.top;
    for (const item of p.items) {
      const before = Math.max(0, item.y - y), first = !body.length;
      switch (item.kind) {
        case 'text': body.push(textParagraph(item, before, first)); break;
        case 'photo': body.push(pictureParagraph(item, before, first)); break;
        case 'rule':
          body.push(new Paragraph({ pageBreakBefore: first, spacing: spacing(Math.max(1, before)), run: { size: 2 },
            border: { bottom: item.strong ? { ...headingBorder, space: 0 } : border } }));
          break;
        case 'table':
          if (first || before) {
            body.push(new Paragraph({ pageBreakBefore: first, spacing: spacing(Math.max(1, before)), run: { size: 2 } }));
          }
          body.push(table(item));
          break;
        case 'box': continue; // Only on the cover, which Word builds on its own.
      }
      y = item.y + (item.kind === 'rule' ? 0 : item.height);
    }
    return body;
  }

  function coverTable(rows: string[][]) {
    const columns = [Math.floor(width * 0.32), width - Math.floor(width * 0.32)];
    return new Table({
      layout: TableLayoutType.FIXED, columnWidths: columns, width: { size: width, type: WidthType.DXA },
      margins: { top: 75, bottom: 75, left: 90, right: 90 },
      borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
      rows: [['Sopralluogo', 'Dati di riferimento'], ...rows].map((row, i) => new TableRow({
        tableHeader: !i, cantSplit: true,
        children: row.map((value, j) => new TableCell({
          width: { size: columns[j], type: WidthType.DXA }, shading: { fill: !i ? c.head : i % 2 ? c.paper : c.alternate },
          children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: runs(value, pt.table, i ? c.ink : c.headText, !i) })]
        }))
      }))
    });
  }

  async function image(url: string, maxW: number, maxH: number, fallback: string, pixels = 700) {
    try {
      const src = await printableImage(url, pixels, pixels * 2);
      if (/^data:image\/(?:png|jpe?g);base64,/i.test(src)) {
        const data = Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));
        const props = new jsPDF().getImageProperties(data);
        const ratio = Math.min(maxW / props.width, maxH / props.height);
        return new ImageRun({
          type: props.fileType === 'PNG' ? 'png' : 'jpg', data,
          transformation: { width: Math.round(props.width * ratio), height: Math.round(props.height * ratio) }
        });
      }
    } catch { /* Keep the caption and flag the missing image in the document. */ }
    return new TextRun({ text: url ? fallback : '', font, size: pt.running * 2, color: c.muted });
  }

  function pageFooter(text: string, draft: boolean) {
    return new Footer({ children: [new Paragraph({
      border: { top: { ...border, space: 4 } }, tabStops: [rightTab],
      children: [
        ...runs(runningFooter(text, draft, look.label), pt.running, c.muted),
        new TextRun({ font, size: pt.running * 2, color: c.muted,
          children: [new Tab(), 'Pagina ', PageNumber.CURRENT, ' di ', PageNumber.TOTAL_PAGES] })
      ]
    })] });
  }

  return { c, pt, font, gap, sp, border, headingBorder, runs, para, coverTable, image, pageBody, pageFooter };
}

/** `_checks` is kept for the revision workflow's call signature; the report computes its own checks. */
export async function generateVracuWordDoc(
  data: VracuChecklistData, thresholds?: AlertThresholdsPreferences, _checks?: CrossConsistencyCheckResult[], issue?: SurveyIssueMetadata
): Promise<Blob> {
  const r = buildFinalReport(data, thresholds, issue);
  const look = resolveReportStyle(data.reportStyle);
  const { c, pt, font, sp, border, headingBorder, runs, para, coverTable, image, pageBody, pageFooter } = wordKit(look);
  const pages = await layoutReport(r, look);
  if (!pages.length) throw new Error('Seleziona almeno un capitolo della relazione.');
  const status = r.draft ? 'BOZZA   /   DATI DA VERIFICARE' : 'RELAZIONE TECNICA';
  const tab = () => new TextRun({ font, children: [new Tab()] });
  const logo = look.logo ? await image(look.logo, 170, 68, '') : null;
  const body: (Paragraph | Table)[] = [];
  if (look.cover === 'fascia') {
    // One shaded cell: Word shades table cells reliably, including the space between lines.
    const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
    const line = (children: TextRun[], before: number, after: number) =>
      new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: width - 480 }], spacing: { before, after }, children });
    body.push(new Table({
      width: { size: width, type: WidthType.DXA }, columnWidths: [width], layout: TableLayoutType.FIXED,
      borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
      rows: [new TableRow({ cantSplit: true, children: [new TableCell({
        width: { size: width, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: c.band, color: 'auto' },
        margins: { top: 300, bottom: 420, left: 240, right: 240 },
        children: [
          line([...runs('VRACU', pt.identity, c.bandText, true), tab(), ...runs(status, pt.note, c.bandText, true)], 0, 0),
          ...(look.label ? [line([tab(), ...runs(look.label, pt.note, c.bandText, true)], 40, 0)] : []),
          line(runs(r.title, pt.title, c.bandText, true), sp(620), sp(120)),
          line(runs(r.subtitle, pt.subtitle, c.bandText, true), 0, 0)
        ]
      })] })]
    }));
    if (logo) body.push(new Paragraph({ spacing: { before: 240 }, children: [logo] }));
    if (r.organization) body.push(para(r.organization, pt.note, c.muted, false, 200));
    body.push(para(r.tagline, pt.note, c.muted, false, 120));
  } else {
    const bar = look.cover === 'istituzionale'
      ? { left: { style: BorderStyle.SINGLE, size: 36, color: c.band, space: 14 } } : undefined;
    body.push(new Paragraph({ tabStops: [rightTab], border: { bottom: headingBorder }, spacing: { before: 160, after: look.label ? 60 : 210 },
      children: [...runs('VRACU', pt.identity, c.title, true), tab(), ...runs(status, pt.note, c.muted, true)] }));
    if (look.label) body.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 150 },
      children: runs(look.label, pt.note, c.accent, true) }));
    if (logo) body.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 60 }, children: [logo] }));
    if (r.organization) body.push(para(r.organization, pt.note, c.muted));
    body.push(
      new Paragraph({ keepNext: true, border: bar, spacing: { before: sp(logo ? 700 : 1120), after: sp(95) },
        children: runs(r.title, pt.title, c.title, true) }),
      new Paragraph({ keepNext: true, border: bar, spacing: { before: sp(60), after: sp(95) },
        children: runs(r.subtitle, pt.subtitle, c.ink, true) }),
      para(r.tagline, pt.note, c.muted));
  }
  body.push(
    new Paragraph({ border: { top: { ...border, space: 10 } }, spacing: { before: sp(880), after: 120 }, keepNext: true,
      children: runs('STRUTTURA OGGETTO DI VALUTAZIONE', pt.note, c.muted, true) }),
    para(r.structure, pt.structure, c.title, true), new Paragraph({ spacing: { before: 60, after: 440 }, children: runs(r.address, pt.body, c.muted) }),
    coverTable(r.details),
    ...r.notices.map(text => para(text, pt.note, c.muted, false, 180))
  );
  body.push(...pages.filter(p => p.kind !== 'cover').flatMap(pageBody));
  const files = await loadReportFonts(look.fontFiles);
  // docx declares Buffer, but its browser packer reads Uint8Array directly.
  const fonts = files ? [{ name: font, data: files.regular as Buffer,
    bold: files.bold as Buffer, italic: files.italic as Buffer }] : [];
  const heading = (size: number) => ({ run: { font, size: size * 2, bold: true, color: c.title } });
  // Word applies the paragraph style when it recalculates the page numbers of the contents.
  const paragraphStyles = [false, true].map(sub => ({
    id: contentsStyle(sub), name: sub ? 'Sommario sezioni' : 'Sommario capitoli',
    run: { font, size: (sub ? pt.subIndex : pt.index) * 2, bold: !sub, color: sub ? c.muted : c.ink }
  }));
  const doc = new Document({
    fonts,
    theme: {
      name: 'VRACU', fonts: { headings: font, body: font },
      colors: { dark1: c.ink, dark2: c.title, light1: c.paper, light2: c.head,
        accent1: c.accent, accent2: c.ink, accent3: c.muted, accent4: c.rule,
        accent5: c.head, accent6: c.alternate, hyperlink: c.ink, followedHyperlink: c.ink }
    },
    styles: { paragraphStyles, default: {
      document: { run: { font, size: pt.body * 2, color: c.ink, language },
        paragraph: { spacing: { line: 275, lineRule: LineRuleType.AUTO, after: 95 } } },
      title: heading(pt.title), heading1: heading(pt.chapter), heading2: heading(pt.section),
      heading3: heading(pt.label), heading4: heading(pt.label), heading5: heading(pt.label), heading6: heading(pt.label),
      hyperlink: { run: { font, color: c.ink } }
    } },
    creator: 'VR Legio', title: 'VRACU · ' + r.structure, subject: r.title,
    sections: [{
      properties: { page: { size: page, margin }, titlePage: true },
      headers: { default: new Header({ children: [new Paragraph({
        border: { bottom: { ...border, space: 4 } }, tabStops: [rightTab],
        children: [...runs(['VRACU', r.structure, reportDate(r.date)].filter(Boolean).join('   /   '), pt.running, c.muted),
          new TextRun({ font, children: [new Tab()] }), ...runs('RELAZIONE TECNICA', pt.running, c.title, true)]
      })] }) },
      footers: { default: pageFooter(r.footer, r.draft), first: pageFooter(r.footer, r.draft) },
      children: body
    }]
  });
  return Packer.toBlob(doc);
}


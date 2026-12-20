import {
  AlignmentType, Bookmark, BorderStyle, Document, Footer, Header, HeadingLevel,
  ImageRun, InternalHyperlink, ShadingType, LineRuleType, Packer, PageNumber, PageReference, Paragraph, Table, TableCell,
  TableLayoutType, TableRow, Tab, TabStopType, TextRun, WidthType
} from 'docx';
import { jsPDF } from 'jspdf';
import { buildFinalReport, printableImage, type Signer } from './vracu.final-report';
import type { AlertThresholdsPreferences, CrossConsistencyCheckResult, VracuChecklistData } from './vracu.types';
import type { SurveyIssueMetadata } from './vracu-workflow';
import { loadReportFonts } from './vracu.pdf-fonts';
import { reportDate, emphasizedColumn, resolveReportStyle, tableSize, type ResolvedReportStyle } from './vracu.report-style';
import { runningFooter } from './vracu.pdf-writer';

const page = { width: 11906, height: 16838 };
const margin = { left: 965, right: 965, top: 1050, bottom: 1050, header: 500, footer: 500 };
const width = page.width - margin.left - margin.right;
const rightTab = { type: TabStopType.RIGHT, position: width };
const language = { value: 'it-IT' };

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

  function table(headers: string[], rows: string[][], weights = headers.map(() => 1)) {
    // Keep the blank rows of each register form together with their heading.
    const form = rows.every(row => row.every(value => !value.trim()));
    const total = weights.reduce((sum, n) => sum + n, 0);
    const columns = weights.map(n => Math.floor(width * n / total));
    columns[columns.length - 1] += width - columns.reduce((sum, n) => sum + n, 0);
    return new Table({
      layout: TableLayoutType.FIXED, columnWidths: columns,
      width: { size: width, type: WidthType.DXA },
      margins: { top: 75, bottom: 75, left: 90, right: 90 },
      borders: { top: border, bottom: border, left: border, right: border,
        insideHorizontal: border, insideVertical: border },
      rows: [headers, ...rows].map((row, i) => new TableRow({
        tableHeader: !i, cantSplit: true,
        children: row.map((value, j) => new TableCell({
          width: { size: columns[j], type: WidthType.DXA },
          shading: { fill: !i ? c.head : i % 2 ? c.paper : c.alternate },
          children: [new Paragraph({
            keepNext: !i || (form && i < rows.length), spacing: { before: 0, after: 0 },
            children: runs(value, tableSize(headers.length, pt), i ? c.ink : c.headText, !i || emphasizedColumn(headers[j]))
          })]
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

  async function signatures(people: Signer[]) {
    const cells = await Promise.all(people.map(async p => new TableCell({
      children: [
        para(p.role, pt.note, c.ink, true), para([p.name, reportDate(p.date)].filter(Boolean).join(' · '), pt.note),
        new Paragraph({ children: [await image(p.url, 280, 62, 'Firma non riproducibile. Verificare l’originale.')] })
      ]
    })));
    return new Table({
      width: { size: width, type: WidthType.DXA }, columnWidths: [width / 2, width / 2],
      borders: { top: border, bottom: border, left: border, right: border,
        insideHorizontal: border, insideVertical: border },
      margins: { left: 100, bottom: 100, right: 100, top: 100 },
      rows: [new TableRow({ cantSplit: true, children: cells })]
    });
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

  return { c, pt, font, gap, sp, border, headingBorder, runs, para, table, image, signatures, pageFooter };
}

/** `_checks` is kept for the revision workflow's call signature; the report computes its own checks. */
export async function generateVracuWordDoc(
  data: VracuChecklistData, thresholds?: AlertThresholdsPreferences, _checks?: CrossConsistencyCheckResult[], issue?: SurveyIssueMetadata
): Promise<Blob> {
  const r = buildFinalReport(data, thresholds, issue);
  const look = resolveReportStyle(data.reportStyle);
  const { c, pt, font, sp, border, headingBorder, runs, para, table, image, signatures, pageFooter } = wordKit(look);
  const anchor = (id: string) => 'VRACU_' + id.replaceAll('.', '_');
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
    table(['Sopralluogo', 'Dati di riferimento'], r.details, [32, 68]),
    ...r.notices.map(text => para(text, pt.note, c.muted, false, 180)),
    new Paragraph({ pageBreakBefore: true, tabStops: [rightTab], spacing: { after: 320 },
      children: [...runs('Sommario', pt.contents, c.title, true), tab(),
        ...runs('PAGINA', pt.running, c.muted)] })
  );
  for (const h of r.contents) {
    body.push(new Paragraph({
      tabStops: [rightTab], indent: { left: h.sub ? 450 : 0 }, spacing: { after: 160, line: 275, lineRule: LineRuleType.AUTO },
      children: [new InternalHyperlink({ anchor: anchor(h.id),
        children: runs(h.text, h.sub ? pt.subIndex : pt.index, h.sub ? c.muted : c.ink, !h.sub) }),
        new TextRun({ font, children: [new Tab()] }), new PageReference(anchor(h.id))]
    }));
  }
  for (const [index, b] of r.blocks.entries()) {
    switch (b.kind) {
      case 'heading':
        body.push(new Paragraph({
          heading: b.sub ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_1,
          pageBreakBefore: b.annex || b === r.contents[0], keepNext: true, keepLines: true,
          spacing: { before: sp(b.sub ? 180 : 260), after: sp(b.sub ? 130 : 220) },
          border: b.sub ? undefined : { bottom: headingBorder },
          children: [new Bookmark({ id: anchor(b.id), children: runs(b.text, b.sub ? pt.section : pt.chapter, c.title, true) })]
        }));
        break;
      case 'editorial':
      case 'paragraph': if (b.text.trim()) body.push(para(b.text)); break;
      case 'note':
        body.push(para(b.text, pt.note, c.muted, false, 60, r.blocks[index + 1]?.kind === 'table'));
        break;
      case 'label': body.push(para(b.text, pt.label, c.title, true, 200)); break;
      case 'bullets':
        for (const item of b.items) body.push(new Paragraph({
          bullet: { level: 0 }, spacing: { after: 90 }, children: runs(item, pt.body)
        }));
        break;
      case 'table':
        body.push(table(b.headers, b.rows, b.widths), new Paragraph({ spacing: { line: 80, after: 0 } }));
        break;
      case 'photo':
        body.push(para('Foto ' + b.number + ' · ' + b.title, pt.label, c.title, true),
          new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true,
            children: [await image(b.url, 640, 305, 'Immagine non riproducibile. Verificare il file originale.')] }),
          para(b.caption));
        break;
      case 'figure':
        body.push(para(b.title, pt.label, c.title, true),
          new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true,
            children: [await image(b.url, 640, Math.min(820, Math.round(640 * b.aspect)), 'Immagine non riproducibile.', 2000)] }),
          para(b.caption, pt.note, c.muted));
        break;
      case 'signatures': body.push(para('Firme del sopralluogo', pt.label, c.title, true), await signatures(b.people)); break;
      case 'ensure': break; // Word paginates using keepNext, keepLines and repeating headers.
    }
  }
  const files = await loadReportFonts(look.fontFiles);
  // docx declares Buffer, but its browser packer reads Uint8Array directly.
  const fonts = files ? [{ name: font, data: files.regular as Buffer,
    bold: files.bold as Buffer, italic: files.italic as Buffer }] : [];
  const heading = (size: number) => ({ run: { font, size: size * 2, bold: true, color: c.title } });
  const doc = new Document({
    fonts,
    theme: {
      name: 'VRACU', fonts: { headings: font, body: font },
      colors: { dark1: c.ink, dark2: c.title, light1: c.paper, light2: c.head,
        accent1: c.accent, accent2: c.ink, accent3: c.muted, accent4: c.rule,
        accent5: c.head, accent6: c.alternate, hyperlink: c.ink, followedHyperlink: c.ink }
    },
    styles: { default: {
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


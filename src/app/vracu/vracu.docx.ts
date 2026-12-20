import {
  AlignmentType, Bookmark, BorderStyle, Document, Footer, Header, HeadingLevel,
  ImageRun, InternalHyperlink, LineRuleType, Packer, PageNumber, PageReference, Paragraph, Table, TableCell,
  TableLayoutType, TableRow, Tab, TabStopType, TextRun, WidthType
} from 'docx';
import { jsPDF } from 'jspdf';
import { buildFinalReport, printableImage, type Signer } from './vracu.final-report';
import type { AlertThresholdsPreferences, CrossConsistencyCheckResult, VracuChecklistData } from './vracu.types';
import type { SurveyIssueMetadata } from './vracu-workflow';
import { loadReportFonts } from './vracu.pdf-fonts';
import { reportDate, emphasizedColumn, reportColor as c, reportFont, reportSize as pt, tableSize } from './vracu.report-style';

const page = { width: 11906, height: 16838 };
const margin = { left: 965, right: 965, top: 1050, bottom: 1050, header: 500, footer: 500 };
const width = page.width - margin.left - margin.right;
const border = { style: BorderStyle.SINGLE, size: 4, color: c.rule };
const headingBorder = { ...border, color: c.title, size: 8, space: 5 };
const rightTab = { type: TabStopType.RIGHT, position: width };
const language = { value: 'it-IT' };
const font = reportFont;

function runs(text: string, size = pt.body, color = c.ink, bold = false) {
  return String(text ?? '').split(/\r?\n/).map((line, i) => new TextRun({
    text: line, break: i ? 1 : undefined, font, size: size * 2, color, bold, language
  }));
}

function para(text: string, size = pt.body, color = c.ink, bold = false, before = 60, keepNext = bold) {
  return new Paragraph({
    keepNext, keepLines: keepNext, widowControl: true, spacing: { before, after: 95 },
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
          children: runs(value, tableSize(headers.length), i ? c.ink : c.title, !i || emphasizedColumn(headers[j]))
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

/** `_checks` is kept for the revision workflow's call signature; the report computes its own checks. */
export async function generateVracuWordDoc(
  data: VracuChecklistData, thresholds?: AlertThresholdsPreferences, _checks?: CrossConsistencyCheckResult[], issue?: SurveyIssueMetadata
): Promise<Blob> {
  const r = buildFinalReport(data, thresholds, issue);
  const anchor = (id: string) => 'VRACU_' + id.replaceAll('.', '_');
  const body: (Paragraph | Table)[] = [
    new Paragraph({ tabStops: [rightTab], border: { bottom: headingBorder }, spacing: { before: 160, after: 210 },
      children: [
        ...runs('VRACU', pt.identity, c.title, true),
        new TextRun({ font, children: [new Tab()] }), ...runs(r.draft ? 'BOZZA   /   DATI DA VERIFICARE' : 'RELAZIONE TECNICA', pt.note, c.muted, true)
      ] }),
    ...(r.organization ? [para(r.organization, pt.note, c.muted)] : []),
    para(r.title, pt.title, c.title, true, 1120),
    para(r.subtitle, pt.subtitle, c.ink, true), para(r.tagline, pt.note, c.muted),
    new Paragraph({ border: { top: { ...border, space: 10 } }, spacing: { before: 880, after: 120 }, keepNext: true,
      children: runs('STRUTTURA OGGETTO DI VALUTAZIONE', pt.note, c.muted, true) }),
    para(r.structure, pt.structure, c.title, true), new Paragraph({ spacing: { before: 60, after: 440 }, children: runs(r.address, pt.body, c.muted) }),
    table(['Sopralluogo', 'Dati di riferimento'], r.details, [32, 68]),
    ...r.notices.map(text => para(text, pt.note, c.muted, false, 180)),
    new Paragraph({ pageBreakBefore: true, tabStops: [rightTab], spacing: { after: 320 },
      children: [...runs('Sommario', pt.contents, c.title, true), new TextRun({ font, children: [new Tab()] }),
        ...runs('PAGINA', pt.running, c.muted)] })
  ];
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
          spacing: { before: b.sub ? 180 : 260, after: b.sub ? 130 : 220 },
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
  const files = await loadReportFonts();
  // docx declares Buffer, but its browser packer reads Uint8Array directly.
  const fonts = files ? [{ name: font, data: files.regular as Buffer,
    bold: files.bold as Buffer, italic: files.italic as Buffer }] : [];
  const heading = (size: number) => ({ run: { font, size: size * 2, bold: true, color: c.title } });
  const doc = new Document({
    fonts,
    theme: {
      name: 'VRACU', fonts: { headings: font, body: font },
      colors: { dark1: c.ink, dark2: c.title, light1: c.paper, light2: c.head,
        accent1: c.title, accent2: c.ink, accent3: c.muted, accent4: c.rule,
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

function pageFooter(text: string, draft: boolean) {
  return new Footer({ children: [new Paragraph({
    border: { top: { ...border, space: 4 } }, tabStops: [rightTab],
    children: [
      ...runs((draft ? 'BOZZA   /   ' : '') + text, pt.running, c.muted),
      new TextRun({ font, size: pt.running * 2, color: c.muted,
        children: [new Tab(), 'Pagina ', PageNumber.CURRENT, ' di ', PageNumber.TOTAL_PAGES] })
    ]
  })] });
}

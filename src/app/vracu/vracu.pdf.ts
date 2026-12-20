import { jsPDF } from 'jspdf';
import { buildFinalReport, printableImage } from './vracu.final-report';
import { registerReportPdfFont } from './vracu.pdf-fonts';
import { resolveReportStyle } from './vracu.report-style';
import { ReportLayout } from './vracu.pdf-writer';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';
import type { SurveyIssueMetadata } from './vracu-workflow';

export { reportOutline as pdfOutline } from './vracu.final-report';

export async function generateVracuPdf(
  data: VracuChecklistData, thresholds?: AlertThresholdsPreferences, issue?: SurveyIssueMetadata, reconstructed = false
): Promise<jsPDF> {
  const report = buildFinalReport(data, thresholds, issue, reconstructed);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  const look = resolveReportStyle(data.reportStyle);
  const w = new ReportLayout(doc, await registerReportPdfFont(doc, look.font, look.fontFiles), look);
  doc.setProperties({ title: 'VRACU · ' + report.structure, subject: report.title, creator: 'VR Legio' });
  w.cover(report);
  for (const b of report.blocks) {
    switch (b.kind) {
      case 'heading': w.heading(b.text, b.sub, b.annex); break;
      case 'editorial':
      case 'paragraph': w.paragraph(b.text); break;
      case 'note': w.note(b.text); break;
      case 'label': w.label(b.text); break;
      case 'bullets': w.bullets(b.items); break;
      case 'table': w.table(b.headers, b.rows, b.widths); break;
      case 'ensure': w.ensure(b.height); break;
      case 'photo': w.photo(b.number, b.title, await printableImage(b.url), b.caption); break;
      case 'figure': w.figure(b.title, await printableImage(b.url, 2000, 4000), b.caption, b.aspect); break;
      case 'signatures':
        w.signatures(await Promise.all(b.people.map(async p => ({ ...p, url: await printableImage(p.url) }))));
        break;
    }
  }
  w.finish(report.structure, report.date, report.footer, report.draft);
  return doc;
}

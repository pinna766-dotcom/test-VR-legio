import { jsPDF } from 'jspdf';
import { buildFinalReport } from './vracu.final-report';
import { registerReportPdfFont } from './vracu.pdf-fonts';
import { resolveReportStyle } from './vracu.report-style';
import { drawReportPages } from './vracu.pdf-writer';
import { layoutReport } from './vracu.print-layout';
import { sheet } from './vracu.print-model';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';
import type { SurveyIssueMetadata } from './vracu-workflow';

export { reportOutline as pdfOutline } from './vracu.final-report';

export async function generateVracuPdf(
  data: VracuChecklistData, thresholds?: AlertThresholdsPreferences, issue?: SurveyIssueMetadata, reconstructed = false
): Promise<jsPDF> {
  const report = buildFinalReport(data, thresholds, issue, reconstructed);
  const look = resolveReportStyle(data.reportStyle);
  const pages = await layoutReport(report, look);
  if (!pages.length) throw new Error('Seleziona almeno un capitolo della relazione.');
  const doc = new jsPDF({ unit: 'pt', format: [sheet.width, sheet.height], compress: true, putOnlyUsedFonts: true });
  const font = await registerReportPdfFont(doc, look.font, look.fontFiles);
  doc.setProperties({ title: 'VRACU · ' + report.structure, subject: report.title, creator: 'VR Legio' });
  drawReportPages(doc, font, pages, look);
  return doc;
}

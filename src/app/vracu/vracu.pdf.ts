import { jsPDF } from 'jspdf';
import { buildFinalReport, type FinalReport } from './vracu.final-report';
import { registerInterPdfFont } from './vracu.pdf-fonts';
import { drawReportPages } from './vracu.pdf-writer';
import { layoutReport } from './vracu.print-layout';
import { sheet, type PrintPage } from './vracu.print-model';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';

export { reportOutline as pdfOutline } from './vracu.final-report';

export async function generateVracuPdf(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): Promise<jsPDF> {
  const report = buildFinalReport(data, thresholds);
  return pdfFromPages(report, await layoutReport(report));
}

export async function pdfFromPages(report: FinalReport, pages: PrintPage[]): Promise<jsPDF> {
  if (!pages.length) throw new Error('Seleziona almeno un capitolo della relazione.');
  const doc = new jsPDF({
    orientation: 'portrait', unit: 'pt', format: [sheet.width, sheet.height],
    compress: true, putOnlyUsedFonts: true
  });
  doc.setProperties({ title: 'VRACU · ' + report.structure, subject: report.title, creator: 'VR Legio' });
  drawReportPages(doc, await registerInterPdfFont(doc), pages);
  return doc;
}

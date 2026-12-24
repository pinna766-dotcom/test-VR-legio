import { inspectionLimits } from './vracu.adaptive-text';
import { calculateLeadAssessment } from './vracu.analytical';
import { CHECK_SUBJECTS } from './vracu.component-checks';
import { REFERENCE_LIMITS } from './vracu.component-measures';
import { VRACU_SCHEMA } from './vracu.constants';
import { calculateIstisanRisk, isUnverifiedState } from './vracu.logic';
import { formatMeasure } from './vracu.measure';
import { observationReportId, openFindings } from './vracu.pdf-assessment';
import { pdfPlants } from './vracu.pdf-intro';
import { samplingBands } from './vracu.pdf-sampling';
import type { PdfWriter } from './vracu.pdf-writer';
import { prescribedActions } from './vracu.prescriptions';
import { alertLimit, outOfAlert, temperatureReadings } from './vracu.readings';
import { chapterRef, sec } from './vracu.report-order';
import { reportDate } from './vracu.report-style';
import { included } from './vracu.sections';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';

export const SUMMARY_ID = '1.sintesi';

/**
 * Quadro iniziale per il committente. Non aggiunge giudizi: ogni riga riassume un punto della relazione e vi rinvia.
 * Una parte esclusa dalla relazione non compare nemmeno qui.
 */
export function writeSummary(w: PdfWriter, data: VracuChecklistData, sampleSummary: string, thresholds?: AlertThresholdsPreferences): boolean {
  if (w.include?.(SUMMARY_ID, 'Sintesi dei risultati') === false) return false;
  const shown = (id: string) => included(data.pdfExcluded, id);
  const rows: string[][] = [];
  const add = (label: string, ...lines: (string | false)[]) => {
    const text = lines.filter(Boolean).join('\n');
    if (text) rows.push([label, text]);
  };

  if (shown('8.2')) {
    const plants = pdfPlants(data).filter(({ risk }) => risk.level !== 'NON_PRESENTE' && risk.answeredApplicableCount);
    const matrix = shown('8.2.istisan') && (data.threeStageRiskNodes || []).some(n => !n.isExample) ? calculateIstisanRisk(data, thresholds) : null;
    add(`Livello di rischio (${sec('8.2')})`,
      ...plants.map(({ plant, risk }) => `${plant.shortTitle} · ${risk.provisionalLevelLabel || risk.levelLabel}`),
      !plants.length && 'Non attribuibile con i dati della lista di controllo.',
      !!matrix && `Matrice ISTISAN 22/32 · ${matrix.livelloRischio === 'INCOMPLETO' ? 'valutazione incompleta' : matrix.livelloLabel + (matrix.isIncompleta ? ' (provvisorio)' : '')}`);
  }

  const lead = shown('6.1.piombo') ? calculateLeadAssessment(data.leadRows || [], { referenceDate: data.general.dataSopralluogo }) : null;
  add(shown('6.1') ? `Analisi di laboratorio (${sec('6.1')})` : 'Analisi di laboratorio', sampleSummary, ...samplingBands(data),
    !!lead?.campioniSuperamento && `Piombo · campioni oltre il valore di riferimento: ${lead.campioniSuperamento} su ${lead.campioniValidi} valutabili.`);

  if (shown('6.2')) {
    const out = temperatureReadings(data).filter(r => outOfAlert(r, REFERENCE_LIMITS));
    add(`Temperature fuori soglia (${sec('6.2')})`, ...out.map(r =>
      `${r.name} · ${r.circuit} ${formatMeasure(r.measure)} °C (riferimento ${r.circuit === 'AFS' ? '≤' : '≥'} ${alertLimit(r, REFERENCE_LIMITS)} °C)`));
  }

  if (shown('8.1')) {
    const checks = VRACU_SCHEMA.section7.map(({ cod }) => cod).filter(cod => shown(observationReportId(data, cod)));
    const negative = checks.filter(cod => data.sez7Answers[cod]?.risposta === 'NO');
    add(`Verifiche con esito negativo (${sec('8.1')})`, negative.length > 0 && `${negative.length} · ${negative.map(cod => `${CHECK_SUBJECTS[cod]} (${cod})`).join('; ')}.`);
    const open = checks.filter(cod => isUnverifiedState(data.sez7Answers[cod]?.risposta)).length;
    add('Limiti del sopralluogo', ...inspectionLimits(data),
      open > 0 && (open === 1 ? 'Una verifica della scheda di sopralluogo è senza esito.' : `${open} verifiche della scheda di sopralluogo sono senza esito.`));
  } else {
    add('Limiti del sopralluogo', ...inspectionLimits(data));
  }

  if (shown('8.4')) {
    const actions = prescribedActions(data);
    const urgent = actions.filter(a => a.priorita === 'Alta / Urgente');
    const others = actions.length - urgent.length;
    add(`Interventi prescritti (${sec('8.4')})`,
      ...urgent.map(a => `Alta priorità · ${a.title?.trim() || a.id} · termine: ${reportDate(a.scadenza?.trim()) || 'non indicato'}`),
      others > 0 && (urgent.length ? `Altri interventi · ${others}` : `Interventi · ${others}, nessuno ad alta priorità`),
      !actions.length && 'Nessuna azione correttiva prescritta.');
    const pending = shown('8.4.aperti') ? openFindings(data, thresholds).pending.length : 0;
    add(`Rilievi ancora senza intervento (${sec('8.4')})`, pending > 0 && `${pending} · la scelta degli interventi spetta al tecnico.`);
  }

  if (!rows.length) return false;
  w.label('Sintesi dei risultati');
  w.table(['Aspetto', 'Quadro sintetico'], rows, [28, 72]);
  if (shown('8')) w.note(`La sintesi non sostituisce le valutazioni e le motivazioni riportate al ${chapterRef('8')}.`);
  return true;
}

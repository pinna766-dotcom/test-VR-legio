import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import { evaluateCrossConsistencyChecks, evaluateSection11MatrixRow } from './vracu.logic';
import { CROSS_CHECK_RULESET, CROSS_CHECK_SOURCES } from './vracu-workflow';
import { WORD_SAMPLING_CHAPTER_TITLE } from './vracu.report-text';
import type { VracuChecklistData } from './vracu.types';

export const WORD_REPORT_SECTIONS = [
  { id: 'word-1', label: '1. Premessa e finalità' },
  { id: 'word-2', label: '2. Riferimenti normativi e documentali' },
  { id: 'word-3', label: '3. Identificazione e descrizione della struttura' },
  { id: 'word-4', label: '4. Descrizione degli impianti idrici e tecnologici' },
  { id: 'word-5', label: '5. Sopralluogo e acquisizione delle informazioni' },
  { id: 'word-6', label: '6. Identificazione dei pericoli e valutazione del rischio' },
  { id: 'word-7', label: WORD_SAMPLING_CHAPTER_TITLE },
  { id: 'word-8', label: '8. Misure di prevenzione e controllo' },
  { id: 'word-9', label: '9. Piano di gestione e programma degli interventi' },
  { id: 'word-10', label: '10. Conclusioni e sottoscrizioni' },
  { id: 'word-11', label: '11. Allegati e riferimenti consultati' }
] as const;

export const TECH_REPORT_SECTIONS = [
  { id: 'general', label: 'Dati generali e GIDI', formats: 'PDF · HTML · Stampa' },
  { id: 'structure', label: 'Identificazione della struttura e ReMaF', formats: 'PDF · HTML · Stampa' },
  { id: 'plants', label: 'Dati identificativi degli impianti', formats: 'PDF' },
  { id: 'factors', label: 'Lista dei fattori di rischio FR', formats: 'PDF · HTML' },
  { id: 'risk-summary', label: 'Sintesi dei livelli di rischio', formats: 'PDF · HTML · Stampa' },
  { id: 'psa', label: 'Valutazione del rischio e PSA / ISTISAN', formats: 'PDF · HTML · Stampa' },
  { id: 'inspections', label: 'Rilievi di sopralluogo per componente', formats: 'PDF' },
  { id: 'temperatures', label: 'Temperature ai punti di controllo', formats: 'PDF · HTML' },
  { id: 'disinfection', label: 'Cinetica di disinfezione', formats: 'HTML · Stampa' },
  { id: 'recirculation', label: 'Rete di ricircolo ACS', formats: 'PDF' },
  { id: 'field-measurements', label: 'Altre misure di campo', formats: 'PDF' },
  { id: 'sampling', label: 'Punti di prelievo ed esiti Legionella', formats: 'PDF · HTML · Stampa' },
  { id: 'lead', label: 'Campionamento del piombo', formats: 'PDF · HTML · Stampa' },
  { id: 'tmv', label: 'Check-list TMV e miscelatori', formats: 'PDF · HTML' },
  { id: 'components', label: 'Stato corretto e stato di fatto', formats: 'PDF · HTML · Stampa' },
  { id: 'actions', label: 'Piano di intervento e azioni correttive', formats: 'PDF · HTML · Stampa' },
  { id: 'closure', label: 'Annotazioni finali e firme', formats: 'PDF · HTML · Stampa' },
  { id: 'photos', label: 'Documentazione fotografica', formats: 'PDF · HTML' }
] as const;

export type ReportSectionId = 'congruence' | typeof WORD_REPORT_SECTIONS[number]['id'] | typeof TECH_REPORT_SECTIONS[number]['id'];

export const CONGRUENCE_TITLE = 'Matrice di congruenza e controlli automatici incrociati';

export function includesReportSection(data: Pick<VracuChecklistData, 'excludedReportSections'>, id: ReportSectionId): boolean {
  return !Array.isArray(data.excludedReportSections) || !data.excludedReportSections.includes(id);
}

export function buildCongruenceReportSection(
  data: VracuChecklistData, thresholds = DEFAULT_ALERT_THRESHOLDS, report = evaluateCrossConsistencyChecks(data, thresholds)
) {
  if (!includesReportSection(data, 'congruence')) return null;
  const labels = {
    OK: 'Conforme', BLOCCO: 'Blocco', INCOERENZA: 'Incoerenza',
    DISCORDANZA: 'Discordanza', NON_COMPILATO: 'Da compilare'
  } as const;
  return {
    title: CONGRUENCE_TITLE,
    headers: ['Componente', 'Rilievo', 'Misura', 'Fattori FR', 'Piano di autocontrollo', 'Stato'],
    rows: VRACU_SCHEMA.section11.map(row => [
      row.componente, row.voceRilievoSez7, row.misuraSez8, row.fattoriFr,
      row.rigaPianoAutocontrollo, labels[evaluateSection11MatrixRow(data, row, thresholds, report).status]
    ]),
    ruleset: CROSS_CHECK_RULESET,
    checks: report.checks.map(check => {
      const source = CROSS_CHECK_SOURCES[check.code];
      return `${check.code} (${check.status}) · ${check.sectionsInvolved}. ${check.message}${source ? ` ${source.rule} ${source.source}` : ''}`;
    })
  };
}

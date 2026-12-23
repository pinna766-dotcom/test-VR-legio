import { matrixOmitted } from './vracu.matrix-choice';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import { evaluateCrossConsistencyChecks, evaluateSection11MatrixRow } from './vracu.logic';
import { CROSS_CHECK_RULESET, CROSS_CHECK_SOURCES } from './vracu-workflow';
import { isDocumentedLeadSample } from './vracu-report-samples';
import type { VracuChecklistData } from './vracu.types';

export const TECH_REPORT_SECTIONS = [
  { id: 'general', label: 'Dati generali e GIDI', formats: 'PDF · HTML · Stampa' },
  { id: 'structure', label: 'Identificazione della struttura, materiali e ReMaF', formats: 'PDF · HTML · Stampa' },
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

export interface ReportOutlineEntry { id: ReportSectionId; label: string }
export type ReportSelection = Pick<VracuChecklistData, 'excludedReportSections'>;

const TECH_REPORT_SUBSECTIONS = {
  general: [
    { id: 'general-gidi', label: 'Gestore della Distribuzione Idrica Interna (GIDI)' },
    { id: 'general-note', label: 'Nota integrativa sul sopralluogo' }
  ],
  structure: [{ id: 'structure-remaf', label: 'Materiali a contatto (art. 10) e ReMaF (art. 11)' }],
  plants: [
    { id: 'plants-afs-materials', label: 'Materiali delle condutture AFS' },
    { id: 'plants-acs-materials', label: 'Materiali delle condutture ACS' }
  ],
  psa: [
    { id: 'psa-summary', label: 'Sintesi del rischio ISTISAN', formats: 'PDF' },
    { id: 'psa-details', label: 'Dettaglio dei pericoli e degli eventi' }
  ],
  sampling: [
    { id: 'sampling-plan', label: 'Piano di campionamento', formats: 'PDF · HTML' },
    { id: 'sampling-points', label: 'Punti di prelievo ed esiti' },
    { id: 'sampling-interpretation', label: 'Interpretazione dei risultati e prevalenza' }
  ],
  closure: [
    { id: 'closure-notes', label: 'Annotazioni finali' },
    { id: 'closure-signatures', label: 'Sottoscrizioni' }
  ],
  congruence: [
    { id: 'congruence-table', label: 'Tabella di congruenza' },
    { id: 'congruence-trace', label: 'Tracciabilità dei controlli automatici' }
  ]
} as const;

export const CONGRUENCE_TITLE = 'Matrice di congruenza e controlli automatici incrociati';

type TechChapterId = typeof TECH_REPORT_SECTIONS[number]['id'] | 'congruence';
export type ReportSectionId =
  | TechChapterId
  | typeof TECH_REPORT_SUBSECTIONS[keyof typeof TECH_REPORT_SUBSECTIONS][number]['id'];

export function techSubsections(parent: TechChapterId): (ReportOutlineEntry & { formats?: string })[] {
  return parent in TECH_REPORT_SUBSECTIONS
    ? [...TECH_REPORT_SUBSECTIONS[parent as keyof typeof TECH_REPORT_SUBSECTIONS]]
    : [];
}

export function includesReportSection(data: ReportSelection, id: ReportSectionId): boolean {
  return !Array.isArray(data.excludedReportSections) || !data.excludedReportSections.includes(id);
}

const technicalOrder = {
  pdf: ['general', 'structure', 'plants', 'factors', 'risk-summary', 'psa', 'inspections', 'temperatures', 'recirculation', 'field-measurements', 'sampling', 'lead', 'tmv', 'components', 'actions', 'closure', 'congruence', 'photos'],
  html: ['general', 'risk-summary', 'structure', 'factors', 'psa', 'tmv', 'temperatures', 'disinfection', 'sampling', 'lead', 'photos', 'actions', 'components', 'closure', 'congruence'],
  print: ['general', 'structure', 'risk-summary', 'psa', 'disinfection', 'sampling', 'lead', 'components', 'actions', 'closure', 'congruence']
} as const satisfies Record<string, readonly TechChapterId[]>;

export function technicalChapterNumbers(
  data: VracuChecklistData, format: keyof typeof technicalOrder, showDisinfection: boolean
): ReadonlyMap<ReportSectionId, number> {
  const chapters = technicalOrder[format].filter(id => includesReportSection(data, id)
    && !(id === 'psa' && matrixOmitted(data))
    && (id !== 'lead' || (data.leadRows ?? []).some(isDocumentedLeadSample))
    && (id !== 'photos' || Boolean(data.photos?.length))
    && (id !== 'disinfection' || showDisinfection));
  return new Map(chapters.map((id, i) => [id, i + 1]));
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

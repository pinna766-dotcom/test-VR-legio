import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import { evaluateCrossConsistencyChecks, evaluateSection11MatrixRow } from './vracu.logic';
import { CROSS_CHECK_RULESET, CROSS_CHECK_SOURCES } from './vracu-workflow';
import { isDocumentedLeadSample } from './vracu-report-samples';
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
  { id: 'word-10', label: '10. Conclusioni' },
  { id: 'word-11', label: '11. Allegati' }
] as const;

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

const WORD_REPORT_SUBSECTIONS = {
  'word-sub-1.1': 'Premessa',
  'word-sub-1.2': 'Scopo della valutazione',
  'word-sub-1.3': 'Campo di applicazione',
  'word-sub-1.4': 'Obiettivi',
  'word-sub-1.5': 'Destinatari e responsabilità',
  'word-sub-2.1': 'Riferimenti normativi nazionali',
  'word-sub-2.2': 'Linee guida e documenti tecnici',
  'word-sub-2.3': 'Norme tecniche applicabili',
  'word-sub-2.4': 'Documentazione esaminata',
  'word-sub-3.1': 'Dati identificativi',
  'word-sub-3.2': 'Attività, destinazione d’uso e caratteristiche dell’edificio',
  'word-sub-3.4': 'Utenti e potenziale vulnerabilità',
  'word-sub-3.5': 'Modalità e periodo di utilizzo',
  'word-sub-3.6': 'Organizzazione e responsabilità',
  'word-sub-4.1': 'Approvvigionamento idrico',
  'word-sub-4.2': 'Acqua fredda sanitaria (AFS)',
  'word-sub-4.3': 'Acqua calda sanitaria (ACS)',
  'word-sub-4.4': 'Produzione e accumulo ACS',
  'word-sub-4.5': 'Distribuzione e ricircolo',
  'word-sub-4.6': 'Terminali di erogazione',
  'word-sub-4.7': 'Raffreddamento e torri evaporative',
  'word-sub-4.8': 'Altri impianti e apparecchiature',
  'word-sub-5.1': 'Data e modalità',
  'word-sub-5.2': 'Documentazione acquisita',
  'word-sub-5.3': 'Verifiche visive e impiantistiche',
  'word-sub-5.4': 'Rilievi strumentali e misurazioni',
  'word-sub-5.5': 'Condizioni di esercizio',
  'word-sub-5.6': 'Evidenze fotografiche',
  'word-sub-5.7': 'Criticità riscontrate',
  'word-sub-6.1': 'Inquadramento del pericolo',
  'word-sub-6.2': 'Sistemi e punti potenzialmente a rischio',
  'word-sub-6.3': 'Fattori di rischio (Allegato 12 LG 7 maggio 2015)',
  'word-sub-6.4': 'Misure preventive esistenti',
  'word-sub-6.5': 'Metodo e risultato della valutazione',
  'word-sub-6.6': 'Criticità e priorità',
  'word-sub-6.7': 'Rischio residuo e ruolo professionale',
  'word-sub-7.1': 'Finalità',
  'word-sub-7.2': 'Piano, punti e modalità di campionamento',
  'word-sub-7.5': 'Metodo analitico',
  'word-sub-7.6': 'Risultati',
  'word-sub-7.7': 'Interpretazione ed esito del monitoraggio',
  'word-sub-8.1': 'Misure preventive generali',
  'word-sub-8.2': 'Gestione e manutenzione',
  'word-sub-8.3': 'Controllo delle temperature',
  'word-sub-8.4': 'Terminali e punti di erogazione',
  'word-sub-8.5': 'Periodi di inutilizzo',
  'word-sub-8.6': 'Pulizia e disinfezione',
  'word-sub-8.7': 'Monitoraggio e verifiche',
  'word-sub-9.1': 'Misure correttive e preventive',
  'word-sub-9.2': 'Manutenzione, monitoraggio, frequenze',
  'word-sub-9.5': 'Anomalie, non conformità e risultati analitici',
  'word-sub-9.7': 'Responsabilità',
  'word-sub-9.8': 'Registrazioni e conservazione',
  'word-sub-10.1': 'Sintesi delle evidenze',
  'word-sub-10.2': 'Esito della valutazione',
  'word-sub-10.3': 'Criticità e interventi prioritari',
  'word-sub-10.5': 'Aggiornamento della valutazione',
  'word-sub-10.6': 'Approvazione e sottoscrizioni',
  'word-sub-11.1': 'Registro degli allegati',
  'word-sub-11.2': 'Riferimenti consultati',
} as const;

export function wordSubId(code: string): ReportSectionId {
  return `word-sub-${code}` as keyof typeof WORD_REPORT_SUBSECTIONS;
}

export function wordSubsections(parent: ReportSectionId): ReportOutlineEntry[] {
  return Object.entries(WORD_REPORT_SUBSECTIONS)
    .filter(([id]) => id.startsWith(`word-sub-${parent.slice(5)}.`))
    .map(([id, label]) => ({ id: id as ReportSectionId, label }));
}

export interface ReportOutlineEntry { id: ReportSectionId; label: string }
export type ReportSelection = Pick<VracuChecklistData, 'excludedReportSections'>;

export function numberedWordOutline(data: ReportSelection) {
  return WORD_REPORT_SECTIONS.filter(chapter => includesReportSection(data, chapter.id))
    .map((chapter, i) => {
      const prefix = i + 1;
      return {
        id: chapter.id,
        label: `${prefix}. ${chapter.label.replace(/^\d+\. /, '')}`,
        children: wordSubsections(chapter.id).filter(sub => includesReportSection(data, sub.id))
          .map((sub, j) => ({ id: sub.id, label: `${prefix}.${j + 1} ${sub.label}` }))
      };
    });
}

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
  | typeof WORD_REPORT_SECTIONS[number]['id']
  | keyof typeof WORD_REPORT_SUBSECTIONS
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

import { samplingHistory } from './vracu.sampling-history';
import type { LeadSamplingRow, LegionellaSamplingRow, VracuChecklistData } from './vracu.types';

/**
 * I risultati delle analisi stanno nei referti del laboratorio, allegati alla relazione: nell'app non si inseriscono.
 * Lo stato dei referti è una sola scelta, in Sez. 2 (vracu.sampling-history.ts).
 * Una pratica salvata che contiene già dei valori continua a usarli finché il tecnico non li toglie:
 * un superamento registrato non può sparire dalla valutazione senza una sua scelta.
 */
export type ReportsState = 'allegati' | 'attesa' | 'non_disponibili' | 'da_eseguire' | 'non_indicato';

const typed = (value: string | undefined) => !!value?.trim();

/** Vero se nessun risultato è scritto nella pratica. */
export function resultsInReports(d: VracuChecklistData): boolean {
  return !(d.legionellaRows || []).some((r) => typed(r.valoreRilevato)) && !(d.leadRows || []).some((r) => typed(r.valoreRilevatoUgL));
}

/** Campioni già prelevati: la Scheda di campo registra la temperatura al prelievo. */
function samplesTaken(d: VracuChecklistData): boolean {
  return typed(d.legionellaHeader?.dataConsegna) ||
    (d.legionellaRows || []).some((r) => typed(r.puntoPrelievo) && (typed(r.dataPrelievo) || typed(r.tempPrelievo))) ||
    (d.leadRows || []).some((r) => typed(r.puntoPrelievo) && typed(r.dataPrelievo));
}

export function reportsState(d: VracuChecklistData): ReportsState {
  const history = samplingHistory(d);
  if (history === 'visionati') return 'allegati';
  if (samplesTaken(d)) return 'attesa';
  if (history === 'non_disponibili') return 'non_disponibili';
  return history === 'mai' ? 'da_eseguire' : 'non_indicato';
}

/** I referti sono dichiarati parte della relazione. */
export function reportsAttached(d: VracuChecklistData): boolean {
  return resultsInReports(d) && reportsState(d) === 'allegati';
}

const NO_REPORT = ' In assenza di referti non è possibile escludere la presenza di Legionella.';

/** Una riga per la premessa: il dettaglio sta solo nel § 6.1. */
export function labReportsSummary(d: VracuChecklistData): string {
  return {
    allegati: 'I risultati delle analisi sono riportati nei referti del laboratorio allegati.',
    attesa: 'I referti dei campioni prelevati non sono ancora disponibili.',
    non_disponibili: 'I referti delle analisi già eseguite non sono disponibili.',
    da_eseguire: 'I campionamenti e le analisi per la ricerca di Legionella sono da eseguire.',
    non_indicato: 'Alla data di redazione non sono disponibili risultati per la ricerca di Legionella.'
  }[reportsState(d)];
}

export function labReportsText(d: VracuChecklistData): string {
  switch (reportsState(d)) {
    case 'allegati':
      return 'I risultati delle analisi sono riportati nei referti del laboratorio, allegati alla presente relazione come sua parte integrante.' +
        (samplesTaken(d) ? ' I referti dei campioni prelevati nel sopralluogo, se non ancora disponibili, saranno allegati al loro ricevimento.' : '');
    case 'attesa':
      return 'Sono stati prelevati campioni per le analisi di laboratorio. I referti non sono ancora disponibili e saranno allegati alla presente relazione.' + NO_REPORT;
    case 'non_disponibili':
    case 'da_eseguire':
      return labReportsSummary(d) + NO_REPORT;
    case 'non_indicato':
      return 'Gli eventuali risultati delle analisi sono riportati nei referti del laboratorio, da allegare alla presente relazione.' + NO_REPORT;
  }
}

/** Il giudizio sul rischio nasce dal sopralluogo: l'app non legge i referti e la relazione lo dichiara. */
export function resultsNotConsidered(d: VracuChecklistData): string {
  if (!resultsInReports(d)) return '';
  return 'Il giudizio sul rischio si basa sul sopralluogo e non tiene conto ' +
    (reportsState(d) === 'allegati' ? 'dei risultati analitici riportati nei referti allegati' : 'di risultati analitici') +
    '. Un superamento dei valori di riferimento richiede il riesame della valutazione.';
}

// ---- Analisi registrate nelle pratiche salvate quando esisteva la Sez. 8.8

function sheetRows(d: VracuChecklistData): Set<string | undefined> {
  return new Set((d.schedaCampo?.punti || []).flatMap((p) => [p.righe.legAcs, p.righe.legAfs, p.righe.piombo]));
}

export interface StoredAnalyses {
  legionella: LegionellaSamplingRow[];
  lead: LeadSamplingRow[];
  laboratory: string;
}

/** Dati che non si modificano più nell'app: i prelievi senza risultato della Scheda di campo si gestiscono lì. */
export function storedAnalyses(d: VracuChecklistData): StoredAnalyses | null {
  const linked = sheetRows(d);
  const legionella = (d.legionellaRows || []).filter((r) => typed(r.valoreRilevato) || (!linked.has(r.id) && (typed(r.puntoPrelievo) || typed(r.tempPrelievo))));
  const lead = (d.leadRows || []).filter((r) => typed(r.valoreRilevatoUgL) || (!linked.has(r.id) && (typed(r.puntoPrelievo) || typed(r.noteAzioni))));
  const h = d.legionellaHeader;
  const laboratory = [h?.laboratorio, h?.dataConsegna, h?.rapportiAttesiEntro].filter(typed).join(' · ');
  return legionella.length || lead.length || laboratory ? { legionella, lead, laboratory } : null;
}

/** Toglie le analisi registrate. I prelievi della Scheda di campo restano, senza il risultato. */
export function removeStoredAnalyses(d: VracuChecklistData): VracuChecklistData {
  const linked = sheetRows(d);
  return {
    ...d,
    structure: { ...d.structure, legionellaConfermaEsito: 'NON_SPECIFICATO', legionellaMetodoLoDUfcL: null },
    legionellaHeader: { ...d.legionellaHeader, laboratorio: '', dataConsegna: '', rapportiAttesiEntro: '' },
    legionellaRows: (d.legionellaRows || []).filter((r) => linked.has(r.id)).map((row) => {
      const next = { ...row, valoreRilevato: '', esitoConformita: 'in_attesa' as const };
      delete next.labResultSource;
      return next;
    }),
    ...(d.leadRows ? { leadRows: d.leadRows.filter((r) => linked.has(r.id)).map((row) => ({ ...row, valoreRilevatoUgL: '', esitoConformita: 'in_attesa' as const })) } : {})
  };
}

/** Dove si corregge un campione: nella scheda delle analisi registrate oppure nella Scheda di campo. */
export function sampleTarget(d: VracuChecklistData, rowId?: string): { sectionId: string; targetId: string } {
  const stored = storedAnalyses(d);
  if (rowId && stored?.legionella.some((r) => r.id === rowId)) return { sectionId: 'sec-8', targetId: `cross-punto-${rowId}` };
  if (!rowId && stored) return { sectionId: 'sec-8', targetId: 'sec-8-legionella' };
  return { sectionId: 'sec-campo', targetId: 'sec-campo' };
}

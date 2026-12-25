import { samplingHistory } from './vracu.sampling-history';
import type { VracuChecklistData } from './vracu.types';

/**
 * Risultati delle analisi: stanno nei referti del laboratorio, allegati alla relazione, e non si trascrivono.
 * La trascrizione nell'app resta possibile. Una pratica che contiene già dei valori continua a usarli:
 * un superamento registrato non può sparire dalla valutazione solo perché cambia il modo di compilare.
 */
export type LabReportsOutcome = NonNullable<VracuChecklistData['legionellaHeader']['esitoReferti']>;

export const LAB_OUTCOMES: { value: LabReportsOutcome; label: string }[] = [
  { value: 'nessuno', label: 'Referti allegati, nessun superamento' },
  { value: 'legionella', label: 'Referti allegati, superamento per Legionella' },
  { value: 'piombo', label: 'Referti allegati, superamento per piombo' },
  { value: 'entrambi', label: 'Referti allegati, superamento per Legionella e piombo' },
  { value: 'attesa', label: 'Referti non ancora disponibili' }
];

export function hasTypedResults(d: VracuChecklistData): boolean {
  return (d.legionellaRows || []).some((r) => !!r.valoreRilevato?.trim()) || (d.leadRows || []).some((r) => !!r.valoreRilevatoUgL?.trim());
}

/** Vero se i risultati sono solo nei referti allegati. */
export function resultsInReports(d: VracuChecklistData): boolean {
  return !d.legionellaHeader?.risultatiInApp && !hasTypedResults(d);
}

export function reportsOutcome(d: VracuChecklistData): LabReportsOutcome | undefined {
  return resultsInReports(d) ? d.legionellaHeader?.esitoReferti || undefined : undefined;
}

/** Superamento dichiarato dal tecnico dopo aver letto i referti allegati. */
export function reportedExceedance(d: VracuChecklistData, what: 'legionella' | 'piombo'): boolean {
  const outcome = reportsOutcome(d);
  return outcome === what || outcome === 'entrambi';
}

/** Esistono campioni prelevati o referti: senza, la relazione non può dire che i referti sono allegati. */
export function hasSampling(d: VracuChecklistData): boolean {
  return !!reportsOutcome(d) || !!d.legionellaHeader?.dataConsegna?.trim() || samplingHistory(d) === 'visionati' ||
    (d.legionellaRows || []).some((r) => !!(r.puntoPrelievo?.trim() && (r.dataPrelievo?.trim() || r.tempPrelievo?.trim()))) ||
    (d.leadRows || []).some((r) => !!(r.puntoPrelievo?.trim() && r.dataPrelievo?.trim()));
}

/** I referti sono dichiarati parte della relazione. */
export function reportsAttached(d: VracuChecklistData): boolean {
  return resultsInReports(d) && hasSampling(d) && reportsOutcome(d) !== 'attesa';
}

/** Il giudizio sul rischio non considera le analisi finché il tecnico non ne indica l'esito. */
export function outcomeNotConsidered(d: VracuChecklistData): boolean {
  const outcome = reportsOutcome(d);
  return resultsInReports(d) && hasSampling(d) && (!outcome || outcome === 'attesa');
}

/** Una riga per la premessa: il dettaglio sta solo nel § 6.1. */
export function labReportsSummary(d: VracuChecklistData): string {
  if (reportsAttached(d)) return 'I risultati delle analisi sono riportati nei referti del laboratorio allegati.';
  return hasSampling(d) ? 'I referti delle analisi non sono ancora disponibili.'
    : 'Alla data di redazione non sono disponibili risultati per la ricerca di Legionella.';
}

export function labReportsText(d: VracuChecklistData): string {
  if (!hasSampling(d)) {
    return 'Gli eventuali risultati delle analisi sono riportati nei referti del laboratorio, da allegare alla presente relazione. In assenza di referti non è possibile escludere la presenza di Legionella.';
  }
  const outcome = reportsOutcome(d);
  if (outcome === 'attesa') {
    return 'I referti del laboratorio non sono ancora disponibili e saranno allegati alla presente relazione. Fino ad allora non è possibile escludere la presenza di Legionella.';
  }
  const found = {
    nessuno: ' I referti non riportano superamenti dei valori di riferimento.',
    legionella: ' I referti riportano almeno un superamento del valore di riferimento per Legionella.',
    piombo: ' I referti riportano almeno un superamento del valore di parametro del piombo.',
    entrambi: ' I referti riportano superamenti dei valori di riferimento per Legionella e per il piombo.'
  };
  return 'I risultati delle analisi sono riportati nei referti del laboratorio, allegati alla presente relazione come sua parte integrante.' +
    (outcome ? found[outcome] : '');
}

/** Toglie i risultati trascritti: punti, date e modalità di prelievo restano. */
export function moveResultsToReports(d: VracuChecklistData): VracuChecklistData {
  const legionellaHeader = { ...d.legionellaHeader };
  delete legionellaHeader.risultatiInApp;
  return {
    ...d,
    legionellaHeader,
    legionellaRows: (d.legionellaRows || []).map((row) => {
      const next = { ...row, valoreRilevato: '', esitoConformita: '' as const };
      delete next.labResultSource;
      return next;
    }),
    ...(d.leadRows ? { leadRows: d.leadRows.map((row) => ({ ...row, valoreRilevatoUgL: '', esitoConformita: '' as const })) } : {})
  };
}

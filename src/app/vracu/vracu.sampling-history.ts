import type { LegionellaSamplingRow, SamplingReports, VracuChecklistData } from './vracu.types';

/**
 * Stato dei referti delle analisi (Sez. 2), unica risposta dell'app. «Disponibili» vale solo con i referti visionati: un campionamento dichiarato ma senza
 * referti non è un dato analitico. Le pratiche salvate con il solo «Sì» restano «da precisare», mai interpretate.
 */
export type SamplingHistory = SamplingReports | 'mai' | 'da_precisare' | 'na' | 'non_verificato';

export const SAMPLING_CHOICES: { value: SamplingReports | 'mai'; label: string }[] = [
  { value: 'visionati', label: 'Referti esistenti e disponibili' },
  { value: 'non_disponibili', label: 'Referti esistenti ma non disponibili' },
  { value: 'mai', label: 'Campionamenti e analisi da eseguire' }
];

// Conservazione ed esibizione dei referti a cura del GIDI: Rapporti ISTISAN 22/32, pag. 84.
const NOTES: Record<SamplingReports | 'mai', string> = {
  visionati: 'Sono stati visionati i referti dei campionamenti precedenti. È cura del GIDI conservarli ed esibirli all’Autorità sanitaria di controllo, se richiesti.',
  non_disponibili: 'Secondo quanto dichiarato in sede di sopralluogo, sono già stati eseguiti campionamenti per la ricerca di Legionella. I referti non sono stati esibiti e i risultati non sono stati considerati nella valutazione. È cura del GIDI reperirli, conservarli ed esibirli all’Autorità sanitaria di controllo, se richiesti.',
  mai: 'Non risultano campionamenti precedenti. È cura del GIDI far eseguire i campionamenti del programma proposto, conservare i referti ed esibirli all’Autorità sanitaria di controllo, se richiesti.'
};

export function samplingHistory(d: VracuChecklistData): SamplingHistory {
  const s = d.structure;
  if (s?.campionamentiEffettuati === 'NO') return 'mai';
  if (s?.campionamentiEffettuati === 'NA') return 'na';
  if (s?.campionamentiEffettuati !== 'SI') return 'non_verificato';
  if (s.refertiCampionamenti) return s.refertiCampionamenti;
  return d.general?.documentazioneConsegnata?.rapportiProvaPrecedenti ? 'visionati' : 'da_precisare';
}

export function samplingHistoryLabel(d: VracuChecklistData, naMotivo = ''): string {
  const h = samplingHistory(d);
  if (h === 'na') return naMotivo.trim() ? `N.A. (${naMotivo.trim()})` : 'N.A.';
  if (h === 'da_precisare') return 'Analisi dichiarate eseguite, disponibilità dei referti da precisare';
  return SAMPLING_CHOICES.find((x) => x.value === h)?.label ?? 'Non verificato';
}

/** Nota per la relazione: quella del tecnico, se scritta, altrimenti il testo standard della risposta. */
export function samplingHistoryNote(d: VracuChecklistData): string {
  const h = samplingHistory(d);
  if (h !== 'visionati' && h !== 'non_disponibili' && h !== 'mai') return '';
  return d.structure.noteCampionamenti?.[h]?.trim() || NOTES[h];
}

export function chooseSamplingHistory(d: VracuChecklistData, choice: SamplingReports | 'mai' | 'non_verificato'): VracuChecklistData {
  const structure = { ...d.structure, campionamentiEffettuati: choice === 'mai' ? 'NO' : choice === 'non_verificato' ? 'NON_VERIFICATO' : 'SI' } as VracuChecklistData['structure'];
  delete structure.refertiCampionamenti;
  // La risposta riguardava i referti di prima.
  delete structure.superamentiReferti;
  delete structure.superamentiRefertiNota;
  if (choice === 'visionati' || choice === 'non_disponibili') structure.refertiCampionamenti = choice;
  return { ...d, structure };
}

export function editSamplingNote(d: VracuChecklistData, text: string): VracuChecklistData {
  const h = samplingHistory(d);
  if (h !== 'visionati' && h !== 'non_disponibili' && h !== 'mai') return d;
  const noteCampionamenti = { ...d.structure.noteCampionamenti };
  if (!text.trim() || text.trim() === NOTES[h]) delete noteCampionamenti[h];
  else noteCampionamenti[h] = text;
  return { ...d, structure: { ...d.structure, noteCampionamenti } };
}

const day = (s: string | undefined) => (/^\d{4}-\d{2}-\d{2}/.test(s || '') ? s!.slice(0, 10) : '');

/**
 * Il campione appartiene a questa valutazione se è stato prelevato, o consegnato, dal giorno del sopralluogo in poi.
 * Un prelievo senza data e senza risultato viene dalla Scheda di campo, quindi dal sopralluogo.
 */
export function isCurrentSample(d: VracuChecklistData, row: LegionellaSamplingRow): boolean {
  const survey = day(d.general?.dataSopralluogo);
  const date = day(row.dataPrelievo) || day(d.legionellaHeader?.dataConsegna);
  if (!date) return !row.valoreRilevato?.trim();
  return !!survey && date >= survey;
}

const executed = (r: LegionellaSamplingRow) => !!(r.puntoPrelievo || '').trim() && !!((r.valoreRilevato || '').trim() || (r.tempPrelievo || '').trim());

/** Campioni registrati che non risultano prelevati per questa valutazione. */
export function previousSamples(d: VracuChecklistData): LegionellaSamplingRow[] {
  return (d.legionellaRows || []).filter((r) => executed(r) && !isCurrentSample(d, r));
}

export function hasCurrentSamples(d: VracuChecklistData): boolean {
  return (d.legionellaRows || []).some((r) => executed(r) && isCurrentSample(d, r));
}

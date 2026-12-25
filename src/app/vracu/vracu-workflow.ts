import { createBlankResetChecklistData } from './vracu.logic';
import { carryFieldSheet } from './vracu.field-sheet';
import type {
  AlertThresholdsPreferences, CrossConsistencyCheckResult, LegionellaSamplingRow, VracuChecklistData
} from './vracu.types';

export const CROSS_CHECK_RULESET = 'VRACU-S11-2026.12.6';

export interface SurveyIssueMetadata {
  number: number;
  issuedAt: string;
  technician: string;
}

export function reportRevisionLabel(data: Pick<VracuChecklistData, 'surveyId'>, issue?: SurveyIssueMetadata): string {
  const code = `VRACU-${data.surveyId || '001'}`;
  return issue ? `${code} / Rev. ${issue.number} (${issue.issuedAt.slice(0, 10)})` : `${code} / Bozza`;
}

export interface IssuedSurveyRevision extends SurveyIssueMetadata {
  id: string;
  ruleset: string;
  thresholds: AlertThresholdsPreferences;
  checks: CrossConsistencyCheckResult[];
  snapshot: Omit<VracuChecklistData, 'issuedRevisions' | 'reviewRequestedAt'>;
  wordBase64: string;
  pdfBase64?: string; // assente nelle revisioni emesse prima dell’archiviazione PDF
  /** Impronta SHA-256 (esadecimale) del file Word emesso, assente nelle revisioni precedenti. */
  wordSha256?: string;
  /** Impronta SHA-256 (esadecimale) del file PDF emesso, assente nelle revisioni precedenti. */
  pdfSha256?: string;
}

/** Calcola l'impronta SHA-256 di un file, in esadecimale minuscolo. Funziona anche offline. */
export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function base64ToBytes(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

export interface RevisionFileMatch {
  revision: IssuedSurveyRevision;
  kind: 'Word' | 'PDF';
}

/**
 * Cerca tra le revisioni emesse quella il cui file Word o PDF ha l'impronta indicata.
 * Per le revisioni emesse prima dell'introduzione delle impronte, le calcola dai file archiviati.
 */
export async function findRevisionByFileHash(
  revisions: readonly IssuedSurveyRevision[],
  hash: string
): Promise<RevisionFileMatch | null> {
  const target = hash.trim().toLowerCase();
  for (const revision of revisions) {
    const pdfHash = revision.pdfSha256 ?? (revision.pdfBase64 ? await sha256Hex(base64ToBytes(revision.pdfBase64)) : '');
    if (pdfHash === target) return { revision, kind: 'PDF' };
    const wordHash = revision.wordSha256 ?? (revision.wordBase64 ? await sha256Hex(base64ToBytes(revision.wordBase64)) : '');
    if (wordHash === target) return { revision, kind: 'Word' };
  }
  return null;
}

export function surveyRevisionSnapshot(data: VracuChecklistData): IssuedSurveyRevision['snapshot'] {
  const snapshot = { ...data };
  delete snapshot.issuedRevisions;
  delete snapshot.reviewRequestedAt;
  delete snapshot.lastSavedTimestamp;
  delete snapshot.localSaveRevision; // save counter, not content
  return JSON.parse(JSON.stringify(snapshot));
}

export function sameSurveyRevision(
  revision: IssuedSurveyRevision, data: VracuChecklistData, thresholds: AlertThresholdsPreferences
): boolean {
  return revision.ruleset === CROSS_CHECK_RULESET &&
    JSON.stringify(revision.snapshot) === JSON.stringify(surveyRevisionSnapshot(data)) &&
    JSON.stringify(revision.thresholds) === JSON.stringify(thresholds);
}

export function samplingPointCode(row: LegionellaSamplingRow): string {
  return row.controlPointCode?.trim() || row.id;
}

export function createFollowUpSurvey(source: VracuChecklistData): VracuChecklistData {
  const blank = createBlankResetChecklistData();
  const previous = surveyRevisionSnapshot(source);
  const kept = previous.legionellaRows.filter(row => row.puntoPrelievo.trim());
  const punti = carryFieldSheet(previous, new Set(kept.map(row => row.id)));
  return {
    ...blank,
    previousSurveyId: source.surveyId,
    general: {
      ...blank.general,
      denominazione: previous.general.denominazione,
      indirizzoCompleto: previous.general.indirizzoCompleto,
      committente: previous.general.committente
    },
    structure: {
      ...blank.structure,
      tipologia: previous.structure.tipologia,
      tipologiaAltro: previous.structure.tipologiaAltro,
      sottotipoPrioritario: previous.structure.sottotipoPrioritario,
      confineFisicoRete: previous.structure.confineFisicoRete
    },
    coldWater: {
      ...blank.coldWater,
      fonte: previous.coldWater.fonte,
      materialeCondutture: previous.coldWater.materialeCondutture,
      numeroSerbatoi: previous.coldWater.numeroSerbatoi,
      capacitaTotale: previous.coldWater.capacitaTotale
    },
    hotWater: {
      ...blank.hotWater,
      fonte: previous.hotWater.fonte,
      materialeCondutture: previous.hotWater.materialeCondutture,
      modalitaProduzione: previous.hotWater.modalitaProduzione,
      numeroBollitori: previous.hotWater.numeroBollitori,
      capacitaTotale: previous.hotWater.capacitaTotale
    },
    ...(punti.length ? { schedaCampo: { punti } } : {}),
    legionellaRows: kept.map(row => ({
      id: row.id,
      controlPointCode: samplingPointCode(row),
      puntoPrelievo: row.puntoPrelievo,
      circuito: row.circuito,
      impiantoAssociato: row.impiantoAssociato,
      tipologiaPrelievo: '',
      configurazione: '',
      tempPrelievo: ''
    }))
  };
}

export const CROSS_CHECK_SOURCES: Record<string, { rule: string; source: string }> = {
  'GIDI-PRIORITARIO': {
    rule: 'Classe selezionata e nominativo GIDI. Il blocco in classe A è un criterio di consegna dell’app.',
    source: 'D.Lgs. 18/2023, art. 9 e Allegato VIII. Regola applicativa VRACU.'
  },
  'COERENZA-ACS-FRAC3': {
    rule: 'Temperature ACS basse confrontate con la dichiarazione di assenza di rami morti. L’esito segnala una verifica tecnica.',
    source: 'Linee guida 2015, Allegato 12, FR.AC.3. Controllo incrociato VRACU.'
  },
  'COERENZA-ACS-FRAC6': {
    rule: 'Misure di erogazione ACS confrontate con FR.AC.6.',
    source: 'Linee guida 2015, Allegato 12, FR.AC.6.'
  },
  'COERENZA-ACS-SEZ7': {
    rule: 'Misure ai terminali e al ritorno confrontate separatamente con B6 e B8.',
    source: 'Checklist VRACU, Sez. 7 B6/B8 e Sez. 8.1/8.6.'
  },
  'COERENZA-AFS-FRAF5': {
    rule: 'Misure di erogazione AFS confrontate con FR.AF.5.',
    source: 'Linee guida 2015, Allegato 12, FR.AF.5.'
  },
  'COERENZA-ACCUMULO-FRAC7': {
    rule: 'Misure ai fondi degli accumuli confrontate con FR.AC.7 e B5.',
    source: 'Linee guida 2015, Allegato 12, FR.AC.7. Checklist VRACU, Sez. 7 B5.'
  },
  'COERENZA-RAMI-MORTI': {
    rule: 'Rami morti e linee a limitato uso censiti confrontati con le risposte FR per circuito.',
    source: 'Linee guida 2015, Allegato 12, FR.AF.2/3 e FR.AC.3/4.'
  },
  'COERENZA-IMPIANTI-ASSENTI': {
    rule: 'Presenza di torri e UTA confrontata con l’applicabilità dei relativi fattori.',
    source: 'Checklist VRACU, Sez. 3 e 5. Controllo incrociato VRACU.'
  },
  'COERENZA-CLASSE-TABELLA': {
    rule: 'Contesto sanitario confrontato con la tabella analitica selezionata.',
    source: 'Linee guida 2015, tabelle per impianti idrici ordinari e strutture sanitarie.'
  },
  'COERENZA-CAMPIONAMENTI-SEZ2': {
    rule: 'Dichiarazione sui campionamenti confrontata con i risultati registrati.',
    source: 'Checklist VRACU, Sez. 2. Controllo incrociato VRACU.'
  },
  'COERENZA-SUPERAMENTO-AZIONI': {
    rule: 'Esiti analitici confrontati con la presenza di azioni correttive selezionate.',
    source: 'Checklist VRACU, analisi registrate e piano d’intervento. Controllo incrociato VRACU.'
  },
  'MISURA-NON-LEGGIBILE': {
    rule: 'Ogni cella numerica di Sez. 8 e 8-ter contiene una sola misura completa, entro un campo plausibile, oppure «non misurabile».',
    source: 'Regola applicativa VRACU sull’integrità dei dati.'
  },
  'MISURE-DISCORDANTI': {
    rule: 'Letture dello stesso punto e circuito ai due lati del limite della domanda (50, 60 o 20 °C).',
    source: 'Regola applicativa VRACU sull’integrità dei dati.'
  },
  'RAMO-SENZA-LINEA': {
    rule: 'Ogni tratto di Sez. 8.5 indica se appartiene alla rete ACS o AFS.',
    source: 'Checklist VRACU, Sez. 8.5. Linee guida 2015, Allegato 12, FR.AF.2/3 e FR.AC.3/4.'
  },
  'COMPONENTE-ASSENTE': {
    rule: 'Accumuli, ricircolo, impianti e miscelatori dichiarati assenti confrontati con risposte e misure sugli stessi componenti.',
    source: 'Checklist VRACU, Sez. 2, 3, 5, 7, 8 e 8-ter. Controllo incrociato VRACU.'
  },
  'DICHIARAZIONI-DISCORDANTI': {
    rule: 'Dichiarazioni di Sez. 1, 2 e 3 confrontate con le risposte di Sez. 7 e con la documentazione consegnata.',
    source: 'Controllo incrociato VRACU.'
  },
  'RISPOSTA-SMENTITA': {
    rule: 'Risposte «Sì» confrontate con i rilievi di Sez. 8 e della scheda di campo sulla stessa domanda.',
    source: 'Checklist VRACU, Sez. 5, 7 e 8. Controllo incrociato VRACU.'
  },
  'EVENTO-SENZA-COMPONENTE': {
    rule: 'Eventi della matrice generati per un componente confrontati con la presenza attuale del componente.',
    source: 'Controllo incrociato VRACU.'
  },
  'AZIONE-DA-RIESAMINARE': {
    rule: 'Rilievi d’origine delle azioni confermate confrontati con i rilievi attuali.',
    source: 'Controllo incrociato VRACU.'
  }
};

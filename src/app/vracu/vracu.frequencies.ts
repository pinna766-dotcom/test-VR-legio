import { isHealthcareFacility } from './vracu.analytical-tables';
import type { VracuChecklistData } from './vracu.types';

/**
 * Frequenze consigliate per la revisione della valutazione e per la ricerca di Legionella.
 *
 * `minimum` riporta solo ciò che la fonte citata scrive davvero. Quando `label` è più
 * severa del minimo, o la fonte non fissa una cadenza, `basis` lo dichiara come
 * criterio tecnico. LG = Linee guida del 7 maggio 2015 (pagine a stampa).
 */
export interface FrequencyAdvice {
  label: string;
  /** Intervallo in mesi per lo scadenzario; null se non determinabile. */
  months: number | null;
  minimum: string;
  basis: string;
}

type SurveyData = Pick<VracuChecklistData, 'structure'>;

const UNDEFINED = 'Da definire';

function facility(data: SurveyData) {
  const s = data.structure;
  const subtype = s?.sottotipoPrioritario || '';
  const priorityClass = s?.classePriorita || '';
  return {
    healthcare: isHealthcareFacility(data) || priorityClass === 'CLASSE_A',
    spa: s?.tipologia === 'termale' || subtype === 'centro_benessere_spa',
    lodging: s?.tipologia === 'recettivo' || subtype === 'ricettiva_alberghiera' || subtype === 'campeggio',
    priority: ['CLASSE_A', 'CLASSE_B', 'CLASSE_C', 'CLASSE_D'].includes(priorityClass),
    known: !!s?.tipologia || !!subtype || (!!priorityClass && priorityClass !== 'NON_CLASSIFICATO')
  };
}

export function reviewFrequency(data: SurveyData): FrequencyAdvice {
  const f = facility(data);
  if (f.healthcare) return {
    label: 'Annuale', months: 12, minimum: 'Annuale',
    basis: 'Struttura sanitaria o in classe A. Linee guida 2015, § 3.4, pag. 45.'
  };
  if (f.spa) return {
    label: 'Annuale', months: 12, minimum: 'Annuale',
    basis: 'Stabilimento termale o centro benessere. Linee guida 2015, § 3.3, pag. 40, riferito agli stabilimenti termali.'
  };
  if (f.lodging) return {
    label: 'Annuale', months: 12, minimum: 'Ogni 2 anni',
    basis: 'Struttura recettiva. Le Linee guida 2015, § 3.2, pag. 34, chiedono la revisione almeno ogni 2 anni e preferibilmente ogni anno.'
  };
  const minimum = 'Ogni 3 anni';
  const source = 'Il minimo di 3 anni deriva dal D.Lgs. 81/2008, art. 271, c. 3, e dalle Linee guida 2015, pag. 67.';
  if (data.structure?.utenzaFragile === 'SI' || data.structure?.repartiCriticiPartoAcqua === 'SI') return {
    label: 'Annuale', months: 12, minimum,
    basis: 'Criterio tecnico per la presenza di utenti vulnerabili. ' + source
  };
  if (!f.known) return {
    label: UNDEFINED, months: null, minimum: UNDEFINED,
    basis: 'Occorre indicare la tipologia della struttura o la classe di priorità.'
  };
  return {
    label: 'Ogni 2 anni', months: 24, minimum,
    basis: 'Criterio tecnico, più cautelativo del minimo. ' + source
  };
}

export interface MonitoringContext {
  /** Almeno un campione positivo secondo la tabella applicata. */
  positives: boolean;
  /** Reparti critici, locali prioritari o utenza vulnerabile, dal calcolatore dei campioni. */
  vulnerable: boolean;
  whirlpools: boolean;
  towers: boolean;
}

function ordinaryMonitoring(data: SurveyData, c: MonitoringContext): FrequencyAdvice {
  const f = facility(data);
  const quarterly = { label: 'Trimestrale (ogni 3 mesi)', months: 3 };
  const halfYearly = { label: 'Semestrale (ogni 6 mesi)', months: 6 };
  if (f.healthcare && data.structure.repartiCriticiPartoAcqua === 'SI') return {
    ...quarterly, minimum: 'Trimestrale',
    basis: 'Reparti con pazienti a rischio molto elevato. Linee guida 2015, § 3.4, pag. 45. Per gli altri reparti il minimo è semestrale (pag. 46).'
  };
  if (c.whirlpools) return {
    ...quarterly, minimum: 'Trimestrale per le vasche',
    basis: 'Vasche per idromassaggio. Linee guida 2015, § 3.2, pag. 38. L’estensione della stessa cadenza agli altri circuiti è un criterio tecnico.'
  };
  const base: FrequencyAdvice = f.healthcare ? {
    ...halfYearly, minimum: 'Semestrale',
    basis: 'Struttura sanitaria o in classe A. Linee guida 2015, § 3.4, pag. 46.'
  } : f.spa ? {
    ...halfYearly, minimum: 'Semestrale',
    basis: 'Stabilimento termale o centro benessere. Linee guida 2015, § 3.3, pag. 41, riferito agli stabilimenti termali. Il controllo va ripetuto a ogni ripresa dopo una chiusura.'
  } : f.priority || f.lodging ? {
    ...halfYearly, minimum: 'Annuale',
    basis: 'I Rapporti ISTISAN 22/32, § 7.4.1, pag. 89, indicano una cadenza preferibilmente semestrale e comunque almeno annuale per gli edifici in classe D. L’applicazione alle altre strutture prioritarie e recettive è un criterio tecnico.'
  } : c.towers ? {
    ...halfYearly, minimum: 'Non fissato',
    basis: 'Torri evaporative o condensatori evaporativi. Le Linee guida 2015, § 5.7, pag. 61, richiedono analisi periodiche senza fissarne la cadenza. La frequenza semestrale è un criterio tecnico.'
  } : {
    label: 'Annuale', months: 12, minimum: 'Non fissato',
    basis: 'Criterio tecnico per le strutture non prioritarie. Per i grandi condomini e i complessi con reti estese i Rapporti ISTISAN 22/32, cap. 8, pag. 94, suggeriscono di valutare un controllo biennale.'
  };
  return c.vulnerable ? {
    ...quarterly, minimum: base.minimum,
    basis: 'Criterio tecnico per la presenza di utenti vulnerabili o locali prioritari, più cautelativo della cadenza ordinaria. ' + base.basis
  } : base;
}

export function monitoringFrequency(data: SurveyData, c: MonitoringContext): FrequencyAdvice {
  const ordinary = ordinaryMonitoring(data, c);
  if (c.positives) return {
    label: 'Mensile per i primi 6 mesi', months: 1, minimum: ordinary.minimum,
    basis: 'Positività nei campioni registrati. Le Linee guida 2015 (§ 3.2, pag. 35, e § 3.4, pag. 45) prevedono il campionamento mensile per i primi 6 mesi finché le misure correttive non sono complete. ' +
      (facility(data).healthcare
        ? 'Dopo una disinfezione con esito negativo, i controlli sono almeno trimestrali per il primo anno e semestrali per il secondo (pag. 51). '
        : 'Dopo una disinfezione, il controllo si ripete a circa 48 ore e, se negativo, dopo 1, 3 e 6 mesi (pag. 37). ') +
      'Al termine si riprende la cadenza ordinaria · ' + ordinary.label.toLowerCase() + '.'
  };
  if (data.structure?.periodoEsercizio === 'stagionale') return {
    ...ordinary, label: ordinary.label + ' e prima della riapertura',
    basis: ordinary.basis + ' Per l’esercizio stagionale il campionamento precede sempre la riapertura (Linee guida 2015, pag. 35).'
  };
  return ordinary;
}

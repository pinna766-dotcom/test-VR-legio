import { hasNotePhrase, toggleNotePhrase } from './vracu.note-suggestions';
import { temperatureReadings } from './vracu.readings';
import type { FourState, VracuChecklistData } from './vracu.types';

/**
 * Temperatura di stoccaggio ACS senza una misura registrata: il tecnico sceglie la situazione trovata e B4, B5 e FR.AC.7
 * ricevono risposte e note coerenti tra loro. L'azione proposta segue le risposte. Con una misura decidono i valori di Sez. 8.
 */
export type StorageSituationId = 'manca_punto' | 'non_accessibile' | 'compensata' | 'non_eseguita';
const CODES = ['B4', 'B5', 'FR.AC.7'] as const;
type Code = typeof CODES[number];

export interface StorageSituation {
  id: StorageSituationId;
  label: string;
  effect: string;
  answers: Record<Code, FourState>;
  notes: Record<Code, string>;
}

const NOT_PROVEN = 'rispetto dei 60 °C non dimostrato';
const SITUATIONS: readonly StorageSituation[] = [
  {
    id: 'manca_punto', label: 'Manca un punto di misura al fondo',
    effect: 'B4, B5 e FR.AC.7 = No. FR.AC.7 conta nel livello di rischio. Azione proposta: AC-ACS-05.',
    answers: { B4: 'NO', B5: 'NO', 'FR.AC.7': 'NO' },
    notes: {
      B4: 'Accumulo senza un punto di misura al fondo',
      B5: `Misura non eseguibile per assenza di un punto di misura al fondo: ${NOT_PROVEN}`,
      'FR.AC.7': `Temperatura di stoccaggio non misurabile per assenza di un punto di misura al fondo: ${NOT_PROVEN}`
    }
  },
  {
    id: 'non_accessibile', label: 'Il fondo dell’accumulo non è accessibile',
    effect: 'B4, B5 e FR.AC.7 = No. FR.AC.7 conta nel livello di rischio. Azione proposta: AC-ACS-05.',
    answers: { B4: 'NO', B5: 'NO', 'FR.AC.7': 'NO' },
    notes: {
      B4: 'Fondo dell’accumulo non accessibile per la misura',
      B5: `Misura non eseguibile perché il fondo dell’accumulo non è accessibile: ${NOT_PROVEN}`,
      'FR.AC.7': `Temperatura di stoccaggio non misurabile perché il fondo dell’accumulo non è accessibile: ${NOT_PROVEN}`
    }
  },
  {
    id: 'compensata', label: 'Non misurabile, ma con una misura di compenso già in atto',
    effect: 'B4 = No, B5 e FR.AC.7 = N.A. FR.AC.7 non conta nel livello di rischio: nella nota va descritta la misura di compenso (Allegato 12). Azione proposta: AC-ACS-05.',
    answers: { B4: 'NO', B5: 'NA', 'FR.AC.7': 'NA' },
    notes: {
      B4: 'Fondo dell’accumulo non misurabile',
      B5: 'Misura non eseguibile: il fondo dell’accumulo non è misurabile (B4 = No)',
      'FR.AC.7': 'Temperatura di stoccaggio non misurabile'
    }
  },
  {
    id: 'non_eseguita', label: 'Misurabile, ma non misurata in questo sopralluogo',
    effect: 'B4 = Sì, B5 e FR.AC.7 = Non verificato. Il livello di rischio resta provvisorio finché manca la misura.',
    answers: { B4: 'SI', B5: 'NON_VERIFICATO', 'FR.AC.7': 'NON_VERIFICATO' },
    notes: {
      B4: 'Punto di misura al fondo dell’accumulo presente',
      B5: 'Misura al fondo dell’accumulo non eseguita in questo sopralluogo',
      'FR.AC.7': 'Temperatura di stoccaggio non misurata in questo sopralluogo'
    }
  }
];

/** Situazioni da proporre: nessuna se l'accumulo non c'è o se la temperatura è già misurata. */
export function storageSituations(d: VracuChecklistData): readonly StorageSituation[] {
  if (['NO', 'NA'].includes(d.hotWater?.bollitoriAccumuloPresenti)) return [];
  if (temperatureReadings(d).some((r) => r.kind === 'accumulo' && r.circuit === 'ACS' && r.measure.value !== null)) return [];
  return SITUATIONS;
}

const read = (d: VracuChecklistData, c: Code) => c === 'FR.AC.7'
  ? { risposta: d.frAnswers?.[c]?.risposta, nota: d.frAnswers?.[c]?.note || '' }
  : { risposta: d.sez7Answers?.[c]?.risposta, nota: d.sez7Answers?.[c]?.rilievoStatoDiFatto || '' };

/** Situazione scelta: risposte e note corrispondono ancora. */
export function currentStorageSituation(d: VracuChecklistData): StorageSituationId | undefined {
  return SITUATIONS.find((s) => CODES.every((c) => read(d, c).risposta === s.answers[c] && hasNotePhrase(read(d, c).nota, s.notes[c])))?.id;
}

/** Sostituisce solo le note delle situazioni. Quello che ha scritto il tecnico resta davanti alla nota nuova. */
export function applyStorageSituation(d: VracuChecklistData, id: StorageSituationId): VracuChecklistData {
  const chosen = SITUATIONS.find((s) => s.id === id)!;
  const next = (c: Code) => {
    let own = read(d, c).nota.trim();
    for (const s of SITUATIONS) while (hasNotePhrase(own, s.notes[c])) own = toggleNotePhrase(own, s.notes[c]);
    return toggleNotePhrase(own, chosen.notes[c]);
  };
  const sez7 = (c: 'B4' | 'B5') => ({ ...d.sez7Answers[c], risposta: chosen.answers[c], rilievoStatoDiFatto: next(c) });
  return {
    ...d,
    sez7Answers: { ...d.sez7Answers, B4: sez7('B4'), B5: sez7('B5') },
    frAnswers: { ...d.frAnswers, 'FR.AC.7': { ...d.frAnswers['FR.AC.7'], risposta: chosen.answers['FR.AC.7'], note: next('FR.AC.7') } }
  };
}

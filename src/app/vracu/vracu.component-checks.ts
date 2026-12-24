import { VRACU_SCHEMA } from './vracu.constants';
import { storageUnmeasured } from './vracu.readings';
import type { VracuChecklistData } from './vracu.types';

/**
 * Ogni verifica del sopralluogo appartiene a una sola scheda della relazione: lì compaiono domanda, esito e nota.
 * Le altre schede la richiamano con il codice, senza riscriverla.
 */
export const COMPONENT_CHECKS: Record<string, string[]> = {
  consegna: ['A1', 'A11'],
  distribuzione: ['A2', 'A3', 'A4', 'A5', 'A7'],
  serbatoi_afs: ['A9', 'A10'],
  accumuli_acs: ['B2', 'B3', 'B4', 'B5', 'B12', 'B13', 'B14'],
  ricircolo_acs: ['B7', 'B8'],
  scambiatori: ['B9'],
  temperature: ['B6', 'F4'],
  portata: ['A8'],
  rami_morti: ['A6', 'B11'],
  filtri: ['C1', 'C2', 'C3'],
  addolcitori: ['C4', 'C5', 'C6', 'C10'],
  clorocopertura: ['C7', 'C8', 'C9'],
  terminali: ['B10', 'D1', 'D2', 'D3', 'D4', 'D7', 'D8', 'D9'],
  flussaggi: ['D5', 'D6'],
  uta_umidificazione: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'],
  torri_evaporative: ['E7', 'E8', 'E9']
};

const EXTRA_TITLES: Record<string, string> = {
  consegna: 'Punto di consegna', distribuzione: 'Tubazioni di distribuzione', serbatoi_afs: 'Serbatoi di acqua fredda sanitaria'
};

export const readable = (title: string) => title.toLocaleLowerCase('it').replace(/^./, c => c.toUpperCase())
  .replace(/\b(acs|uta)\b/gi, acronym => acronym.toUpperCase());

/** Scheda a cui appartiene la verifica; stringa vuota per le verifiche documentali generali. */
export const checkOwner = (cod: string): string => Object.keys(COMPONENT_CHECKS).find(k => COMPONENT_CHECKS[k].includes(cod)) || '';

/** Titolo della scheda in cui è descritta la verifica. */
export function checkPlace(data: VracuChecklistData, cod: string): string {
  const id = checkOwner(cod);
  // Un componente non presente non ha una scheda: le sue verifiche passano nella tabella finale.
  if (!id || data.sez9Components?.[id]?.esito === 'non_presente') return 'Ulteriori rilievi e verifiche documentali';
  return EXTRA_TITLES[id] || readable(VRACU_SCHEMA.section9.find(c => c.id === id)?.title || '');
}

/** Oggetto di ciascuna verifica, per i richiami: la domanda per esteso resta nella scheda di appartenenza. */
export const CHECK_SUBJECTS: Record<string, string> = {
  A1: 'accessibilità del punto di consegna e lettura del contatore', A2: 'schemi idraulici aggiornati',
  A3: 'materiale delle condutture', A4: 'coibentazione dei tratti AFS esterni o esposti', A5: 'separazione tra tubazioni AFS e tubazioni calde',
  A6: 'censimento di rami morti e tratti dismessi', A7: 'disconnessione dei circuiti tecnici, antincendio e irrigazione',
  A8: 'portata ai terminali', A9: 'integrità dei serbatoi AFS e assenza di depositi', A10: 'documentazione della pulizia annuale dei serbatoi AFS',
  A11: 'disconnettore al punto di consegna',
  B1: 'modalità di produzione dell’ACS', B2: 'valvola di fondo degli accumuli', B3: 'coibentazione degli accumuli',
  B4: 'misura della temperatura al fondo dell’accumulo', B5: 'temperatura di stoccaggio nel punto più freddo',
  B6: 'temperatura di erogazione ACS', B7: 'presenza, bilanciamento e funzionamento del ricircolo ACS',
  B8: 'temperatura alla base delle colonne di ricircolo', B9: 'ispezionabilità e disconnessione degli scambiatori',
  B10: 'censimento e taratura dei miscelatori termostatici', B11: 'tratti ACS non ricircolati',
  B12: 'documentazione di spurgo e disinfezione semestrale degli accumuli', B13: 'boccaporto o flangia di ispezione degli accumuli',
  B14: 'valvole di sezionamento degli accumuli',
  C1: 'stato e ispezionabilità dei filtri', C2: 'documentazione della manutenzione dei filtri', C3: 'perdita di carico dei filtri',
  C4: 'rigenerazione e autodisinfezione dell’addolcitore', C5: 'pulizia del catino del sale', C6: 'durezza residua a valle dell’addolcitore',
  C7: 'taratura e funzionamento del dosaggio', C8: 'biocidi PT5 o presidi medico-chirurgici idonei all’acqua potabile e scheda di sicurezza', C9: 'disinfettante residuo ai punti distali',
  C10: 'assenza di polifosfati',
  D1: 'pulizia dei rompigetto', D2: 'pulizia di soffioni, flessibili e rosette', D3: 'documentazione di pulizia trimestrale e sostituzione semestrale',
  D4: 'terminali elettronici e filtri interni', D5: 'censimento degli erogatori a scarso utilizzo', D6: 'procedura di flussaggio applicata e registrata',
  D7: 'beverini, distributori ed erogatori con filtro o serbatoio', D8: 'punti di erogazione dei locali prioritari', D9: 'usura e corrosione dei terminali, con possibile cessione di metalli',
  E1: 'umidificazione ad acqua liquida e relativa disinfezione', E2: 'disconnessione della linea di carico nei mesi di fermo',
  E3: 'pulizia della sezione di umidificazione', E4: 'drenaggio della vaschetta di condensa', E5: 'separatore di gocce delle UTA',
  E6: 'programma di ispezione e sanificazione degli impianti aeraulici', E7: 'pulizia ed efficienza delle torri evaporative',
  E8: 'trattamenti biocida, anticorrosivo e antincrostante delle torri', E9: 'posizione delle sorgenti di aerosol rispetto alle prese d’aria',
  E10: 'modalità di irrigazione', E11: 'piano di manutenzione di fontane, vasche, riuniti e piscine',
  F1: 'piano di autocontrollo', F2: 'registro d’igiene e manutenzione', F3: 'rapporti di prova precedenti',
  F4: 'registrazione mensile delle temperature', F5: 'informazione e formazione del personale', F6: 'assenza di casi di legionellosi',
  F7: 'modifiche impiantistiche e manutenzioni degli ultimi 12 mesi', F8: 'gestore dei locali prioritari',
  F9: 'affollamento e destinazione d’uso', F10: 'periodi di inutilizzo e procedure di riavvio', F11: 'qualifiche degli addetti a pulizia e disinfezione'
};

/** Oggetto di ciascun fattore di rischio dell'Allegato 12. */
export const FACTOR_SUBJECTS: Record<string, string> = {
  'FR.AF.1': 'la pulizia dei serbatoi', 'FR.AF.2': 'i rami morti', 'FR.AF.3': 'i tratti a basso utilizzo',
  'FR.AF.4': 'l’isolamento delle linee', 'FR.AF.5': 'la temperatura ai terminali', 'FR.AF.6': 'la temperatura di stoccaggio',
  'FR.AC.1': 'lo spurgo degli accumuli', 'FR.AC.2': 'la disinfezione degli accumuli', 'FR.AC.3': 'i rami morti',
  'FR.AC.4': 'i tratti a basso utilizzo', 'FR.AC.5': 'l’isolamento delle linee',
  'FR.AC.6': 'la temperatura ai terminali', 'FR.AC.7': 'la temperatura di stoccaggio',
  'FR.TC.1': 'il trattamento biocida', 'FR.TC.2': 'il controllo di corrosioni e incrostazioni',
  'FR.TC.3': 'la pulizia e la disinfezione', 'FR.IA.1': 'l’igiene dell’acqua di umidificazione',
  'FR.IA.2': 'il programma di ispezione e sanificazione', 'FR.RO': 'la manutenzione dei riuniti odontoiatrici',
  'FR.PI': 'la manutenzione delle piscine', 'FR.VI': 'la manutenzione delle vasche idromassaggio',
  'FR.IR': 'l’esposizione agli aerosol dell’irrigazione', 'FR.FO': 'la manutenzione delle fontane'
};
const ARTICLE = /^(?:il |lo |la |i |gli |le |l’)/;
/** «FR.AC.1 · spurgo degli accumuli» */
export const factorLabel = (code: string) => FACTOR_SUBJECTS[code] ? `${code} · ${FACTOR_SUBJECTS[code].replace(ARTICLE, '')}` : code;

const same = (s: string) => s.trim().replace(/[.;\s]+$/, '').replace(/\s+/g, ' ').toLocaleLowerCase('it');
/** «N.A», «n.a.», «na»: ripete la risposta, non la motiva. */
const ONLY_NA = /^n\.?\s?a\.?$/i;

/**
 * Nota da stampare: le parole restano quelle del tecnico. Si tolgono solo le frasi identiche ripetute e «N.A.» scritto come
 * nota. Una nota FR.AC.7 con una delle situazioni guidate contiene già la frase generica sul fondo non misurabile.
 */
export function printedNote(note: string | undefined, code = ''): string {
  const seen = new Set<string>();
  const parts = (note || '').trim().split(/;[ \t]+/).filter(p => {
    const key = same(p);
    if (!key || ONLY_NA.test(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const situation = code === 'FR.AC.7' && parts.some(p => /^Temperatura di stoccaggio non misurabile (?:per|perché) .*non dimostrato/i.test(p));
  return parts.filter(p => !(situation && same(p) === 'temperatura al fondo dell’accumulo non misurabile: superamento dei 60 °c non dimostrato')).join('; ');
}

/** Come lo stato di fatto cita la nota di un «No». Stringa vuota se la nota manca. */
export function quotedNote(data: VracuChecklistData, cod: string): string {
  const answer = data.sez7Answers[cod];
  const note = printedNote(answer?.rilievoStatoDiFatto, cod).replace(/[.;\s]+$/, '');
  if (cod === 'B5' && answer?.risposta === 'NO' && data.sez7Answers['B4']?.risposta === 'NO') {
    // B4 dice già perché il fondo non è misurabile: di B5 resta la conseguenza.
    const b4 = data.sez7Answers['B4'].rilievoStatoDiFatto || '';
    const guided: [RegExp, string][] = [
      [/^Misura non eseguibile perché il fondo dell’accumulo non è accessibile: (rispetto dei 60 °C non dimostrato)$/, 'Fondo dell’accumulo non accessibile per la misura'],
      [/^Misura non eseguibile per assenza di un punto di misura al fondo: (rispetto dei 60 °C non dimostrato)$/, 'Accumulo senza un punto di misura al fondo']
    ];
    for (const [rule, cause] of guided) {
      const m = rule.exec(note);
      if (m && b4.includes(cause)) return m[1];
    }
    if (!note && storageUnmeasured(data)) return 'temperatura al fondo dell’accumulo non misurabile, rispetto dei 60 °C non dimostrato';
  }
  return note;
}

/** Il testo dello stato di fatto riporta già la nota, parola per parola e con il codice della verifica. */
export function isQuoted(data: VracuChecklistData, cod: string, text: string): boolean {
  const quoted = quotedNote(data, cod);
  if (!quoted) return false;
  // Il codice deve stare nella parentesi che segue la nota: una nota breve può comparire altrove per caso.
  for (let i = text.indexOf(quoted); i >= 0; i = text.indexOf(quoted, i + 1)) {
    const tail = /^\s*\((?:voc[ei] )?([A-F]\d+(?:, [A-F]\d+)*)\)/.exec(text.slice(i + quoted.length));
    if (tail?.[1].split(', ').includes(cod)) return true;
  }
  return false;
}

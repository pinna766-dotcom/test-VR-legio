import { storageUnmeasured } from './vracu.readings';
import { COMPENSABLE_FR, measuredAnswers } from './vracu.answer-rules';
import { applyAnswerHints, declaredAnswers } from './vracu.declared-answers';
import { isNaState } from './vracu.labels';
import { evaluateTmvDeviceRow } from './vracu.logic';
import { NO_PHRASES } from './vracu.note-phrases';
import type { AlertThresholdsPreferences, FourState, VracuChecklistData } from './vracu.types';

/**
 * Suggerimenti per la nota quando il tecnico risponde «No» o «N.A.» (Sez. 5, 7 e check-list 8-ter).
 *
 * - `dati`: testo ricavato da misure e dichiarazioni già inserite;
 * - `frasi`: motivi possibili di quella risposta. Li sceglie il tecnico, nessuno entra da solo nella nota;
 * - `precisa` e `avviso`: indicazioni a schermo, mai scritte nel documento.
 */
export type NoteTarget = 'fr' | 'sez7' | 'tmv';

export interface NoteSuggestions {
  dati: string[];
  frasi: string[];
  precisa: string;
  avviso: string;
}

interface Fact { esito: string; note: string }
export type NoteFacts = ReadonlyMap<string, readonly Fact[]>;

/** Misure e dichiarazioni, per voce. Si calcola una volta sola per tutte le domande. */
export function noteFacts(d: VracuChecklistData): NoteFacts {
  const map = new Map<string, Fact[]>();
  for (const x of [...measuredAnswers(d), ...declaredAnswers(d)]) {
    if (x.target === 'sez9') continue;
    const key = `${x.target}:${x.code}`;
    map.set(key, [...(map.get(key) || []), { esito: x.esito, note: x.note }]);
  }
  return map;
}

/** Componente a cui si riferisce la domanda: se manca, la risposta giusta è «N.A.». */
interface Component { codes: string[]; assente: string; dove: string; presente: (d: VracuChecklistData) => boolean }

const row = (d: VracuChecklistData, tipo: string) => (d.filtriRows || []).some((r) => r.tipo === tipo && !!r.componenteUbicazione?.trim());
const other = (key: 'riuniti' | 'piscine' | 'vasche' | 'irrigazione' | 'fontane') => (d: VracuChecklistData) =>
  ['presente', 'SI'].includes(d.otherPlantsPresence?.[key] as string);

const COMPONENTS: Component[] = [
  { codes: ['FR.AF.1', 'FR.AF.6', 'A9', 'A10'], assente: 'Serbatoi di accumulo AFS non presenti', dove: 'Sez. 3.1', presente: (d) => !!d.coldWater.serbatoiRaccolta?.startsWith('SI_') },
  { codes: ['FR.AC.1', 'FR.AC.2', 'FR.AC.7', 'B2', 'B3', 'B4', 'B5', 'B12', 'B13', 'B14'], assente: 'Bollitori e accumuli ACS non presenti', dove: 'Sez. 3.2', presente: (d) => d.hotWater.bollitoriAccumuloPresenti === 'SI' },
  { codes: ['B8'], assente: 'Rete di ricircolo ACS non presente', dove: 'Sez. 3.2', presente: (d) => d.hotWater.reteRicircoloPresente === 'SI' },
  { codes: ['FR.TC.1', 'FR.TC.2', 'FR.TC.3', 'E7', 'E8'], assente: 'Torri e condensatori evaporativi non presenti', dove: 'Sez. 3.3', presente: (d) => d.coolingTowers.presente === 'SI' },
  { codes: ['FR.IA.2', 'E1', 'E4', 'E6'], assente: 'Impianti aeraulici non presenti', dove: 'Sez. 3.4', presente: (d) => d.aeraulic.presente === 'SI' },
  { codes: ['FR.IA.1', 'E2', 'E3'], assente: 'Umidificazione ad acqua liquida non presente', dove: 'Sez. 3.4', presente: (d) => d.aeraulic.umidificazioneAcquaLiquida === 'SI' },
  { codes: ['FR.RO'], assente: 'Riuniti odontoiatrici non presenti', dove: 'Sez. 3', presente: other('riuniti') },
  { codes: ['FR.PI'], assente: 'Piscine non presenti', dove: 'Sez. 3', presente: other('piscine') },
  { codes: ['FR.VI'], assente: 'Vasche idromassaggio non presenti', dove: 'Sez. 3', presente: other('vasche') },
  { codes: ['FR.IR', 'E10'], assente: 'Impianto di irrigazione non presente', dove: 'Sez. 3', presente: other('irrigazione') },
  { codes: ['FR.FO'], assente: 'Fontane non presenti', dove: 'Sez. 3', presente: other('fontane') },
  { codes: ['E11'], assente: 'Fontane, vasche idromassaggio, riuniti odontoiatrici e piscine non presenti', dove: 'Sez. 3', presente: (d) => (['fontane', 'vasche', 'riuniti', 'piscine'] as const).some((k) => other(k)(d)) },
  { codes: ['B10'], assente: 'Miscelatori termostatici non presenti', dove: 'Sez. 8-ter', presente: (d) => d.tmvAudit?.presente === 'SI' },
  { codes: ['C7', 'C8'], assente: 'Stazioni di dosaggio e biocidi non presenti', dove: 'Sez. 2', presente: (d) => d.structure.sistemaDisinfezione === 'SI' },
  { codes: ['D8', 'F8'], assente: 'Locali prioritari non presenti', dove: 'Sez. 2', presente: (d) => d.structure.localiPrioritari === 'SI' },
  // Componenti che non hanno una dichiarazione propria: li esclude solo il tecnico
  { codes: ['C1', 'C2', 'C3'], assente: 'Filtri non presenti', dove: '', presente: (d) => row(d, 'filtro') },
  { codes: ['C4', 'C5', 'C6'], assente: 'Addolcitore non presente', dove: '', presente: (d) => row(d, 'addolcitore') },
  { codes: ['B9'], assente: 'Scambiatori di calore non presenti', dove: '', presente: () => false },
  { codes: ['A7'], assente: 'Nessuna derivazione verso circuiti tecnici, antincendio o irrigazione', dove: '', presente: (d) => !!d.rilievoImpianto?.connessioni?.length },
  { codes: ['D1', 'D3'], assente: 'Rompigetto non presenti', dove: '', presente: () => false },
  { codes: ['D2'], assente: 'Docce non presenti', dove: '', presente: () => false },
  { codes: ['D4'], assente: 'Terminali elettronici non presenti', dove: '', presente: () => false },
  { codes: ['D7'], assente: 'Beverini, distributori ed erogatori con filtro o serbatoio non presenti', dove: '', presente: () => false },
  { codes: ['E5'], assente: 'Separatore di gocce non presente', dove: '', presente: () => false },
  { codes: ['E9'], assente: 'Torri, nebulizzatori e altri sistemi che producono aerosol non presenti', dove: '', presente: (d) => d.coolingTowers.presente === 'SI' },
  { codes: ['F10'], assente: 'Nessun periodo di inutilizzo o chiusura programmato', dove: '', presente: (d) => d.structure.periodoEsercizio === 'stagionale' }
];

const COMPENSATION: Record<string, string[]> = {
  tratti: ['Misura di compenso in atto: flussaggio periodico registrato dei tratti interessati'],
  isolamento: ['Misura di compenso in atto: controllo periodico registrato delle temperature sui tratti interessati'],
  temperatura: ['Misura di compenso in atto: disinfezione in continuo con controllo registrato del residuo']
};
const COMPENSATION_OF: Record<string, keyof typeof COMPENSATION> = {
  'FR.AF.2': 'tratti', 'FR.AF.3': 'tratti', 'FR.AC.3': 'tratti', 'FR.AC.4': 'tratti',
  'FR.AF.4': 'isolamento', 'FR.AC.5': 'isolamento',
  'FR.AF.5': 'temperatura', 'FR.AF.6': 'temperatura', 'FR.AC.6': 'temperatura', 'FR.AC.7': 'temperatura'
};

/** Anomalie del registro dispositivi (8-ter) che rispondono a ciascuna voce della check-list. */
const TMV_ANOMALY: Record<string, RegExp> = {
  'TMV-2': /^T ACS monte/, 'TMV-3': /^T AFS monte/, 'TMV-4': /^T miscelata/, 'TMV-5': /^Tratto a valle/,
  'TMV-6': /^Valvole di ritegno/, 'TMV-7': /^Filtri/, 'TMV-8': /^Test fail-safe/
};

function tmvText(d: VracuChecklistData, code: string, thresholds?: AlertThresholdsPreferences): string {
  const test = TMV_ANOMALY[code];
  if (!test) return '';
  return (d.tmvAudit?.devices || []).flatMap((r) => {
    const e = evaluateTmvDeviceRow(r, thresholds);
    return e.anomalie.filter((a) => test.test(a)).map((a) => `${e.ubicazione}: ${a.replace(/(\d)\.(\d)/g, '$1,$2')}`);
  }).join('; ');
}

const EMPTY: NoteSuggestions = { dati: [], frasi: [], precisa: '', avviso: '' };

export function noteSuggestions(
  d: VracuChecklistData, target: NoteTarget, code: string, risposta: string | undefined,
  facts: NoteFacts = noteFacts(d), thresholds?: AlertThresholdsPreferences
): NoteSuggestions {
  const na = isNaState(risposta);
  if (risposta !== 'NO' && !na) return EMPTY;
  const known = facts.get(`${target}:${code}`) || [];

  if (!na) {
    const list = NO_PHRASES[code];
    const text = target === 'tmv' ? tmvText(d, code, thresholds) : '';
    const dati = [...new Set([...known.filter((x) => x.esito === 'NO').map((x) => x.note), text])].filter(Boolean);
    const contrary = dati.length ? undefined : known.find((x) => x.esito === 'SI');
    return {
      dati, frasi: list?.frasi ?? [], precisa: list?.precisa ?? '',
      avviso: contrary ? `I dati inseriti portano invece a Sì: ${contrary.note}.` : ''
    };
  }

  if (target === 'tmv') return {
    ...EMPTY, avviso: 'N.A. vale solo se la verifica non riguarda i miscelatori presenti. Se non è stata eseguita, usa «N.V.»; se i miscelatori non ci sono, indicalo in testa alla sezione.',
    precisa: 'perché la verifica non riguarda questi miscelatori'
  };

  const dati = known.filter((x) => x.esito === 'NA').map((x) => x.note);
  const component = COMPONENTS.find((c) => c.codes.includes(code));
  const present = !!component?.presente(d);
  const compensable = COMPENSABLE_FR.has(code);
  const frasi: string[] = [];
  const avvisi: string[] = [];
  let precisa = '';

  if (code === 'B5' && storageUnmeasured(d)) {
    frasi.push('Misura non eseguibile: l’accumulo non ha un punto di misura al fondo (B4 = No)');
  } else if (component && !dati.length) {
    if (present) {
      if (!compensable) avvisi.push(`N.A. in contrasto con i dati: il componente risulta presente${component.dove ? ` in ${component.dove}` : ''}. Se non hai potuto verificare, usa «Non verif.».`);
    } else {
      frasi.push(component.assente);
      if (component.dove) avvisi.push(`Se il componente non c’è, dichiaralo in ${component.dove}: le voci collegate si compilano da sole.`);
    }
  }
  if (['FR.IA.1', 'E3'].includes(code) && present) {
    const stato = d.aeraulic.statoUmidificazione;
    if (stato === 'dismessa' || stato === 'non_in_funzione') avvisi.length = 0;
    if (stato === 'dismessa') frasi.push('Umidificazione ad acqua liquida dismessa e scollegata in modo definitivo');
    if (stato === 'non_in_funzione') frasi.push('Umidificazione ad acqua liquida ferma: voce da rivalutare prima della riaccensione');
  }
  if (compensable && !dati.length) {
    const kind = COMPENSATION_OF[code];
    const noDosing = d.structure.sistemaDisinfezione === 'NO' || isNaState(d.structure.sistemaDisinfezione);
    if (kind !== 'temperatura' || !noDosing) frasi.push(...COMPENSATION[kind]);
    avvisi.unshift(`${component && !present ? 'Se il componente c’è, ' : ''}N.A. è ammesso solo con adeguate misure di compenso già in atto, da descrivere (Allegato 12).`);
    precisa = 'quale misura, con che frequenza e dove è registrata';
  }
  // Una misura fuori limite resta un «No» anche se il tecnico sceglie N.A.
  const denied = compensable ? undefined : known.find((x) => x.esito === 'NO');
  if (denied && !dati.length) avvisi.unshift(`I dati inseriti portano invece a No: ${denied.note}.`);
  if (!component && !compensable) {
    avvisi.push('La domanda vale per ogni struttura: N.A. va motivato caso per caso. Se non hai potuto verificare, usa «Non verif.».');
    precisa = 'perché la domanda non riguarda questa struttura';
  }
  return { dati, frasi, precisa, avviso: avvisi.join(' ') };
}

const SEP = '; ';

/** Aggiunge la frase alla nota, o la toglie se c'è già. Il resto della nota non cambia. */
export function toggleNotePhrase(note: string, phrase: string): string {
  const text = note.trim();
  if (hasNotePhrase(text, phrase)) return removePhrase(text, phrase);
  return text ? `${text.replace(/[\s.;,]+$/, '')}${SEP}${phrase}` : phrase;
}

/** La frase è nella nota come elemento a sé, non come parte di una frase più lunga. */
export function hasNotePhrase(note: string, phrase: string): boolean {
  return position(note, phrase) >= 0;
}

function position(note: string, phrase: string): number {
  if (!phrase) return -1;
  for (let i = note.indexOf(phrase); i >= 0; i = note.indexOf(phrase, i + 1)) {
    const before = note.slice(0, i), after = note.slice(i + phrase.length);
    if ((!before || /[;.]\s*$/.test(before)) && (!after.trim() || /^\s*[;.]/.test(after))) return i;
  }
  return -1;
}

function removePhrase(note: string, phrase: string): string {
  const i = position(note, phrase);
  const before = note.slice(0, i).replace(/;\s*$/, '').trimEnd();
  const after = note.slice(i + phrase.length).replace(/^\s*[;.]\s*/, '').trimEnd();
  return before && after ? `${before}${/[.]$/.test(before) ? ' ' : SEP}${after}` : before || after;
}

/**
 * Cambiando risposta, una nota fatta solo di suggerimenti della risposta precedente non vale più: si svuota.
 * Se il tecnico ha scritto anche solo una parola sua, la nota resta com'è.
 */
export function noteAfterAnswerChange(note: string, previous: NoteSuggestions): string {
  let rest = note.trim();
  // Le più lunghe per prime: una frase può essere l'inizio di un'altra
  for (const phrase of [...previous.dati, ...previous.frasi].sort((a, b) => b.length - a.length)) {
    if (hasNotePhrase(rest, phrase)) rest = removePhrase(rest, phrase);
  }
  return rest ? note : '';
}

export function currentNote(d: VracuChecklistData, target: NoteTarget, code: string): string {
  return (target === 'fr' ? d.frAnswers[code]?.note : target === 'sez7' ? d.sez7Answers[code]?.rilievoStatoDiFatto : d.tmvAudit?.checklist?.[code]?.note) || '';
}

export function currentAnswer(d: VracuChecklistData, target: NoteTarget, code: string): string | undefined {
  return target === 'fr' ? d.frAnswers[code]?.risposta : target === 'sez7' ? d.sez7Answers[code]?.risposta : d.tmvAudit?.checklist?.[code]?.risposta;
}

/**
 * Inserisce o toglie un suggerimento in Sez. 5 o 7. Un testo ricavato dai dati, da solo nella nota, resta legato
 * al dato: se la misura cambia si aggiorna (refreshSuggestedAnswers).
 */
export function applyNoteSuggestion(d: VracuChecklistData, target: 'fr' | 'sez7', code: string, phrase: string, facts: NoteFacts = noteFacts(d)): VracuChecklistData {
  const risposta = currentAnswer(d, target, code) as FourState;
  const note = currentNote(d, target, code);
  const linked = (facts.get(`${target}:${code}`) || []).some((x) => x.esito === risposta && x.note === phrase);
  if (!note.trim() && linked && (risposta === 'NO' || risposta === 'NA')) return applyAnswerHints(d, [{ target, code, esito: risposta, note: phrase }]);
  const next = toggleNotePhrase(note, phrase);
  return target === 'fr'
    ? { ...d, frAnswers: { ...d.frAnswers, [code]: { ...d.frAnswers[code], note: next } } }
    : { ...d, sez7Answers: { ...d.sez7Answers, [code]: { ...d.sez7Answers[code], rilievoStatoDiFatto: next } } };
}

/** Le note della check-list 8-ter prese dal registro dispositivi seguono il registro; la risposta resta del tecnico. */
export function refreshTmvNotes(before: VracuChecklistData, after: VracuChecklistData, thresholds?: AlertThresholdsPreferences): VracuChecklistData {
  if (!after.tmvAudit || before.tmvAudit?.devices === after.tmvAudit.devices) return after;
  const checklist = { ...after.tmvAudit.checklist };
  let changed = false;
  for (const code of Object.keys(TMV_ANOMALY)) {
    const item = checklist[code];
    const old = tmvText(before, code, thresholds);
    if (item?.risposta !== 'NO' || !old || !hasNotePhrase(item.note || '', old)) continue;
    const next = tmvText(after, code, thresholds);
    if (next === old) continue;
    const rest = removePhrase(item.note.trim(), old);
    checklist[code] = { ...item, note: next ? (rest ? `${next}${SEP}${rest}` : next) : rest };
    changed = true;
  }
  return changed ? { ...after, tmvAudit: { ...after.tmvAudit, checklist } } : after;
}

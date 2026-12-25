import { samplingHistory } from './vracu.sampling-history';
import { measuredAnswers } from './vracu.answer-rules';
import { VRACU_SCHEMA } from './vracu.constants';
import { isUnverifiedState } from './vracu.logic';
import { formatMeasure, isBelow, readMeasure } from './vracu.measure';
import { readingTarget, temperatureReadings, type TemperatureReading } from './vracu.readings';
import type { ReviewTarget, VracuChecklistData } from './vracu.types';

/**
 * Risposte che discendono da ciò che il tecnico ha già dichiarato in altre sezioni.
 *
 * - `auto`: la domanda non si applica perché il componente non c'è (Allegato 12, istruzioni di Sez. 5 e 7).
 *   Si compila «N.A.» con la motivazione e si ritira se la dichiarazione cambia.
 * - le altre sono suggerimenti accanto alla domanda, da applicare con un tocco.
 * - «GUIDA»: il dato non basta a rispondere; la nota dice che cosa chiede davvero la domanda.
 */
export interface DeclaredAnswer {
  target: 'fr' | 'sez7' | 'sez9';
  code: string;
  esito: 'SI' | 'NO' | 'NA' | 'GUIDA';
  note: string;
  auto?: boolean;
  /** Campo in cui il componente è dichiarato assente. */
  source?: string;
  /** Misure che smentiscono l'assenza dichiarata. */
  misure?: ReviewTarget[];
}

const PREFIX = { fr: 'fr:', sez7: 's7:', sez9: 's9:' } as const;
const keyOf = (x: { target: 'fr' | 'sez7' | 'sez9'; code: string }) => PREFIX[x.target] + x.code;

export function declaredAnswers(d: VracuChecklistData): DeclaredAnswer[] {
  const out: DeclaredAnswer[] = [];
  const has = (target: DeclaredAnswer['target'], code: string) => out.some((x) => x.target === target && x.code === code);
  const add = (codes: string | string[], esito: DeclaredAnswer['esito'], note: string, source?: string) => {
    for (const code of [codes].flat()) {
      const target = code.startsWith('FR.') ? 'fr' : /^[A-F]\d+$/.test(code) ? 'sez7' : 'sez9';
      // Vale la prima regola: le assenze precedono le indicazioni di dettaglio.
      if (!has(target, code)) out.push({ target, code, esito, note, ...(source ? { auto: true, source } : {}) });
    }
  };
  /** «NO» o «N.A.» in una dichiarazione di presenza: il componente non c'è. `null` se c'è o non si sa. */
  const absent = (value: string | undefined, what: string, where: string, reasonKey?: string): string | null => {
    if (value === 'NO' || value === 'assente') return `${what} (dichiarato in ${where})`;
    if (value !== 'NA' && value !== 'na') return null;
    const reason = reasonKey ? d.naMotivi?.[reasonKey]?.trim() : '';
    return `${what} (N.A. in ${where}${reason ? `: ${reason}` : ''})`;
  };
  const c = d.coldWater, h = d.hotWater, s = d.structure, other = d.otherPlantsPresence;
  const s7 = (code: string) => d.sez7Answers[code]?.risposta;

  // --- 3.1 Accumuli AFS: FR.AF.1, FR.AF.6 («non applicabile se non presenti»), A9 e A10 («se presenti»)
  const noTank = absent(c.serbatoiRaccolta, 'Nessun serbatoio di accumulo AFS', 'Sez. 3.1', 'cw_serbatoiRaccolta');
  if (noTank) add(['FR.AF.1', 'FR.AF.6', 'A9', 'A10'], 'NA', noTank, 'field-cw-serbatoi');
  else if (c.serbatoiRaccolta?.startsWith('SI_')) {
    if (c.puliziaAnnuale === 'SI') {
      add('FR.AF.1', 'SI', 'Svuotamento e pulizia almeno annuale effettuati (Sez. 3.1): non serve un’azione alternativa');
      add('A10', 'GUIDA', 'In Sez. 3.1 la pulizia annuale è dichiarata: qui serve il documento che la prova (verbale, registro). Senza documento la risposta è No.');
    } else if (c.puliziaAnnuale === 'NO') {
      add('FR.AF.1', 'GUIDA', 'La pulizia annuale non è effettuata (Sez. 3.1): Sì solo se esiste un’azione di controllo alternativa documentata, altrimenti No.');
      add('A10', 'NO', 'Svuotamento e pulizia annuale non effettuati (Sez. 3.1)');
    }
  }

  // --- 3.2 Accumuli ACS: FR.AC.1/2/7, B2-B5, B12-B14
  const noStore = absent(h.bollitoriAccumuloPresenti, 'Nessun bollitore o accumulo ACS', 'Sez. 3.2', 'hw_bollitoriAccumuloPresenti');
  if (noStore) add(['FR.AC.1', 'FR.AC.2', 'FR.AC.7', 'B2', 'B3', 'B4', 'B5', 'B12', 'B13', 'B14', 'accumuli_acs'], 'NA', noStore, 'field-hw-bollitori');
  else if (h.bollitoriAccumuloPresenti === 'SI') {
    if (h.disinfezioneSemestraleBollitori === 'SI') {
      add('FR.AC.2', 'SI', 'Disinfezione almeno semestrale effettuata (Sez. 3.2): non serve un’azione alternativa');
      add('B12', 'GUIDA', 'In Sez. 3.2 la disinfezione semestrale è dichiarata: qui servono i documenti, anche dello spurgo periodico. Senza documenti la risposta è No.');
    } else if (h.disinfezioneSemestraleBollitori === 'NO') {
      add('FR.AC.2', 'GUIDA', 'La disinfezione semestrale non è effettuata (Sez. 3.2): Sì solo se esiste un’azione di controllo alternativa adeguata e documentata, altrimenti No.');
      add('B12', 'NO', 'Disinfezione almeno semestrale degli accumuli non effettuata (Sez. 3.2)');
    }
    if (h.bollitoriIsolati === 'NO') add('B3', 'NO', 'Accumuli non isolati termicamente (Sez. 3.2)');
    else if (h.bollitoriIsolati === 'SI') add('B3', 'GUIDA', 'L’isolamento è dichiarato in Sez. 3.2: la domanda chiede anche coperture integre e nessuna dispersione.');
    if (s7('B2') === 'NO') add('FR.AC.1', 'NO', 'Accumuli senza valvola di fondo accessibile e manovrabile (B2 = No): lo spurgo da quella valvola non è eseguibile');
    if (s7('B4') === 'NO') {
      add('B5', 'GUIDA', 'B4 = No: il fondo non è misurabile. Rispondi No (60 °C non dimostrati) oppure N.A. con la nota che lo spiega. Sì non è ammesso.');
      add('FR.AC.7', 'GUIDA', 'B4 = No: il fondo non è misurabile. Rispondi No: il monitoraggio non dimostra i 60 °C, e il fattore conta nel livello di rischio. N.A. esclude il fattore dal conteggio e l’Allegato 12 lo ammette solo con misure di compenso già in atto, da descrivere nella nota.');
    }
  }

  // --- 3.2 Ricircolo: senza rete non c'è nulla da bilanciare (B7) né da misurare (B8). L'assenza si valuta in B11, sui tratti non ricircolati.
  const noLoop = absent(h.reteRicircoloPresente, 'Rete di ricircolo ACS assente', 'Sez. 3.2', 'hw_reteRicircoloPresente');
  if (noLoop) {
    add(['B7', 'B8', 'ricircolo_acs'], 'NA', noLoop, 'field-hw-ricircolo');
    add('B11', 'GUIDA', 'Senza ricircolo tutta la rete ACS è non ricircolata: Sì solo se i tratti dal produttore ai terminali sono brevi.');
  } else if (h.reteRicircoloPresente === 'SI') {
    if (h.ricircoloInFunzione === 'NO') add('B7', 'NO', 'Ricircolo presente ma non in funzione (Sez. 3.2)');
    else if (h.ricircoloInFunzione === 'SI') add('B7', 'GUIDA', 'Presenza e funzionamento sono dichiarati in Sez. 3.2: resta da accertare il bilanciamento della rete.');
  }

  // --- 3.3 Torri, 3.4 impianti aeraulici, altri impianti (i fattori FR li allinea syncPlantPresence)
  const noTower = absent(d.coolingTowers.presente, 'Torri e condensatori evaporativi assenti', 'Sez. 3.3', 'ct_presente');
  if (noTower) add(['E7', 'E8'], 'NA', noTower, 'field-ct-presente');
  const noUta = absent(d.aeraulic.presente, 'Impianti aeraulici assenti', 'Sez. 3.4', 'uta_presente');
  const noHumidifier = absent(d.aeraulic.umidificazioneAcquaLiquida, 'Umidificazione ad acqua liquida assente', 'Sez. 3.4', 'uta_umidificazioneAcquaLiquida');
  if (noUta) add(['E1', 'E2', 'E3', 'E4', 'E5', 'E6'], 'NA', noUta, 'field-uta-presente');
  else if (d.aeraulic.presente === 'SI' && noHumidifier) {
    add(['FR.IA.1', 'E2', 'E3'], 'NA', noHumidifier, 'field-uta-presente');
    add('E1', 'SI', `${noHumidifier}: le UTA sono prive della sezione`);
  } else if (d.aeraulic.umidificazioneAcquaLiquida === 'SI' && d.aeraulic.statoUmidificazione === 'dismessa') {
    add(['FR.IA.1', 'E3'], 'GUIDA', 'Umidificazione dismessa (Sez. 3.4): N.A. solo se è scollegata in modo definitivo. Alla riaccensione la voce torna applicabile e va elencata in Sez. 10.');
  } else if (d.aeraulic.umidificazioneAcquaLiquida === 'SI' && d.aeraulic.statoUmidificazione === 'non_in_funzione') {
    add('FR.IA.1', 'GUIDA', 'Umidificazione ferma, non scollegata (Sez. 3.4): se scegli N.A. vale finché resta ferma, e va elencata in Sez. 10.');
  }
  const noIrrigation = absent(other?.irrigazione, 'Impianto di irrigazione assente', 'Sez. 3.5', 'plant_irrigazione');
  if (noIrrigation) add('E10', 'NA', noIrrigation, 'quick-plant-bar');
  const pools = [other?.fontane, other?.vasche, other?.riuniti, other?.piscine];
  const gone = (v: string | undefined) => v === 'assente' || v === 'na' || v === 'NO' || v === 'NA';
  if (pools.every(gone)) add('E11', 'NA', 'Fontane, vasche idromassaggio, riuniti odontoiatrici e piscine assenti (dichiarati in Sez. 3)', 'quick-plant-bar');
  if (noTower && noIrrigation && gone(other?.fontane) && gone(other?.vasche) && (noUta || noHumidifier)) {
    add('E9', 'NA', 'Nessun impianto che produce aerosol tra quelli censiti in Sez. 3');
  }

  // --- 8-ter Miscelatori
  const noMixer = d.tmvAudit?.presente === 'NO' ? 'Miscelatori termostatici assenti (dichiarato in Sez. 8-ter)'
    : d.tmvAudit?.presente === 'NA' ? `Miscelatori termostatici: N.A. in Sez. 8-ter${d.tmvAudit.naMotivo?.trim() ? ` (${d.tmvAudit.naMotivo.trim()})` : ''}` : null;
  if (noMixer) add('B10', 'NA', noMixer, 'sec-tmv');

  // --- 2 Struttura e gestione
  const noDosing = absent(s.sistemaDisinfezione, 'Nessun sistema di disinfezione o dosaggio', 'Sez. 2', 'sistemaDisinfezione');
  if (noDosing) add(['C7', 'C8'], 'NA', noDosing, 'field-structure-disinfezione');
  else if (s.sistemaDisinfezione === 'SI') {
    if (s.schedaSicurezzaDisponibile === 'NO') add('C8', 'NO', 'Scheda di sicurezza del disinfettante non disponibile (Sez. 2)');
    else if (s.schedaSicurezzaDisponibile === 'SI') add('C8', 'GUIDA', 'La scheda di sicurezza è disponibile (Sez. 2): verifica anche che il prodotto sia PT5 o presidio medico-chirurgico per acque destinate al consumo umano.');
  }
  const noPriority = absent(s.localiPrioritari, 'Nessun locale prioritario', 'Sez. 2', 'localiPrioritari');
  if (noPriority) add(['D8', 'F8'], 'NA', noPriority, 'field-structure-locali-prioritari');
  if (s.pianoGestione === 'NO') add('F1', 'NO', 'Piano di gestione o autocontrollo inesistente (Sez. 2)');
  else if (s.pianoGestione === 'SI') add('F1', 'GUIDA', 'Il piano esiste (Sez. 2): la domanda chiede anche che sia applicato.');
  if (s.registroIgiene === 'NO') add('F2', 'NO', 'Registro d’igiene e manutenzione inesistente (Sez. 2)');
  else if (s.registroIgiene === 'SI') add('F2', 'GUIDA', 'Il registro esiste (Sez. 2): la domanda chiede anche che sia aggiornato e tracciabile.');
  if (s.campionamentiEffettuati === 'NO') add('F3', 'NO', 'Nessun campionamento precedente (Sez. 2): non esistono rapporti di prova');
  else if (s.campionamentiEffettuati === 'SI') {
    const history = samplingHistory(d);
    if (history === 'visionati') add('F3', 'SI', 'Referti dei campionamenti precedenti visionati (Sez. 2)');
    else if (history === 'non_disponibili') add('F3', 'NO', 'Campionamenti precedenti dichiarati, referti non esibiti (Sez. 2)');
    else add('F3', 'GUIDA', 'I campionamenti sono stati eseguiti (Sez. 2): Sì solo se i rapporti di prova sono disponibili.');
  }
  if (s.legionellaCasiSegnalati === 'SI') add('F6', 'NO', 'Casi di legionellosi segnalati (Sez. 2)');
  else if (s.legionellaCasiSegnalati === 'NO') add('F6', 'SI', 'Nessun caso di legionellosi segnalato (Sez. 2)');
  if (s.periodoEsercizio === 'annuale') add('F10', 'GUIDA', 'Esercizio annuale (Sez. 2): N.A. solo se non ci sono nemmeno chiusure o reparti inutilizzati programmati.');

  // --- 3.5 Rilievo della rete
  const survey = d.rilievoImpianto;
  if (survey?.baseRilievo === 'schemi_aggiornati') add('A2', 'SI', 'Schemi idraulici aggiornati e verificati in sopralluogo (Sez. 3.5)');
  else if (survey?.baseRilievo) add('A2', 'NO', survey.baseRilievo === 'solo_sopralluogo' ? 'Schemi idraulici non disponibili (Sez. 3.5)' : 'Schemi idraulici disponibili ma non aggiornati (Sez. 3.5)');
  if (survey?.consegna.contatore === 'NO') add('A1', 'NO', 'Contatore assente al punto di consegna (Sez. 3.5)');
  if (survey?.consegna.valvolaNonRitorno === 'NO') add('A11', 'GUIDA', 'In Sez. 3.5 manca la valvola di non ritorno: Sì solo se è installato un disconnettore distinto.');
  else if (survey?.consegna.valvolaNonRitorno === 'SI') add('A11', 'GUIDA', 'In Sez. 3.5 c’è una valvola di non ritorno: verifica che sia il disconnettore previsto dalle norme citate.');
  const links = survey?.connessioni || [];
  const open = links.filter((x) => x.antiriflusso === 'NO').length;
  if (open) add('A7', 'NO', `${open === 1 ? 'Una connessione' : `${open} connessioni`} con reti non potabili senza protezione dal riflusso (Sez. 3.5)`);
  else if (links.length && links.every((x) => x.antiriflusso === 'SI')) add('A7', 'GUIDA', 'Le connessioni censite in Sez. 3.5 hanno la protezione: la domanda chiede anche che i dispositivi siano verificati.');

  // --- 8.3 Filtri, addolcitori e dosaggio
  const rows = d.filtriRows || [];
  const filters = rows.filter((r) => r.tipo === 'filtro');
  const dirty = filters.filter((r) => r.statoElemento === 'da_pulire' || r.statoElemento === 'da_sostituire');
  const name = (list: typeof rows) => list.map((r) => r.componenteUbicazione?.trim() || 'senza ubicazione').join('; ');
  if (dirty.length) add('C1', 'NO', `Filtri da pulire o sostituire (Sez. 8.3): ${name(dirty)}`);
  const undocumented = filters.filter((r) => r.manutenzioneDocumentata === 'NO');
  if (undocumented.length) add('C2', 'NO', `Manutenzione non documentata (Sez. 8.3): ${name(undocumented)}`);
  else if (filters.length && filters.every((r) => r.manutenzioneDocumentata === 'SI')) add('C2', 'SI', `Manutenzione documentata per tutti i filtri di Sez. 8.3 (${filters.length})`);
  const hardness = rows.filter((r) => r.tipo === 'addolcitore').map((r) => ({ r, m: readMeasure(r.durezzaValle) })).filter((x) => x.m.value !== null);
  const soft = hardness.filter((x) => isBelow(x.m, 15) === true);
  if (soft.length) add('C6', 'NO', `Durezza a valle inferiore a 15 °f (Sez. 8.3): ${soft.map((x) => `${name([x.r])} ${formatMeasure(x.m)} °f`).join('; ')}`);
  else if (hardness.length && hardness.every((x) => isBelow(x.m, 15) === false)) add('C6', 'SI', `Durezza a valle ≥ 15 °f (Sez. 8.3): ${hardness.map((x) => `${name([x.r])} ${formatMeasure(x.m)} °f`).join('; ')}`);

  // --- Componenti esclusi in Sez. 9 o voci già «N.A.» in Sez. 7
  if (d.sez9Components['addolcitori']?.esito === 'non_presente') add(['C4', 'C5', 'C6'], 'NA', 'Addolcitore non presente (Sez. 9)');
  if (s7('C4') === 'NA') add(['C5', 'C6'], 'NA', 'Addolcitore non presente (C4 = N.A.)');
  if (d.sez9Components['scambiatori']?.esito === 'non_presente') add('B9', 'NA', 'Scambiatori non presenti (Sez. 9)');
  if (d.sez9Components['filtri']?.esito === 'non_presente') add(['C2', 'C3'], 'NA', 'Filtri non presenti (Sez. 9)');
  if (s7('C1') === 'NA') add(['C2', 'C3'], 'NA', 'Filtri non presenti (C1 = N.A.)');

  // Una misura registrata smentisce l'assenza dichiarata: non si compila, si segnala.
  // Conta solo un valore letto su quel componente: «N.A.», un trattino o un testo non provano che ci sia.
  const readings = temperatureReadings(d).filter((r) => r.measure.value !== null);
  return out.map((x) => {
    const test = x.auto ? MEASURED_COMPONENT[x.code] : undefined;
    const misure = test ? readings.filter(test).map(readingTarget) : [];
    return misure.length
      ? { target: x.target, code: x.code, esito: 'GUIDA', source: x.source, misure,
          note: `Dati in contrasto: ${x.note}, ma in Sez. 8 c’è una misura su questo componente (${misure.map((m) => m.label).join('; ')}). Correggi il dato sbagliato.` }
      : x;
  });
}

const hotStore = (r: TemperatureReading) => r.kind === 'accumulo' && r.circuit === 'ACS';
const loop = (r: TemperatureReading) => r.kind === 'ricircolo' && r.circuit === 'ACS';
const MEASURED_COMPONENT: Record<string, (r: TemperatureReading) => boolean> = {
  'FR.AF.6': (r) => r.kind === 'accumulo' && r.circuit === 'AFS' && !r.bollitore,
  'FR.AC.7': hotStore, B5: hotStore, B4: (r) => hotStore(r) && r.fondo,
  B7: loop, B8: loop
};

/** Un componente dichiarato assente, con le risposte e le misure che lo danno per presente. */
export interface DeclarationConflict {
  source: ReviewTarget;
  note: string;
  risposte: { target: 'fr' | 'sez7'; code: string; risposta: 'SI' | 'NO' }[];
  misure: ReviewTarget[];
}

const sourceTarget = (id: string): ReviewTarget => ({
  sectionId: id === 'sec-tmv' ? id : id.startsWith('field-structure') ? 'sec-2' : 'sec-3', targetId: id, label: 'Presenza del componente'
});

/** «No» e «N.A.» dicono entrambi che il componente non c'è: il contrasto resta finché non cambiano le voci collegate. */
export function declarationConflicts(d: VracuChecklistData): DeclarationConflict[] {
  const map = new Map<string, DeclarationConflict>();
  for (const x of declaredAnswers(d)) {
    if (!x.source || x.target === 'sez9') continue;
    const risposta = (x.target === 'fr' ? d.frAnswers?.[x.code] : d.sez7Answers?.[x.code])?.risposta;
    const answered = !x.misure && (risposta === 'SI' || risposta === 'NO');
    if (!answered && !x.misure) continue;
    const note = x.note.replace(/^Dati in contrasto: /, '').replace(/, ma in Sez\. 8 c’è una misura.*$/, '');
    const key = `${x.source}|${note}`;
    const group = map.get(key) ?? { source: sourceTarget(x.source), note, risposte: [], misure: [] };
    map.set(key, group);
    if (answered) group.risposte.push({ target: x.target, code: x.code, risposta });
    for (const m of x.misure ?? []) if (!group.misure.some((o) => o.targetId === m.targetId)) group.misure.push(m);
  }
  return [...map.values()];
}

/** Porta a «N.A.» le risposte rimaste su un componente assente. Quelle di prima restano nello storico. */
export function alignToDeclaration(d: VracuChecklistData, conflict: DeclarationConflict): VracuChecklistData {
  const risposteArchiviate = { ...d.risposteArchiviate };
  for (const x of conflict.risposte) {
    const nota = (x.target === 'fr' ? d.frAnswers[x.code]?.note : d.sez7Answers[x.code]?.rilievoStatoDiFatto)?.trim() || '';
    risposteArchiviate[PREFIX[x.target] + x.code] = { risposta: x.risposta, nota };
  }
  return applyDeclaredAnswers(applyAnswerHints({ ...d, risposteArchiviate },
    conflict.risposte.map(({ target, code }) => ({ target, code, esito: 'NA' as const, note: conflict.note }))));
}

const COMPONENT_NAMES: Record<string, string> = { accumuli_acs: 'Accumuli di acqua calda sanitaria', ricircolo_acs: 'Rete di ricircolo ACS' };

/**
 * Compila «N.A.» dove il componente è dichiarato assente e lo ritira se la dichiarazione cambia.
 * Non sostituisce mai una risposta o una nota del tecnico.
 */
export function applyDeclaredAnswers(input: VracuChecklistData): VracuChecklistData {
  const d = refreshSuggestedAnswers(input);
  const before = d.risposteDichiarate ?? {};
  const now: Record<string, string> = {};
  const frAnswers = { ...d.frAnswers };
  const sez7Answers = { ...d.sez7Answers };
  const sez9Components = { ...d.sez9Components };
  let changed = false;

  const read = (key: string): { open: boolean; na: boolean; text: string } => {
    const code = key.slice(3);
    if (key.startsWith('s9:')) {
      const x = sez9Components[code];
      return { open: !x?.esito || x.esito === 'non_verificato', na: x?.esito === 'non_presente', text: x?.statoDiFatto?.trim() || '' };
    }
    const risposta = key.startsWith('fr:') ? frAnswers[code]?.risposta : sez7Answers[code]?.risposta;
    const text = key.startsWith('fr:') ? frAnswers[code]?.note : sez7Answers[code]?.rilievoStatoDiFatto;
    return { open: isUnverifiedState(risposta), na: risposta === 'NA', text: text?.trim() || '' };
  };
  const write = (key: string, na: boolean, text: string) => {
    changed = true;
    const code = key.slice(3);
    if (key.startsWith('fr:')) frAnswers[code] = { ...frAnswers[code], risposta: na ? 'NA' : 'NON_VERIFICATO', note: text };
    else if (key.startsWith('s7:')) sez7Answers[code] = { risposta: na ? 'NA' : 'NON_VERIFICATO', rilievoStatoDiFatto: text };
    else sez9Components[code] = { ...sez9Components[code], esito: na ? 'non_presente' : 'non_verificato', statoDiFatto: text };
  };

  for (const x of declaredAnswers(d)) {
    const key = keyOf(x);
    const managed = key in before;
    if (!x.auto && !(managed && x.esito === 'NA')) continue;
    const text = x.target === 'sez9' ? `${COMPONENT_NAMES[x.code]}: componente non presente. ${x.note}.` : x.note;
    const current = read(key);
    if (current.na && (!current.text || current.text === text || current.text === before[key])) {
      if (current.text !== text) write(key, true, text);
      now[key] = text;
    } else if (managed) {
      now[key] = before[key]; // il tecnico ha cambiato la voce compilata: la sua scelta resta
    } else if (x.auto && current.open && !current.text) {
      write(key, true, text);
      now[key] = text;
    }
  }
  for (const [key, text] of Object.entries(before)) {
    if (key in now) continue;
    const current = read(key);
    if (current.text === text && (current.na || current.open)) write(key, false, '');
  }

  // Tabella 8.6: segue la dichiarazione di Sez. 3.2 finché non contiene misure
  const loop = d.hotWater.reteRicircoloPresente;
  const measuredLoop = d.ricircoloRows.some((r) => r.tempMandata?.trim() || r.tempRitorno?.trim());
  const FLAG = 'x8:ricircolo';
  let ricircoloNonPresente = d.ricircoloNonPresente;
  if ((loop === 'NO' || loop === 'NA') && !measuredLoop) {
    if (FLAG in before) now[FLAG] = before[FLAG];
    else if (!ricircoloNonPresente) { ricircoloNonPresente = true; now[FLAG] = 'auto'; }
  } else if (FLAG in before && ricircoloNonPresente) ricircoloNonPresente = false;

  const same = Object.keys(now).length === Object.keys(before).length && Object.entries(now).every(([k, v]) => before[k] === v);
  if (!changed && same && ricircoloNonPresente === d.ricircoloNonPresente) return d;
  return { ...d, frAnswers, sez7Answers, sez9Components, ricircoloNonPresente, risposteDichiarate: now };
}

export interface AnswerHint {
  target: 'fr' | 'sez7';
  code: string;
  esito: 'SI' | 'NO' | 'NA' | 'GUIDA';
  note: string;
  /** Testo da scrivere nella voce, se diverso dalla spiegazione mostrata. */
  testo?: string;
  /** La risposta attuale contraddice ciò che è già stato dichiarato o misurato. */
  contrasto: boolean;
}

/** Suggerimenti da mostrare accanto alle domande di Sez. 5 e 7, da dichiarazioni e misure. */
export function answerHints(d: VracuChecklistData): Map<string, AnswerHint> {
  const map = new Map<string, AnswerHint>();
  const put = (target: 'fr' | 'sez7', code: string, esito: AnswerHint['esito'], note: string, testo?: string) => {
    const key = PREFIX[target] + code;
    if (map.has(key)) return;
    const answer = target === 'fr' ? d.frAnswers[code]?.risposta : d.sez7Answers[code]?.risposta;
    const open = isUnverifiedState(answer);
    const conflict = note.startsWith('Dati in contrasto');
    // Un «Sì» o un'indicazione non correggono una risposta già data; un'assenza o una misura fuori limite sì.
    const wrong = esito === 'NA' ? answer === 'SI' || answer === 'NO' : esito === 'NO' ? answer === 'SI' : conflict;
    if (open || wrong) map.set(key, { target, code, esito, note, ...(testo !== undefined ? { testo } : {}), contrasto: !open });
  };
  const declared = declaredAnswers(d).filter((x) => x.target !== 'sez9') as (DeclaredAnswer & { target: 'fr' | 'sez7' })[];
  for (const x of declared) if (x.auto || x.note.startsWith('Dati in contrasto')) put(x.target, x.code, x.esito, x.note);
  for (const x of measuredAnswers(d)) put(x.target, x.code, x.esito === 'SOSPESO' ? 'GUIDA' : x.esito, x.note);
  // Impianto escluso e poi riattivato: la risposta di prima si propone, non si ripristina da sola
  for (const [key, old] of Object.entries(d.risposteArchiviate ?? {})) {
    if (key.startsWith('s9:') || (old.risposta !== 'SI' && old.risposta !== 'NO')) continue;
    put(key.startsWith('fr:') ? 'fr' : 'sez7', key.slice(3), old.risposta,
      `Risposta data prima che l’impianto fosse escluso${old.nota ? `: «${old.nota}»` : ''}. Riconferma solo se vale ancora.`, old.nota);
  }
  for (const x of declared) put(x.target, x.code, x.esito, x.note);
  return map;
}

/** Applica un suggerimento scelto dal tecnico. Un «N.A.» resta legato alla dichiarazione da cui viene. */
export function applyAnswerHints(d: VracuChecklistData, hints: readonly Pick<AnswerHint, 'target' | 'code' | 'esito' | 'note' | 'testo'>[]): VracuChecklistData {
  const frAnswers = { ...d.frAnswers };
  const sez7Answers = { ...d.sez7Answers };
  const risposteDichiarate = { ...d.risposteDichiarate };
  const noteSuggerite = { ...d.noteSuggerite };
  for (const { target, code, esito, testo, note: explanation } of hints) {
    if (esito === 'GUIDA') continue;
    const note = testo ?? explanation;
    // Una risposta riconfermata dallo storico è del tecnico: non segue più i dati.
    if (testo === undefined && esito !== 'NA') noteSuggerite[PREFIX[target] + code] = note;
    else delete noteSuggerite[PREFIX[target] + code];
    if (target === 'fr') frAnswers[code] = { ...frAnswers[code], risposta: esito, note };
    else sez7Answers[code] = { risposta: esito, rilievoStatoDiFatto: note };
    if (esito === 'NA') risposteDichiarate[PREFIX[target] + code] = note;
    else delete risposteDichiarate[PREFIX[target] + code];
  }
  return { ...d, frAnswers, sez7Answers, risposteDichiarate, noteSuggerite };
}

/**
 * Una risposta presa da un suggerimento vale finché vale il dato da cui viene. Se la misura o la dichiarazione
 * cambia, il testo si aggiorna; se non la sostiene più, la voce torna da verificare. Appena il tecnico tocca
 * la nota, la risposta è sua e non viene più modificata.
 */
export function refreshSuggestedAnswers(d: VracuChecklistData): VracuChecklistData {
  const before = Object.entries(d.noteSuggerite ?? {});
  if (!before.length) return d;
  const facts = new Map<string, { esito: string; note: string }>();
  const put = (x: { target: 'fr' | 'sez7' | 'sez9'; code: string; esito: string; note: string }) => {
    if (x.esito !== 'GUIDA' && !facts.has(keyOf(x) + x.esito)) facts.set(keyOf(x) + x.esito, x);
  };
  const measured = measuredAnswers(d);
  measured.forEach(put);
  declaredAnswers(d).forEach(put);
  const denied = new Set(measured.filter((x) => x.esito !== 'SI').map(keyOf));

  const frAnswers = { ...d.frAnswers };
  const sez7Answers = { ...d.sez7Answers };
  const noteSuggerite: Record<string, string> = {};
  let changed = false;
  for (const [key, text] of before) {
    const code = key.slice(3), fr = key.startsWith('fr:');
    const risposta = fr ? frAnswers[code]?.risposta : sez7Answers[code]?.risposta;
    const current = (fr ? frAnswers[code]?.note : sez7Answers[code]?.rilievoStatoDiFatto)?.trim();
    if (current !== text || (risposta !== 'SI' && risposta !== 'NO')) { changed = true; continue; }
    const fact = facts.get(key + risposta);
    const holds = !!fact && !(risposta === 'SI' && denied.has(key));
    if (holds && fact.note === text) { noteSuggerite[key] = text; continue; }
    changed = true;
    const note = holds ? fact.note : '';
    if (holds) noteSuggerite[key] = note;
    if (fr) frAnswers[code] = { ...frAnswers[code], risposta: holds ? risposta : 'NON_VERIFICATO', note };
    else sez7Answers[code] = { risposta: holds ? risposta : 'NON_VERIFICATO', rilievoStatoDiFatto: note };
  }
  return changed ? { ...d, frAnswers, sez7Answers, noteSuggerite } : d;
}

export function questionText(target: 'fr' | 'sez7', code: string): string {
  if (target === 'sez7') return VRACU_SCHEMA.section7.find((i) => i.cod === code)?.domanda || '';
  return VRACU_SCHEMA.section5.flatMap((p) => p.factors).find((f) => f.code === code)?.label || '';
}

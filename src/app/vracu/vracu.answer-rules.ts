import { fieldPointLabel, terminalCheckCode, type FieldPoint } from './vracu.field-points';
import type { TempMeasurementRow, VracuChecklistData } from './vracu.types';

/**
 * Risposte che le misure e i rilievi di campo permettono di dare alle domande di Sez. 5 e 7.
 *
 * Ogni regola parte dal testo della domanda e dalle istruzioni di compilazione dell'app (guida, Sez. 4):
 * - i valori sono quelli scritti nella domanda, non le soglie interne di allerta;
 * - una misura risponde solo alla domanda che riguarda quel punto (terminale, accumulo, ricircolo);
 * - «NO» quando il rilievo smentisce la domanda; «SI» (solo proposto) quando la dimostra per intero;
 * - «SOSPESO» quando c'è un rilievo ma manca qualcosa perché sia una risposta: `note` dice cosa.
 */
export interface MeasuredAnswer {
  target: 'fr' | 'sez7';
  code: string;
  esito: 'SI' | 'NO' | 'SOSPESO';
  note: string;
}

/** Valori scritti nelle domande (Allegato 12 e Sez. 7). */
const T_EROGAZIONE = 50;
const T_COLONNA = 50;
const T_ACCUMULO = 60;
const T_FREDDA = 20;
const PORTATA_MIN = 5;

const filled = (s: string | null | undefined) => !!s?.trim();
const fmt = (n: number) => String(n).replace('.', ',');
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const names = (list: { name: string }[]) => list.map((x) => x.name).join('; ');

function parse(raw: string | undefined): number | null {
  const clean = (raw || '').trim().replace(',', '.').replace(/\s*(°\s*c|l\/min)$/i, '');
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
}

export type ControlPointKind = 'terminale' | 'accumulo' | 'ricircolo' | 'altro';

/**
 * Che cosa misura una riga di 8.1. La tabella raccoglie anche accumuli e colonne di ricircolo:
 * non sono temperature di erogazione. Il tipo scelto nella Scheda di campo prevale sul nome.
 */
export function controlPointKind(d: VracuChecklistData, row: Pick<TempMeasurementRow, 'id' | 'puntoControllo'>): ControlPointKind {
  const point = d.schedaCampo?.punti.find((p) => p.righe.temperatura === row.id);
  if (point?.tipo) {
    if (point.tipo === 'fondo_bollitore' || point.tipo === 'serbatoio_afs') return 'accumulo';
    if (point.tipo === 'ritorno_ricircolo') return 'ricircolo';
    return point.tipo === 'mandata_acs' || point.tipo === 'consegna' ? 'altro' : 'terminale';
  }
  const name = (row.puntoControllo || '').toLowerCase();
  if (/lavab|docc|bidet|lavell|vasca|rubinett|erogator|terminal|bagn|\bwc\b|cucina|fontanell/.test(name)) return 'terminale';
  if (/ricircol|\britorno\b|base (della )?colonna/.test(name)) return 'ricircolo';
  if (/bollitor|accumul|\bboiler|serbatoi/.test(name)) return 'accumulo';
  if (/\bmandata\b|punto di consegna|\bcontatore\b/.test(name)) return 'altro';
  return 'terminale';
}

interface Reading { name: string; value: number; scorrimento?: string; fondo?: boolean }

function terminalNote(limit: string, list: Reading[]): string {
  const at = (r: Reading) => {
    const s = (r.scorrimento || '').trim().replace(/\s*sec(ondi)?$/i, ' s');
    return `${r.name} (${fmt(r.value)} °C ${s ? `dopo ${/^\d+([.,]\d+)?$/.test(s) ? `${s} s` : s}` : ', tempo di scorrimento non annotato'})`.replace(' ,', ',');
  };
  return list.map((r) => `Rilevata T ${limit} °C al punto ${at(r)}`).join('; ');
}

export function measuredAnswers(d: VracuChecklistData): MeasuredAnswer[] {
  const out: MeasuredAnswer[] = [];
  const add = (target: 'fr' | 'sez7', code: string, esito: MeasuredAnswer['esito'], note: string) => out.push({ target, code, esito, note });

  // --- Temperature: ogni riga di 8.1 risponde per il punto che misura
  const hot: Reading[] = [], cold: Reading[] = [];
  const hotStore: Reading[] = [], coldStore: Reading[] = [], returns: Reading[] = [];
  for (const row of d.temperatureRows || []) {
    const kind = controlPointKind(d, row);
    const name = (row.puntoControllo || '').trim() || 'Punto non denominato';
    const acs = parse(row.tempAcs), afs = parse(row.tempAfs);
    if (acs !== null) {
      const r = { name, value: acs, scorrimento: row.tempoScorrimento, fondo: /fondo/i.test(name) };
      if (kind === 'terminale') hot.push(r);
      else if (kind === 'accumulo') hotStore.push(r);
      else if (kind === 'ricircolo') returns.push(r);
    }
    if (afs !== null) {
      const r = { name, value: afs, scorrimento: row.tempoScorrimento };
      if (kind === 'terminale') cold.push(r);
      else if (kind === 'accumulo') coldStore.push(r);
    }
  }
  if (!d.altreMisureNonPresente) {
    for (const row of d.altreMisureRows || []) {
      const value = parse(row.valoreRilevato);
      if (value === null) continue;
      const g = (row.grandezza || '').toLowerCase();
      const name = (row.puntoNote || '').trim() || 'Accumulo';
      if (g.includes('stoccaggio') && g.includes('afs')) coldStore.push({ name, value });
      else if (g.includes('fondo dell') && g.includes('accumulo')) hotStore.push({ name, value, fondo: true });
    }
  }

  const noFlow = (list: Reading[]) => list.filter((r) => !filled(r.scorrimento));
  const flowMissing = (list: Reading[]) => `Annota il tempo di scorrimento: senza, la misura non prova la temperatura a regime (${names(noFlow(list))}).`;
  const measured = (list: Reading[], which: 'min' | 'max') =>
    `${count(list.length, 'punto misurato', 'punti misurati')} a regime (${which === 'min' ? 'minima' : 'massima'} ${fmt(Math[which](...list.map((r) => r.value)))} °C)`;

  // B6 «pari o superiore a 50 °C a tutti i terminali provati» · FR.AC.6 «tutte … superiori ai 50 °C»
  if (hot.length) {
    const low = hot.filter((r) => r.value < T_EROGAZIONE);
    if (low.length) {
      const note = terminalNote(`< ${T_EROGAZIONE}`, low);
      add('sez7', 'B6', 'NO', note);
      add('fr', 'FR.AC.6', 'NO', note);
    } else if (noFlow(hot).length) {
      add('sez7', 'B6', 'SOSPESO', flowMissing(hot));
      add('fr', 'FR.AC.6', 'SOSPESO', flowMissing(hot));
    } else {
      add('sez7', 'B6', 'SI', `ACS ≥ ${T_EROGAZIONE} °C in ${measured(hot, 'min')}`);
      const edge = hot.filter((r) => r.value === T_EROGAZIONE);
      if (edge.length) add('fr', 'FR.AC.6', 'SOSPESO', `La domanda chiede più di ${T_EROGAZIONE} °C e la Sez. 4 accetta ${T_EROGAZIONE} °C esatti: decidi tu (${names(edge)}).`);
      else add('fr', 'FR.AC.6', 'SI', `ACS > ${T_EROGAZIONE} °C in ${measured(hot, 'min')}`);
    }
  }

  // FR.AF.5 «tutte le temperature d'erogazione … inferiori ai 20 °C»; Sez. 4: da verificare nella stagione calda
  if (cold.length) {
    const high = cold.filter((r) => r.value > T_FREDDA);
    const edge = cold.filter((r) => r.value === T_FREDDA);
    const month = Number(/^\d{4}-(\d{2})/.exec(d.general?.dataSopralluogo || '')?.[1] || 0);
    if (high.length) add('fr', 'FR.AF.5', 'NO', terminalNote(`> ${T_FREDDA}`, high));
    else if (noFlow(cold).length) add('fr', 'FR.AF.5', 'SOSPESO', flowMissing(cold));
    else if (edge.length) add('fr', 'FR.AF.5', 'SOSPESO', `La domanda chiede meno di ${T_FREDDA} °C e la Sez. 4 accetta ${T_FREDDA} °C esatti: decidi tu (${names(edge)}).`);
    else if (!month) add('fr', 'FR.AF.5', 'SOSPESO', 'Indica la data del sopralluogo: l’acqua fredda va verificata nella stagione calda (Sez. 4).');
    else if (month < 6 || month > 9) add('fr', 'FR.AF.5', 'SOSPESO', 'Misure a norma, ma fuori dalla stagione calda (giugno-settembre): non provano la conformità estiva (Sez. 4).');
    else add('fr', 'FR.AF.5', 'SI', `AFS < ${T_FREDDA} °C in ${measured(cold, 'max')}, nella stagione calda`);
  }

  // B4 «è possibile misurare sul fondo» · B5 «punto più freddo ≥ 60 °C» · FR.AC.7 «stoccaggio superiore ai 60 °C»
  if (hotStore.length) {
    const bottom = hotStore.filter((r) => r.fondo);
    const low = hotStore.filter((r) => r.value < T_ACCUMULO);
    const declared = parse(d.hotWater?.numeroBollitori) ?? 0;
    const suspend = (why: string) => { add('sez7', 'B5', 'SOSPESO', why); add('fr', 'FR.AC.7', 'SOSPESO', why); };
    if (bottom.length) add('sez7', 'B4', 'SI', `Temperatura misurata al fondo: ${names(bottom)}`);
    if (low.length) {
      const note = `Temperatura di stoccaggio ACS < ${T_ACCUMULO} °C: ${low.map((r) => `${r.name}: ${fmt(r.value)} °C`).join('; ')}`;
      add('sez7', 'B5', 'NO', note);
      add('fr', 'FR.AC.7', 'NO', note);
    } else if (d.sez7Answers['B4']?.risposta === 'NO') suspend('B4 = NO: senza misura al fondo la voce resta «non verificata» (note di Sez. 7).');
    else if (bottom.length < hotStore.length) suspend(`Misura non riferita al fondo, il punto più freddo (${names(hotStore.filter((r) => !r.fondo))}).`);
    else if (new Set(bottom.map((r) => r.name)).size < declared) suspend(`Misurati ${new Set(bottom.map((r) => r.name)).size} accumuli su ${declared} dichiarati in Sez. 3.2.`);
    else {
      const min = Math.min(...bottom.map((r) => r.value));
      const where = `al fondo di ${count(bottom.length, 'accumulo', 'accumuli')} (minima ${fmt(min)} °C)`;
      add('sez7', 'B5', 'SI', `T ≥ ${T_ACCUMULO} °C ${where}`);
      if (min > T_ACCUMULO) add('fr', 'FR.AC.7', 'SI', `T > ${T_ACCUMULO} °C ${where}`);
      else add('fr', 'FR.AC.7', 'SOSPESO', `La domanda chiede più di ${T_ACCUMULO} °C e la Sez. 4 accetta ${T_ACCUMULO} °C esatti: decidi tu.`);
    }
  }

  // FR.AF.6 «temperatura di stoccaggio dell'acqua fredda inferiore ai 20 °C»
  if (coldStore.length) {
    const high = coldStore.filter((r) => r.value > T_FREDDA);
    const declared = parse(d.coldWater?.numeroSerbatoi) ?? 0;
    const max = Math.max(...coldStore.map((r) => r.value));
    const seen = new Set(coldStore.map((r) => r.name)).size;
    if (high.length) add('fr', 'FR.AF.6', 'NO', `Temperatura di stoccaggio AFS > ${T_FREDDA} °C: ${high.map((r) => `${r.name}: ${fmt(r.value)} °C`).join('; ')}`);
    else if (max === T_FREDDA) add('fr', 'FR.AF.6', 'SOSPESO', `La domanda chiede meno di ${T_FREDDA} °C e la Sez. 4 accetta ${T_FREDDA} °C esatti: decidi tu.`);
    else if (seen < declared) add('fr', 'FR.AF.6', 'SOSPESO', `Misurati ${seen} serbatoi su ${declared} dichiarati in Sez. 3.1.`);
    else add('fr', 'FR.AF.6', 'SI', `Stoccaggio AFS < ${T_FREDDA} °C in ${count(seen, 'serbatoio misurato', 'serbatoi misurati')} (massima ${fmt(max)} °C)`);
  }

  // B7 «ricircolo … con pompe in funzione al momento del sopralluogo» · B8 «base di ogni colonna ≥ 50 °C», a pompa in funzione
  if (!d.ricircoloNonPresente) {
    const pump = d.ricircoloFooter?.pompaRicircolo;
    if (pump === 'ferma') add('sez7', 'B7', 'NO', 'Pompa di ricircolo ferma al momento del sopralluogo (Sez. 8.6)');
    const missing: string[] = [];
    for (const row of d.ricircoloRows || []) {
      const value = parse(row.tempRitorno);
      const name = (row.colonnaMontante || '').trim();
      if (value !== null) returns.push({ name: name || 'Colonna ricircolo', value });
      else if (name || filled(row.tempMandata) || row.esito) missing.push(name || 'colonna senza nome');
    }
    const measuredRows = new Set((d.ricircoloRows || []).filter((r) => parse(r.tempRitorno) !== null).map((r) => r.id));
    for (const c of d.rilievoImpianto?.colonne || []) {
      if (c.linea === 'ACS' && c.ricircolata === 'SI' && !measuredRows.has(c.ricircoloRowId)) missing.push(c.codice.trim() || 'colonna senza codice');
    }
    if (returns.length) {
      const low = returns.filter((r) => r.value < T_COLONNA);
      if (pump === 'ferma') add('sez7', 'B8', 'SOSPESO', 'Pompa ferma: il ritorno va misurato a pompa in funzione (Sez. 4).');
      else if (low.length) add('sez7', 'B8', 'NO', low.map((r) => `Rilevata T < ${T_COLONNA} °C al punto ${r.name} (ritorno ${fmt(r.value)} °C)`).join('; '));
      else if (missing.length) add('sez7', 'B8', 'SOSPESO', `La domanda riguarda ogni colonna: manca il ritorno di ${[...new Set(missing)].join('; ')}.`);
      else if (!pump) add('sez7', 'B8', 'SOSPESO', 'Indica in Sez. 8.6 se la pompa era in funzione.');
      else add('sez7', 'B8', 'SI', `Ritorno ≥ ${T_COLONNA} °C in ${count(returns.length, 'colonna misurata', 'colonne misurate')}, pompa in funzione (minima ${fmt(Math.min(...returns.map((r) => r.value)))} °C)`);
    }
  }

  // A8 «portata sufficiente (riferimento 5-7 l/min), anche con prelievo contemporaneo su più punti»
  const flows = (d.portataRows || []).map((r) => ({ name: (r.terminale || '').trim() || 'Terminale senza nome', one: parse(r.portataSingola), many: parse(r.portataContemporanea) }))
    .filter((r) => r.one !== null || r.many !== null);
  if (flows.length) {
    const low = flows.filter((r) => (r.one ?? PORTATA_MIN) < PORTATA_MIN || (r.many ?? PORTATA_MIN) < PORTATA_MIN);
    const together = flows.filter((r) => r.many !== null);
    if (low.length) add('sez7', 'A8', 'SOSPESO', `Portata sotto ${PORTATA_MIN} l/min: valuta se è sufficiente per l’uso (${names(low)}).`);
    else if (!together.length) add('sez7', 'A8', 'SOSPESO', 'Manca la portata con prelievo contemporaneo su più punti, chiesta dalla domanda.');
    else add('sez7', 'A8', 'SI', `Portata ≥ ${PORTATA_MIN} l/min in ${count(flows.length, 'terminale provato', 'terminali provati')}, anche con prelievo contemporaneo (${count(together.length, 'prova', 'prove')})`);
  }

  // FR.AF.2/3 e FR.AC.3/4 «ASSENZA di …»: un tratto censito in 8.5 smentisce l'assenza
  const legs = deadLegNotes(d);
  for (const [code, notes] of [['FR.AC.3', legs.acsDead], ['FR.AF.2', legs.afsDead], ['FR.AC.4', legs.acsLimited], ['FR.AF.3', legs.afsLimited]] as const) {
    if (notes.length) add('fr', code, 'NO', notes.join('; '));
  }
  if (legs.acsDead.length) add('sez7', 'B11', 'SOSPESO', 'C’è un ramo morto ACS: valuta se è un tratto non ricircolato di lunghezza significativa.');

  // D1 «rompigetto» · D2 «soffioni, flessibili e rosette delle docce» · D9 «usura o corrosione» dei terminali
  const terminals = (d.schedaCampo?.punti || []).filter((p) => p.tipo);
  const heads = { D1: 'Rompigetto con incrostazioni o annerimenti', D2: 'Soffioni, flessibili o rosette delle docce incrostati o non puliti' } as const;
  for (const code of ['D1', 'D2'] as const) {
    const all = terminals.filter((p) => terminalCheckCode(p.tipo) === code);
    visual(code, all, (p) => p.statoTerminale === 'incrostato', (p) => p.statoTerminale === 'pulito', heads[code], code === 'D1' ? 'Rompigetto puliti' : 'Docce pulite e non calcificate');
  }
  visual('D9', terminals.filter((p) => p.corrosione), (p) => p.corrosione === 'SI', (p) => p.corrosione === 'NO', 'Segni di usura o corrosione ai terminali', 'Nessun segno di usura o corrosione');

  function visual(code: string, all: FieldPoint[], bad: (p: FieldPoint) => boolean, good: (p: FieldPoint) => boolean, no: string, yes: string): void {
    const wrong = all.filter(bad);
    const seen = all.filter((p) => bad(p) || good(p)).length;
    if (wrong.length) add('sez7', code, 'NO', `${no}: ${wrong.map(fieldPointLabel).join('; ')}`);
    else if (seen) add('sez7', code, 'SI', `${yes} in ${count(seen, 'terminale esaminato', 'terminali esaminati')}${seen < all.length ? ` su ${all.length} della scheda` : ''}`);
  }
  return out;
}

/** Tratti di Sez. 8.5 descritti per linea e condizione. */
export function deadLegNotes(d: VracuChecklistData): { acsDead: string[]; afsDead: string[]; acsLimited: string[]; afsLimited: string[] } {
  const out = { acsDead: [] as string[], afsDead: [] as string[], acsLimited: [] as string[], afsLimited: [] as string[] };
  for (const row of d.ramiMortiRows || []) {
    if (!row.condizione || !row.linea) continue;
    const where = (row.ubicazione || '').trim() || 'Tratto non specificato';
    const valve = row.intercettabileMonte === 'SI' ? 'intercettabile a monte: SI'
      : row.intercettabileMonte === 'NO' ? 'intercettabile a monte: NO'
      : row.intercettabileMonte === 'DA_VERIFICARE' ? 'intercettabile a monte: da verificare'
      : 'intercettabilità a monte non specificata';
    const acs = row.linea === 'ACS';
    if (row.condizione === 'ramo_morto') (acs ? out.acsDead : out.afsDead).push(`Ramo morto rilevato su linea ${row.linea} presso: ${where} (${valve})`);
    else (acs ? out.acsLimited : out.afsLimited).push(`Tratto a ${row.condizione === 'limitato_utilizzo' ? 'limitato utilizzo' : 'linea stagionale'} su linea ${row.linea} presso: ${where} (${valve})`);
  }
  return out;
}

/**
 * L'Allegato 12 ammette «Non applicabile» per questi fattori quando sono già in atto adeguate misure di compenso,
 * da descrivere: la scelta motivata del tecnico non viene riportata a «NO».
 */
export const COMPENSABLE_FR: ReadonlySet<string> = new Set([
  'FR.AF.2', 'FR.AF.3', 'FR.AF.4', 'FR.AF.5', 'FR.AF.6', 'FR.AC.3', 'FR.AC.4', 'FR.AC.5', 'FR.AC.6', 'FR.AC.7'
]);

import { question } from './vracu.actions';
import { mergeable, type FindingCoverage } from './vracu.findings';
import { SEVERITY_CRITERIA } from './vracu.severity';
import type { CriticalityGroup, FindingSeverity, SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

/**
 * Scheda unica per criticità: i rilievi con la stessa causa, la gravità, l'azione correttiva e le misure mitiganti.
 * App, relazione (§ 8.4) e registro dell'attuazione leggono queste schede; nessuno tiene un elenco proprio.
 *
 * L'app propone le unioni, il tecnico le conferma. Un superamento accertato e un impianto dichiarato assente restano
 * sempre in una scheda propria; un punto misurato entra in una proposta solo se è l'unico a cui può riferirsi la risposta.
 */
export interface CriticalityCard {
  /** C1, C2… nell'ordine di gravità. */
  id: string;
  /** Rilievo principale: identifica la scheda anche quando cambia la numerazione. */
  key: string;
  titolo: string;
  impianto: string;
  gravita: FindingSeverity;
  criterio: string;
  rilievi: FindingCoverage[];
  azioni: SelectedCorrectiveAction[];
  mitigate: SelectedCorrectiveAction[];
  proposte: string[];
  mitiganti: string[];
  bastano: string[];
  gestita: boolean;
}

export interface MergeSuggestion {
  id: string;
  titolo: string;
  schede: CriticalityCard[];
  rilievi: string[];
  /** Che cosa controllare prima di unire. */
  avviso?: string;
}

const ORDER = Object.keys(SEVERITY_CRITERIA) as FindingSeverity[];
const unique = <T>(items: T[]) => [...new Set(items)];
const byId = (actions: SelectedCorrectiveAction[]) => actions.filter((a, i) => actions.findIndex((x) => x.id === a.id) === i);

/** Codice della domanda da cui nasce il rilievo. Vuoto per misure, censimenti e dichiarazioni. */
export const findingCode = (f: Pick<FindingCoverage, 'label'>) => f.label.match(/^(\S+) = No(?: · |, )/)?.[1] ?? '';

/**
 * Testo del rilievo senza codice e sezione, che nella scheda hanno un posto proprio. Senza una nota del tecnico il testo
 * è la domanda: da sola direbbe il contrario di ciò che è stato rilevato.
 */
export function findingText(f: Pick<FindingCoverage, 'label'>): string {
  const code = findingCode(f), text = f.label.replace(/^\S+ = No(?: · |, )/, '').replace(/ \(Sez\. [^)]*\)$/, '');
  const asked = code && question(code);
  const bare = !!asked && (text === asked || (text.endsWith('…') && asked.startsWith(text.slice(0, -1))));
  return bare ? `Esito negativo della verifica «${text}»` : text;
}

export const findingTitle = (f: Pick<FindingCoverage, 'label'>) => findingText(f).replace(/^./, (c) => c.toUpperCase());

export function criticalityCards(data: VracuChecklistData, findings: readonly FindingCoverage[]): CriticalityCard[] {
  const groups: FindingCoverage[][] = [];
  const open = new Map<number, FindingCoverage[]>();
  for (const f of findings) {
    const mates = f.gruppo === undefined ? undefined : open.get(f.gruppo);
    if (mates) { mates.push(f); continue; }
    const card = [f];
    groups.push(card);
    if (f.gruppo !== undefined) open.set(f.gruppo, card);
  }
  return groups.map((rilievi) => {
    const saved = data.schedeCriticita?.find((g, i) => (rilievi[0].gruppo === undefined ? g.rilievi.length === 1 && g.rilievi[0] === rilievi[0].key : i === rilievi[0].gruppo));
    const order = saved?.rilievi ?? [];
    // Il rilievo principale è il primo scelto dal tecnico, finché esiste.
    rilievi.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    const main = rilievi[0], gravita = main.gravita;
    return {
      id: '', key: main.key,
      titolo: saved?.titolo?.trim() && saved.base === main.label ? saved.titolo.trim() : findingTitle(main),
      impianto: unique(rilievi.map((f) => f.impianto).filter(Boolean)).join(', '),
      gravita, criterio: rilievi.find((f) => f.gravitaPropria === gravita)!.criterio, rilievi,
      azioni: byId(rilievi.flatMap((f) => f.azioni)), mitigate: byId(rilievi.flatMap((f) => f.mitigate)),
      proposte: unique(rilievi.flatMap((f) => f.proposte)),
      mitiganti: unique(rilievi.flatMap((f) => f.mitiganti)),
      bastano: unique(rilievi.flatMap((f) => f.bastano)),
      gestita: rilievi.every((f) => f.gestita)
    };
  }).sort((a, b) => ORDER.indexOf(a.gravita) - ORDER.indexOf(b.gravita)).map((c, i) => ({ ...c, id: `C${i + 1}` }));
}

interface Cause {
  titolo: string;
  /** Risposte che descrivono la stessa causa. */
  risposte: string[];
  /** Punti misurati o censiti che la risposta può descrivere: si propongono solo se ce n'è uno solo. */
  punti?: RegExp;
  impianto?: string;
  avviso?: string;
}

const COLD = 'Acqua fredda sanitaria', HOT = 'Acqua calda sanitaria';
const CAUSES: Cause[] = [
  { titolo: 'Pulizia e disinfezione dei serbatoi AFS', risposte: ['fr:FR.AF.1', 's7:A10', 's7:A9'] },
  { titolo: 'Ramo morto AFS', risposte: ['fr:FR.AF.2'], punti: /^8\.5:/, impianto: COLD },
  { titolo: 'Ramo morto ACS', risposte: ['fr:FR.AC.3'], punti: /^8\.5:/, impianto: HOT },
  {
    titolo: 'Ramo morto ACS', risposte: ['fr:FR.AC.3', 's7:B11'], punti: /^8\.5:/, impianto: HOT,
    avviso: 'B11 può riguardare anche un tratto lungo ancora in uso ma non raggiunto dal ricircolo. Unisci solo se è lo stesso tratto.'
  },
  { titolo: 'Linee AFS poco utilizzate', risposte: ['fr:FR.AF.3'], punti: /^8\.5u:/, impianto: COLD },
  { titolo: 'Linee ACS poco utilizzate', risposte: ['fr:FR.AC.4'], punti: /^8\.5u:/, impianto: HOT },
  { titolo: 'Isolamento delle linee AFS', risposte: ['fr:FR.AF.4', 's7:A4', 's7:A5'] },
  { titolo: 'Isolamento di linee e accumuli ACS', risposte: ['fr:FR.AC.5', 's7:B3'] },
  { titolo: 'Temperatura AFS ai terminali', risposte: ['fr:FR.AF.5'], punti: /^8\.1:.*:AFS$/ },
  { titolo: 'Temperatura di stoccaggio AFS', risposte: ['fr:FR.AF.6'], punti: /^8\.7:.*:AFS$/ },
  { titolo: 'Temperatura ACS ai terminali', risposte: ['fr:FR.AC.6', 's7:B6'], punti: /^8\.1:.*:ACS$/ },
  { titolo: 'Temperatura di stoccaggio ACS', risposte: ['fr:FR.AC.7', 's7:B5'], punti: /^8\.7:.*:ACS$/ },
  { titolo: 'Ricircolo ACS', risposte: ['s7:B7', 's7:B8', '3.2:ricircolo'], punti: /^8\.6:/ },
  { titolo: 'Spurgo e disinfezione degli accumuli ACS', risposte: ['fr:FR.AC.1', 'fr:FR.AC.2', 's7:B12'] },
  { titolo: 'Piano di gestione', risposte: ['2:piano', 's7:F1'] },
  { titolo: 'Registro degli interventi', risposte: ['2:registro', 's7:F2'] },
  { titolo: 'Conformità dei materiali', risposte: ['2:materiali', 's7:A3'] },
  { titolo: 'Campionamento', risposte: ['2:campionamenti', 's7:F3'] },
  { titolo: 'Impianto di irrigazione', risposte: ['fr:FR.IR', 's7:E10'] },
  { titolo: 'Acqua di umidificazione degli impianti aeraulici', risposte: ['fr:FR.IA.1', 's7:E1'] },
  { titolo: 'Ispezione e sanificazione degli impianti aeraulici', risposte: ['fr:FR.IA.2', 's7:E6'] },
  { titolo: 'Trattamento delle torri evaporative', risposte: ['fr:FR.TC.1', 'fr:FR.TC.2', 's7:E8'] },
  { titolo: 'Pulizia delle torri evaporative', risposte: ['fr:FR.TC.3', 's7:E7'] },
  { titolo: 'Manutenzione dei filtri', risposte: ['s7:C1', 's7:C2', 's7:C3'], punti: /^8\.3:/ },
  { titolo: 'Dosaggio del disinfettante', risposte: ['s7:C7', '8-bis:cinetica'], punti: /^8\.3:/ },
  { titolo: 'Manutenzione dei miscelatori', risposte: ['s7:B10'], punti: /^tmv:/ },
  { titolo: 'Pulizia e usura dei terminali', risposte: ['s7:D1', 's7:D2', 's7:D3'] }
];

/** Rilievi del componente valutato da un evento proposto dall'app (vracu.istisan-auto.ts). Se ricadono in più schede non si propone nulla. */
const EVENTS: Record<string, RegExp> = {
  'auto-accumuli-acs': /^(fr:FR\.AC\.[127]|s7:B([2-5]|1[234])|8\.7:.*:ACS)$/,
  'auto-distribuzione-acs': /^(fr:FR\.AC\.6|s7:B[678]|3\.2:ricircolo|8\.6:.*|8\.1:.*:ACS)$/,
  'auto-afs-riscaldamento': /^(fr:FR\.AF\.[456]|s7:A[45]|8\.[17]:.*:AFS)$/,
  'auto-ristagno': /^(fr:FR\.AF\.[23]|fr:FR\.AC\.[34]|8\.5u?:.*|s7:(A6|B11|D[56]))$/,
  'auto-terminali': /^(s7:(B10|D\d)|tmv:.*)$/,
  'auto-filtri-addolcitori': /^(s7:C\d+|8\.3:.*)$/,
  'auto-uta': /^(fr:FR\.IA\.\d|s7:E[1-6])$/,
  'auto-torri': /^(fr:FR\.TC\.\d|s7:E[78])$/,
  'auto-cessione': /^(2:materiali|s7:(A3|D9))$/,
  'auto-gestione': /^(2:(piano|registro)|s7:F\d+)$/
};

/** Unioni da proporre: mai applicate senza la conferma del tecnico. */
export function mergeSuggestions(data: VracuChecklistData, cards: readonly CriticalityCard[]): MergeSuggestion[] {
  const all = cards.flatMap((c) => c.rilievi).filter(mergeable);
  const cardOf = (f: FindingCoverage) => cards.find((c) => c.rilievi.includes(f))!;
  const out: MergeSuggestion[] = [];
  const taken = new Set<string>();
  const propose = (titolo: string, members: FindingCoverage[], avviso?: string) => {
    const schede = unique(members.map(cardOf));
    // Una scheda compare in una sola proposta alla volta: dopo la prima unione si ricalcola.
    if (schede.length < 2 || schede.some((c) => taken.has(c.key))) return;
    const rilievi = unique(schede.flatMap((c) => c.rilievi.map((f) => f.key)));
    const id = [titolo, ...[...rilievi].sort()].join('|');
    if (data.unioniRespinte?.includes(id)) return;
    schede.forEach((c) => taken.add(c.key));
    out.push({ id, titolo, schede, rilievi, ...(avviso && { avviso }) });
  };
  for (const cause of CAUSES) {
    const answers = all.filter((f) => cause.risposte.includes(f.key));
    if (!answers.length) continue;
    const resolving = new Set(answers.flatMap((f) => f.proposte));
    const points = cause.punti ? all.filter((f) => cause.punti!.test(f.key) && (!cause.impianto || f.impianto === cause.impianto) && f.proposte.some((id) => resolving.has(id))) : [];
    propose(cause.titolo, points.length === 1 ? [...points, ...answers] : answers, answers.some((f) => f.key === 's7:B11') ? cause.avviso : undefined);
  }
  const automatic = new Map((data.threeStageRiskNodes || []).map((n) => ['6:' + n.nodoId, n.sorgenteAutomatica]));
  for (const event of all.filter((f) => f.key.startsWith('6:'))) {
    const component = EVENTS[automatic.get(event.key) ?? ''];
    if (!component || cardOf(event).rilievi.length > 1) continue;
    const related = unique(all.filter((f) => component.test(f.key)).map(cardOf));
    if (related.length === 1) propose(related[0].titolo, [...related[0].rilievi, event], 'L’evento della matrice valuta tutto il componente: unisci se l’intervento della scheda basta a ridurne il rischio.');
  }
  return out;
}

const without = (groups: readonly CriticalityGroup[], keys: readonly string[]) =>
  groups.map((g) => ({ ...g, rilievi: g.rilievi.filter((k) => !keys.includes(k)) })).filter((g) => g.rilievi.length > 1 || (g.rilievi.length && g.titolo));

/** Riunisce i rilievi in una scheda. Le unioni precedenti che li contengono confluiscono in questa. */
export function mergeCards(data: VracuChecklistData, rilievi: readonly string[], titolo?: string, base?: string): VracuChecklistData {
  const keys = unique([...rilievi]);
  if (keys.length < 2) return data;
  return { ...data, schedeCriticita: [...without(data.schedeCriticita ?? [], keys), { rilievi: keys, ...(titolo && base ? { titolo, base } : {}) }] };
}

/** Riporta il rilievo in una scheda propria. */
export function splitFinding(data: VracuChecklistData, key: string): VracuChecklistData {
  return { ...data, schedeCriticita: without(data.schedeCriticita ?? [], [key]) };
}

export function renameCard(data: VracuChecklistData, card: CriticalityCard, titolo: string): VracuChecklistData {
  const keys = card.rilievi.map((f) => f.key), text = titolo.trim(), main = card.rilievi[0];
  const rest = without(data.schedeCriticita ?? [], keys);
  const custom = text && text !== findingTitle(main);
  if (!custom && keys.length < 2) return { ...data, schedeCriticita: rest };
  return { ...data, schedeCriticita: [...rest, { rilievi: keys, ...(custom ? { titolo: text, base: main.label } : {}) }] };
}

/** Più interventi diversi sulla stessa causa: chi esegue non saprebbe quale fare. */
export const competing = (card: CriticalityCard) => card.rilievi.length > 1 && card.azioni.filter((a) => !a.isCustom).length > 1;

import { actionProposals, isActionCovered, plantOf } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import { calculateIstisanRisk } from './vracu.logic';
import { pdfPlants } from './vracu.pdf-intro';
import { prescribedActions } from './vracu.prescriptions';
import type { AlertThresholdsPreferences, HazardPoint, SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

/**
 * Criticità della pratica e azioni che le gestiscono. Una sola regola per relazione, bozza e verifica finale:
 * ogni criticità deve avere almeno un'azione correttiva nel piano, altrimenti la relazione resta in bozza.
 *
 * Sono criticità i rilievi che generano una proposta, ogni risposta «No» delle Sez. 5 e 7 e le segnalazioni del § 8.2.
 * Un'azione le gestisce se è quella proposta dal catalogo, se conferma la stessa voce nel registro delle non conformità
 * o se il tecnico l'ha collegata (`gestisce`): così vale anche un'azione personalizzata.
 */
export interface Finding {
  key: string;
  impianto: string;
  label: string;
  sectionId: string;
  targetId?: string;
  /** Azioni del catalogo che la gestirebbero, nell'ordine del catalogo. */
  proposte: string[];
}

export interface FindingCoverage extends Finding {
  azioni: SelectedCorrectiveAction[];
}

/**
 * Superamenti misurati: campionare di nuovo li controlla, i filtri ai terminali proteggono le persone, ma nessuno dei due corregge
 * l'impianto. Da soli non bastano, salvo che il tecnico li colleghi di proposito.
 */
const EXCEEDANCE = /^(8\.8|2:superamento)/;
const NOT_CORRECTIVE = ['AC-GEST-03', 'AC-TERM-03'];

/** Risposte «No» che non generano una proposta ma sono comprese nel testo di un'azione del catalogo. */
const INCLUDED_IN: Record<string, string> = {
  A4: 'AC-AFS-03', A5: 'AC-AFS-03', B10: 'AC-TERM-TMV-02', C3: 'AC-DIS-01', C5: 'AC-DIS-01', C6: 'AC-DIS-01',
  E1: 'AC-SPEC-05', E2: 'AC-SPEC-05', E3: 'AC-SPEC-05', E4: 'AC-SPEC-05', E5: 'AC-SPEC-05', E6: 'AC-SPEC-05', F3: 'AC-GEST-03'
};

const SECTION: [RegExp, string][] = [
  [/^fr:/, 'sec-5'], [/^s7:/, 'sec-7'], [/^tmv:/, 'sec-tmv'], [/^1:/, 'sec-1'], [/^2:/, 'sec-2'], [/^3\./, 'sec-3'], [/^8/, 'sec-8']
];

const catalog = (id: string) => CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === id);

function place(key: string): Pick<Finding, 'sectionId' | 'targetId'> {
  const sectionId = SECTION.find(([r]) => r.test(key))?.[1] ?? 'sec-azioni';
  if (key === '2:superamento-referti') return { sectionId, targetId: 'field-structure-superamenti' };
  const [table, id, circuit] = key.split(':');
  const row = { '8.1': `cross-temp-${circuit?.toLowerCase()}-${id}`, '8.6': `cross-ritorno-${id}`, '8.7': `cross-accumulo-${id}`, '8.8': `cross-punto-${id}` }[table];
  if (row) return { sectionId, targetId: row };
  if (key.startsWith('fr:')) return { sectionId, targetId: 'fr-' + key.slice(3) };
  if (key.startsWith('s7:')) return { sectionId, targetId: 'sez7-' + key.slice(3) };
  return { sectionId };
}

const matches = (point: HazardPoint, key: string) => (point.keys || []).some((k) => (k.endsWith(':') ? key.startsWith(k) : key === k));

export interface FindingsReview {
  findings: FindingCoverage[];
  /** Criticità senza alcuna azione nel piano: tengono la relazione in bozza. */
  uncovered: FindingCoverage[];
  /** Criticità rappresentate da una segnalazione del § 8.2. */
  ofPoint(point: HazardPoint): FindingCoverage[];
}

export function reviewFindings(data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): FindingsReview {
  const all = new Map<string, Finding>();
  const add = (key: string, impianto: string, label: string, proposta?: string) => {
    const found = all.get(key) ?? { key, impianto, label, ...place(key), proposte: [] };
    if (proposta && !found.proposte.includes(proposta) && !(EXCEEDANCE.test(key) && NOT_CORRECTIVE.includes(proposta))) found.proposte.push(proposta);
    all.set(key, found);
  };
  for (const [id, origins] of actionProposals(data, thresholds)) for (const o of origins) add(o.key, o.impianto, o.label, id);

  for (const { plant, risk } of pdfPlants(data)) {
    if (risk.level === 'NON_PRESENTE') continue;
    for (const f of plant.factors) {
      const answer = data.frAnswers?.[f.code];
      if (answer?.risposta === 'NO' && !all.has('fr:' + f.code)) add('fr:' + f.code, plant.shortTitle, `${f.code} = No · ${answer.note?.trim() || f.label}`);
    }
  }
  for (const item of VRACU_SCHEMA.section7) {
    const answer = data.sez7Answers?.[item.cod];
    if (answer?.risposta === 'NO' && !all.has('s7:' + item.cod)) {
      add('s7:' + item.cod, plantOf(item.cod), `${item.cod} = No · ${answer.rilievoStatoDiFatto?.trim() || item.domanda}`, INCLUDED_IN[item.cod]);
    }
  }
  for (const r of data.ramiMortiRows || []) {
    if (r.condizione === 'ramo_morto' && r.ubicazione?.trim() && !r.linea) add('8.5:' + r.id, 'Rete idrica', `Ramo morto, linea non indicata: ${r.ubicazione.trim()} (Sez. 8.5)`);
  }

  // Una segnalazione senza rilievi propri (es. piombo non escluso) è essa stessa una criticità.
  const points = new Map<string, string[]>();
  for (const hazard of calculateIstisanRisk(data, thresholds).pericoli) {
    for (const p of hazard.points) {
      let keys = [...all.values()].filter((f) => matches(p, f.key)).map((f) => f.key);
      if (!keys.length) {
        const key = 'seg:' + p.text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60);
        add(key, hazard.title.replace(/ \(.*$/, ''), p.text);
        all.get(key)!.sectionId = hazard.id === 'chimico' ? 'sec-3' : 'sec-8';
        keys = [key];
      }
      for (const key of keys) if (!all.get(key)!.proposte.length) for (const id of p.actions) add(key, '', '', id);
      points.set(p.text, keys);
    }
  }

  const plan = prescribedActions(data);
  const findings = [...all.values()].map((f): FindingCoverage => ({ ...f, azioni: plan.filter((a) => handles(a, f)) }));
  const byKey = new Map(findings.map((f) => [f.key, f]));
  return {
    findings,
    uncovered: findings.filter((f) => !f.azioni.length),
    ofPoint: (p) => (points.get(p.text) ?? []).map((k) => byKey.get(k)!)
  };
}

function handles(action: SelectedCorrectiveAction, finding: Finding): boolean {
  if (action.gestisce?.includes(finding.key)) return true;
  if (finding.proposte.some((id) => { const item = catalog(id); return !!item && isActionCovered([action], item); })) return true;
  // Prescrizione confermata nel registro delle non conformità sulla stessa domanda.
  return (action.findingRefs || []).some((ref) => {
    const key = registerKey(ref.code);
    return finding.key === key || finding.key.startsWith(key + ':');
  });
}

const REGISTER_CODES: Record<string, string> = {
  'REC-POMPA-FERMA': '3.2:ricircolo', 'DISINF-CT': '8-bis:cinetica', 'DOC-PIANO-GESTIONE': '2:piano', 'DOC-REGISTRO-IGIENE': '2:registro',
  'REMAF-DM174': '2:materiali', 'REMAF-ARCHIVIO-5ANNI': '2:archivio'
};
const REGISTER_PREFIXES: [string, string][] = [
  ['SEZ7-', 's7:'], ['TEMP-', '8.1:'], ['REC-', '8.6:'], ['DEAD-', '8.5:'], ['TMV-CHK-', 'tmv:'], ['TMV-', 'tmv:'], ['LEG-', '8.8:'], ['PB-', '8.8pb:']
];

/** Chiave della criticità a cui si riferisce una voce del registro delle non conformità. */
function registerKey(code: string): string {
  if (REGISTER_CODES[code]) return REGISTER_CODES[code];
  if (code.startsWith('FR.')) return 'fr:' + code;
  const prefix = REGISTER_PREFIXES.find(([p]) => code.startsWith(p));
  return prefix ? prefix[1] + code.slice(prefix[0].length) : code;
}

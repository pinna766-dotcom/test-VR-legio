import { actionProposals, isActionCovered, plantDeclaredAbsent, plantOf } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import { calculateIstisanRisk } from './vracu.logic';
import { pdfPlants } from './vracu.pdf-intro';
import { prescribedActions } from './vracu.prescriptions';
import { mitigationsFor } from './vracu.remedies';
import { hasContamination, severityOf, type SeverityResult } from './vracu.severity';
import type { AlertThresholdsPreferences, CorrectiveActionCatalogItem, HazardPoint, SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

/**
 * Criticità della pratica e azioni che le gestiscono. Una sola regola per relazione, bozza e verifica finale:
 * ogni criticità deve essere gestita da almeno un'azione del piano, altrimenti la relazione resta in bozza.
 * La gravità (vracu.severity.ts) decide che cosa serve: l'azione risolutiva o, se è bassa, una misura mitigante che basta da sola.
 *
 * Sono criticità i rilievi che generano una proposta, ogni risposta «No» delle Sez. 5 e 7 e le segnalazioni del § 8.2.
 * Un'azione le gestisce se è quella proposta dal catalogo, se conferma la stessa voce nel registro delle non conformità
 * o se il tecnico l'ha collegata (`gestisce`): così vale anche un'azione personalizzata.
 * Una misura che per quella criticità è mitigante (vracu.remedies.ts) non diventa risolutiva collegandola.
 */
export interface Finding {
  key: string;
  impianto: string;
  label: string;
  sectionId: string;
  targetId?: string;
  /** Azioni risolutive del catalogo. */
  proposte: string[];
  /** Il «No» riguarda un impianto dichiarato assente: va corretta la risposta o la dichiarazione. */
  contrasto?: boolean;
}

export interface FindingCoverage extends Finding, SeverityResult {
  /** Gestita: ha un'azione risolutiva oppure, se la gravità è bassa, una misura mitigante che basta. */
  gestita: boolean;
  /** Azioni risolutive nel piano. */
  azioni: SelectedCorrectiveAction[];
  /** Misure mitiganti proponibili, dal catalogo. */
  mitiganti: string[];
  /** Misure mitiganti approvate dal tecnico per questa criticità. */
  mitigate: SelectedCorrectiveAction[];
}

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
  /** Criticità non gestite: tengono la relazione in bozza. */
  uncovered: FindingCoverage[];
  /** Criticità rappresentate da una segnalazione del § 8.2. */
  ofPoint(point: HazardPoint): FindingCoverage[];
}

export function reviewFindings(data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): FindingsReview {
  const all = new Map<string, Finding>();
  const add = (key: string, impianto: string, label: string, proposta?: string) => {
    const found = all.get(key) ?? { key, impianto, label, ...place(key), proposte: [] };
    if (proposta && !found.proposte.includes(proposta)) found.proposte.push(proposta);
    all.set(key, found);
  };
  for (const [id, origins] of actionProposals(data, thresholds)) for (const o of origins) add(o.key, o.impianto, o.label, id);

  for (const { plant, risk } of pdfPlants(data)) {
    if (risk.level === 'NON_PRESENTE') continue;
    for (const f of plant.factors) {
      const answer = data.frAnswers?.[f.code];
      if (answer?.risposta === 'NO' && !all.has('fr:' + f.code)) {
        add('fr:' + f.code, plant.shortTitle, `${f.code} = No · ${answer.note?.trim() || f.label}`);
        if (plantDeclaredAbsent(data, f.code)) all.get('fr:' + f.code)!.contrasto = true;
      }
    }
  }
  for (const item of VRACU_SCHEMA.section7) {
    const answer = data.sez7Answers?.[item.cod];
    if (answer?.risposta === 'NO' && !all.has('s7:' + item.cod)) {
      add('s7:' + item.cod, plantOf(item.cod), `${item.cod} = No · ${answer.rilievoStatoDiFatto?.trim() || item.domanda}`);
      if (plantDeclaredAbsent(data, item.cod)) all.get('s7:' + item.cod)!.contrasto = true;
    }
  }
  for (const r of data.ramiMortiRows || []) {
    if (r.condizione !== 'ramo_morto' || !r.ubicazione?.trim() || r.linea) continue;
    // La linea la sa il tecnico: sceglie lui tra le due azioni, quindi non sono proposte automatiche.
    for (const id of ['AC-AFS-02', 'AC-ACS-02']) add('8.5:' + r.id, 'Rete idrica', `Ramo morto, linea non indicata: ${r.ubicazione.trim()} (Sez. 8.5)`, id);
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
      for (const key of keys) if (!all.get(key)!.proposte.length && !all.get(key)!.contrasto) for (const id of p.actions) add(key, '', '', id);
      points.set(p.text, keys);
    }
  }

  const plan = prescribedActions(data);
  const contaminated = hasContamination(all.keys());
  const findings = [...all.values()].map((f): FindingCoverage => {
    const azioni = plan.filter((a) => handles(a, f));
    const mitiganti = mitigationsFor(f.proposte);
    const mitigate = plan.filter((a) => a.mitiga?.includes(f.key) || prescribedAsMitigation(a, f));
    const severity = severityOf({ ...f, mitiganti }, data.gravitaCriticita?.[f.key], contaminated, all.has('s7:A9'));
    return { ...f, azioni, mitiganti, mitigate, ...severity, gestita: azioni.length > 0 || mitigate.some((a) => severity.bastano.includes(a.catalogId || a.id)) };
  });
  const byKey = new Map(findings.map((f) => [f.key, f]));
  return {
    findings,
    uncovered: findings.filter((f) => !f.gestita),
    ofPoint: (p) => (points.get(p.text) ?? []).map((k) => byKey.get(k)!)
  };
}

/** Azione prescritta per questo rilievo prima che le misure mitiganti fossero distinte: la scelta del tecnico resta. */
const prescribedAsMitigation = (action: SelectedCorrectiveAction, finding: Finding) =>
  !!action.origini?.some((o) => o.key === finding.key) && mitigationsFor(finding.proposte).includes(action.catalogId || action.id);

function handles(action: SelectedCorrectiveAction, finding: Finding): boolean {
  if (action.gestisce?.includes(finding.key) && !mitigationsFor(finding.proposte).includes(action.catalogId || action.id)) return true;
  if (finding.proposte.some((id) => { const item = catalog(id); return !!item && isActionCovered([action], item); })) return true;
  // Prescrizione confermata nel registro delle non conformità sulla stessa domanda.
  return (action.findingRefs || []).some((ref) => {
    const key = registerKey(ref.code);
    return finding.key === key || finding.key.startsWith(key + ':');
  });
}

/** Misura mitigante proponibile, con le criticità attuali che riduce. */
export interface MitigationProposal {
  item: CorrectiveActionCatalogItem;
  criticita: FindingCoverage[];
  /** Criticità per cui il tecnico non l'ha ancora approvata. */
  daApprovare: string[];
}

/** Proposte raggruppate per misura: il tecnico le approva una per una. Fuori dalla relazione finché non lo fa. */
export function mitigationProposals(findings: readonly FindingCoverage[]): MitigationProposal[] {
  return CORRECTIVE_ACTIONS_CATALOG.flatMap((item) => {
    const criticita = findings.filter((f) => f.mitiganti.includes(item.id));
    const daApprovare = criticita.filter((f) => !f.mitigate.some((a) => (a.catalogId || a.id) === item.id)).map((f) => f.key);
    return criticita.length ? [{ item, criticita, daApprovare }] : [];
  });
}

/**
 * Azione del piano che riduce il rischio senza risolvere alcuna criticità attuale. Vale anche per le azioni prescritte
 * prima che le due nature fossero distinte. Ciò che il catalogo non classifica resta un'azione correttiva.
 */
export function isMitigating(action: SelectedCorrectiveAction, findings: readonly FindingCoverage[]): boolean {
  if (findings.some((f) => f.azioni.some((a) => a.id === action.id))) return false;
  return !!action.mitiga?.length || findings.some((f) => f.mitiganti.includes(action.catalogId || action.id));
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

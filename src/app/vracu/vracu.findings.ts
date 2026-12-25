import { actionProposals, isActionCovered, plantDeclaredAbsent, plantOf } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import { calculateIstisanRisk, formatControlEffectivenessLabel, getIstisanLevelDisplayLabel, recalculateThreeStageNode } from './vracu.logic';
import { pdfPlants } from './vracu.pdf-intro';
import { prescribedActions } from './vracu.prescriptions';
import { mitigationsFor } from './vracu.remedies';
import { hasContamination, severityOf, type SeverityInput, type SeverityResult } from './vracu.severity';
import type { AlertThresholdsPreferences, CorrectiveActionCatalogItem, FindingSeverity, HazardPoint, SelectedCorrectiveAction, ThreeStageRiskNode, VracuChecklistData } from './vracu.types';

/**
 * Criticità della pratica e azioni che le gestiscono. Una sola regola per relazione, bozza e verifica finale:
 * ogni criticità deve essere gestita da almeno un'azione del piano, altrimenti la relazione resta in bozza.
 * La gravità (vracu.severity.ts) decide che cosa serve: l'azione risolutiva o, se è bassa, una misura mitigante che basta da sola.
 *
 * Sono criticità i rilievi che generano una proposta, ogni risposta «No» delle Sez. 5 e 7, le segnalazioni del § 8.2
 * e gli eventi della matrice ISTISAN che la misura esistente non controlla. Il registro non ne contiene di proprie.
 * I rilievi che il tecnico ha unito in una scheda (vracu.cards.ts) hanno la stessa causa: l'azione che ne risolve uno
 * li gestisce tutti e vale la gravità più alta.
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
  base?: SeverityInput['base'];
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
  /** Gravità del solo rilievo. `gravita` è quella della scheda: la più alta tra i rilievi uniti. */
  gravitaPropria: FindingSeverity;
  /** Posizione in `schedeCriticita`, se il rilievo è unito ad altri. */
  gruppo?: number;
}

const SECTION: [RegExp, string][] = [
  [/^fr:/, 'sec-5'], [/^s7:/, 'sec-7'], [/^tmv:/, 'sec-tmv'], [/^1:/, 'sec-1'], [/^2:/, 'sec-2'], [/^3\./, 'sec-3'], [/^6:/, 'sec-6'], [/^8/, 'sec-8']
];

const catalog = (id: string) => CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === id);

function place(key: string): Pick<Finding, 'sectionId' | 'targetId'> {
  const sectionId = SECTION.find(([r]) => r.test(key))?.[1] ?? 'sec-azioni';
  if (key === '2:superamento-referti') return { sectionId, targetId: 'field-structure-superamenti' };
  const [table, id, circuit] = key.split(':');
  const row = { '8.1': `cross-temp-${circuit?.toLowerCase()}-${id}`, '8.6': `cross-ritorno-${id}`, '8.7': `cross-accumulo-${id}`, '8.8': `cross-punto-${id}`,
    '8.5': `cross-ramo-${id}`, '8.5u': `cross-ramo-${id}`, '8.3': `cross-filtro-${id}`, '6': `evento-${id}` }[table];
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

  for (const n of uncontrolledEvents(data)) {
    const rated = !!n.livelloRivalutato && n.livelloRivalutato !== 'INCOMPLETO';
    const level = rated ? getIstisanLevelDisplayLabel(n.livelloRivalutato!).replace(/ \(.\)$/, '') : '', measure = formatControlEffectivenessLabel(n.giudizioEfficaciaMisura).toLowerCase();
    add('6:' + n.nodoId, n.sistemaInteressato?.trim() || 'Matrice ISTISAN', `Evento «${n.nomeNodo}»: ${rated ? `rischio rivalutato ${n.rischioRivalutato}/25 (${level})` : 'rischio non rivalutato'}, misura di controllo ${measure} (Sez. 6)`);
    all.get('6:' + n.nodoId)!.base = {
      gravita: n.livelloRivalutato === 'ELEVATO' ? 'grave' : 'media',
      criterio: n.giudizioEfficaciaMisura === 'EFFICACE' || !rated ? `Nella matrice ISTISAN ${rated ? `il rischio rivalutato è ${level}` : 'la misura esistente è inefficace'}`
        : `Nella matrice ISTISAN il rischio rivalutato è ${level} e la misura esistente non è documentata come efficace`
    };
  }

  const plan = prescribedActions(data);
  const contaminated = hasContamination(all.keys());
  const findings = [...all.values()].map((f): FindingCoverage => {
    const mitiganti = mitigationsFor(f.proposte);
    const severity = severityOf({ ...f, mitiganti }, data.gravitaCriticita?.[f.key], contaminated, all.has('s7:A9'));
    return { ...f, ...severity, gravitaPropria: severity.gravita, mitiganti, gestita: false,
      azioni: plan.filter((a) => handles(a, f)), mitigate: plan.filter((a) => a.mitiga?.includes(f.key) || prescribedAsMitigation(a, f)) };
  });
  applyGroups(data.schedeCriticita, findings, plan);
  for (const f of findings) f.gestita = f.azioni.length > 0 || f.mitigate.some((a) => f.bastano.includes(a.catalogId || a.id));
  const byKey = new Map(findings.map((f) => [f.key, f]));
  return {
    findings,
    uncovered: findings.filter((f) => !f.gestita),
    ofPoint: (p) => (points.get(p.text) ?? []).map((k) => byKey.get(k)!)
  };
}

/** Un superamento accertato e una risposta in contrasto con una dichiarazione restano sempre in una scheda propria. */
export const mergeable = (f: FindingCoverage) => !f.contrasto && f.livelli.length > 1;

const RANK: Record<FindingSeverity, number> = { grave: 2, media: 1, bassa: 0 };

function applyGroups(groups: VracuChecklistData['schedeCriticita'], findings: FindingCoverage[], plan: readonly SelectedCorrectiveAction[]): void {
  (groups ?? []).forEach((group, i) => {
    const members = findings.filter((f) => group.rilievi.includes(f.key) && f.gruppo === undefined && mergeable(f));
    if (members.length < 2) return;
    const gravita = members.map((f) => f.gravita).reduce((a, b) => (RANK[b] > RANK[a] ? b : a));
    const shared = new Set(members.flatMap((f) => f.azioni.map((a) => a.id)));
    for (const f of members) {
      f.gruppo = i;
      f.gravita = gravita;
      if (gravita !== 'bassa') f.bastano = [];
      // Una misura che per questo rilievo è solo mitigante non lo risolve, anche se risolve l'altro.
      f.azioni = plan.filter((a) => f.azioni.includes(a) || (shared.has(a.id) && !f.mitiganti.includes(a.catalogId || a.id)));
    }
  });
}

/**
 * Eventi della matrice da gestire con un'azione: rischio rivalutato Elevato, oppure Alto senza una misura documentata
 * come efficace, oppure misura inefficace. Un evento microbiologico ha gravità 5 e resta Alto anche con la probabilità
 * minima: se la misura è efficace il livello da solo non indica una carenza.
 */
export function uncontrolledEvents(data: VracuChecklistData): ThreeStageRiskNode[] {
  return (data.threeStageRiskNodes || []).filter((n) => !n.isExample).map(recalculateThreeStageNode).filter((n) => {
    const level = n.livelloRivalutato;
    return level === 'ELEVATO' || n.giudizioEfficaciaMisura === 'INEFFICACE' || (level === 'ALTO' && n.giudizioEfficaciaMisura !== 'EFFICACE');
  });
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
    return sameFinding(key, finding.key);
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
  ['FILT-', '8.3:'], ['ISTISAN-', '6:'], ['SEZ7-', 's7:'], ['TEMP-', '8.1:'], ['REC-', '8.6:'], ['DEAD-', '8.5:'], ['TMV-CHK-', 'tmv:'], ['TMV-', 'tmv:'], ['LEG-', '8.8:'], ['PB-', '8.8pb:']
];

/** Chiave della criticità a cui si riferisce una voce del registro delle non conformità. */
export function registerKey(code: string): string {
  if (REGISTER_CODES[code]) return REGISTER_CODES[code];
  if (code.startsWith('FR.')) return 'fr:' + code;
  const prefix = REGISTER_PREFIXES.find(([p]) => code.startsWith(p));
  return prefix ? prefix[1] + code.slice(prefix[0].length) : code;
}

/** La chiave di una voce del registro indica questa criticità: le misure aggiungono il circuito, le linee poco usate un prefisso proprio. */
export const sameFinding = (register: string, finding: string) =>
  finding === register || finding.startsWith(register + ':') || (register.startsWith('8.5:') && finding === '8.5u:' + register.slice(4));

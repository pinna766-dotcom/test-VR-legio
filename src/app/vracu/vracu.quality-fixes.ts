import { declarationConflicts } from './vracu.declared-answers';
import { CORRECTIVE_ACTIONS_CATALOG } from './vracu.constants';
import { deniedActionTexts, legacyPsaAction, planActionTexts } from './vracu.actions';
import { deniedNo, measuredNa, pendingNa } from './vracu.integrity';
import { evaluateCrossConsistencyChecks, staleStatiDiFatto } from './vracu.logic';
import type { AlertThresholdsPreferences, CrossConsistencyCheckResult, VracuChecklistData } from './vracu.types';

/**
 * Corrections proposed before delivery. Each proposal lists every field it changes, with the value before
 * and after, and is applied only when the technician confirms it. A correction never invents data:
 * names, dates and appointments (GIDI, survey date, corrective actions) stay with the technician.
 */
export interface QualityChange {
  /** Path inside the survey, e.g. ['frAnswers', 'FR.AC.6', 'risposta']. */
  path: string[];
  label: string;
  before: string;
  after: string;
}

export interface QualityFix {
  id: string;
  /** Code of the consistency check that raised it, or QC-… for the signature block. */
  code: string;
  title: string;
  reason: string;
  blocking: boolean;
  sectionId: string;
  targetId?: string;
  changes: QualityChange[];
}

const answerLabel: Record<string, string> = { SI: 'SÌ', NO: 'NO', NA: 'N.A.', NON_VERIFICATO: 'Non verificato', '': 'Vuoto' };
const show = (value: unknown) => answerLabel[String(value ?? '')] ?? String(value ?? '');

function get(data: unknown, path: string[]): unknown {
  return path.reduce<unknown>((node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined), data);
}

function set<T>(data: T, path: string[], value: unknown): T {
  const [key, ...rest] = path;
  if (Array.isArray(data)) {
    return data.map((item, i) => (String(i) === key ? (rest.length ? set(item, rest, value) : value) : item)) as T;
  }
  const node = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return { ...node, [key]: rest.length ? set(node[key], rest, value) : value } as T;
}

function fr(data: VracuChecklistData, code: string, answer: 'NO' | 'NA', note: string): QualityChange[] {
  const state = data.frAnswers?.[code];
  const changes: QualityChange[] = [{ path: ['frAnswers', code, 'risposta'], label: code, before: state?.risposta ?? '', after: answer }];
  // The note is the justification printed for an N.A. answer: add one only where the technician wrote none.
  if (!state?.note?.trim()) changes.push({ path: ['frAnswers', code, 'note'], label: code + ' · nota', before: '', after: note });
  return changes;
}

/** Cambia la sola risposta: la nota del tecnico resta scritta. */
function answerOnly(data: VracuChecklistData, target: 'fr' | 'sez7', code: string, after: string): QualityChange {
  const path = [target === 'fr' ? 'frAnswers' : 'sez7Answers', code, 'risposta'];
  return { path, label: (target === 'fr' ? '' : 'Sez. 7 · ') + code, before: String(get(data, path) ?? ''), after };
}

function sez7(data: VracuChecklistData, code: string, note: string): QualityChange[] {
  const state = data.sez7Answers?.[code];
  if (state?.risposta !== 'SI') return [];
  const changes: QualityChange[] = [{ path: ['sez7Answers', code, 'risposta'], label: 'Sez. 7 · ' + code, before: 'SI', after: 'NO' }];
  if (!state.rilievoStatoDiFatto?.trim()) {
    changes.push({ path: ['sez7Answers', code, 'rilievoStatoDiFatto'], label: 'Sez. 7 · ' + code + ' · rilievo', before: '', after: note });
  }
  return changes;
}

const dead = (data: VracuChecklistData, line: 'ACS' | 'AFS', kinds: string[]) =>
  (data.ramiMortiRows ?? []).some(r => r.linea === line && kinds.includes(String(r.condizione)));

function changesFor(check: CrossConsistencyCheckResult, data: VracuChecklistData): QualityChange[] {
  const answer = (code: string) => data.frAnswers?.[code]?.risposta;
  switch (check.id) {
    case 'cross-acs-frac6':
      return fr(data, 'FR.AC.6', 'NO', 'Temperature ACS di erogazione < 50 °C rilevate in Sez. 8.1.');
    case 'cross-afs-fraf5':
      return fr(data, 'FR.AF.5', 'NO', 'Temperature AFS > 20 °C rilevate in Sez. 8.1.');
    case 'cross-acs-sez7':
      return [...sez7(data, 'B6', 'Punti ACS < 50 °C rilevati in Sez. 8.1.'), ...sez7(data, 'B8', 'Ritorno del ricircolo ACS < 50 °C rilevato in Sez. 8.6.')];
    case 'cross-accumulo-frac7':
      return [
        ...(answer('FR.AC.7') === 'SI' ? fr(data, 'FR.AC.7', 'NO', 'Temperatura al fondo dell’accumulo < 60 °C rilevata in Sez. 8.7.') : []),
        ...sez7(data, 'B5', 'Temperatura al fondo dell’accumulo < 60 °C rilevata in Sez. 8.7.')
      ];
    case 'cross-rami-morti-fr': {
      const changes: QualityChange[] = [];
      if (dead(data, 'ACS', ['ramo_morto']) && answer('FR.AC.3') === 'SI') changes.push(...fr(data, 'FR.AC.3', 'NO', 'Ramo morto ACS censito in Sez. 8.5.'));
      if (dead(data, 'AFS', ['ramo_morto']) && answer('FR.AF.2') === 'SI') changes.push(...fr(data, 'FR.AF.2', 'NO', 'Ramo morto AFS censito in Sez. 8.5.'));
      const limited = ['limitato_utilizzo', 'linea_stagionale'];
      if (dead(data, 'ACS', limited) && answer('FR.AC.4') === 'SI') changes.push(...fr(data, 'FR.AC.4', 'NO', 'Linea ACS a limitato utilizzo censita in Sez. 8.5.'));
      if (dead(data, 'AFS', limited) && answer('FR.AF.3') === 'SI') changes.push(...fr(data, 'FR.AF.3', 'NO', 'Linea AFS a limitato utilizzo censita in Sez. 8.5.'));
      return changes;
    }
    case 'cross-impianti-assenti-fr': {
      const changes: QualityChange[] = [];
      const off = (v: unknown) => v === 'NO' || v === 'NA';
      const active = (code: string) => answer(code) === 'SI' || answer(code) === 'NO';
      if (off(data.coolingTowers?.presente)) {
        for (const code of ['FR.TC.1', 'FR.TC.2', 'FR.TC.3'].filter(active)) {
          changes.push(...fr(data, code, 'NA', 'Torri evaporative non presenti (Sez. 3).'));
        }
      }
      if (off(data.aeraulic?.presente)) {
        for (const code of ['FR.IA.1', 'FR.IA.2'].filter(active)) {
          changes.push(...fr(data, code, 'NA', 'Impianti aeraulici con umidificazione non presenti (Sez. 3).'));
        }
      }
      return changes;
    }
    case 'cross-componente-assente':
      return declarationConflicts(data).flatMap(x => x.risposte.filter(r => !/^FR\.(TC|IA)/.test(r.code)).flatMap((r): QualityChange[] => {
        const [root, noteKey, where] = r.target === 'fr' ? ['frAnswers', 'note', ''] : ['sez7Answers', 'rilievoStatoDiFatto', 'Sez. 7 · '];
        const note = String(get(data, [root, r.code, noteKey]) ?? '');
        // La nota di prima descriveva un componente che non c'è: resta visibile nella proposta e si può annullare.
        return [
          { path: [root, r.code, 'risposta'], label: where + r.code, before: r.risposta, after: 'NA' },
          { path: [root, r.code, noteKey], label: where + r.code + ' · nota', before: note, after: x.note }
        ];
      }));
    case 'cross-no-smentito':
      // Solo dove le misure bastano a rispondere Sì; se manca il tempo di scorrimento decide il tecnico.
      return deniedNo(data).filter(x => x.proven).flatMap((x): QualityChange[] => {
        const path = x.target === 'fr' ? ['frAnswers', x.code, 'note'] : ['sez7Answers', x.code, 'rilievoStatoDiFatto'];
        const change = answerOnly(data, x.target, x.code, 'SI');
        // La nota spiegava il «No»: resta visibile qui e si può annullare.
        return [change, { path, label: change.label + ' · nota', before: String(get(data, path) ?? ''), after: x.note }];
      });
    case 'cross-na-misurato':
      return measuredNa(data).map(x => answerOnly(data, 'sez7', x.code, 'NON_VERIFICATO'));
    case 'cross-na-da-verificare':
      return pendingNa(data).map(x => answerOnly(data, x.target, x.code, 'NON_VERIFICATO'));
    case 'cross-stato-di-fatto-superato':
      return staleStatiDiFatto(data).filter(x => x.generated).flatMap((x): QualityChange[] => [
        { path: ['sez9Components', x.id, 'statoDiFatto'], label: 'Sez. 9 · ' + x.title, before: x.current, after: x.proposed },
        { path: ['sez9Components', x.id, 'testoGenerato'], label: '', before: data.sez9Components[x.id].testoGenerato ?? '', after: x.proposed },
        { path: ['sez9Components', x.id, 'testoDaiDati'], label: '', before: data.sez9Components[x.id].testoDaiDati ?? '', after: x.proposed }
      ]);
    case 'cross-azione-testo-smentito':
      return deniedActionTexts(data).map(x => ({ path: ['selectedCorrectiveActions', String(x.index), 'description'],
        label: x.action.id + ' · descrizione', before: x.action.description, after: x.proposed }));
    case 'cross-piano-non-pertinente': {
      const psa = legacyPsaAction(data);
      const item = CORRECTIVE_ACTIONS_CATALOG.find(x => x.id === 'AC-GEST-05');
      const texts = planActionTexts(data);
      if (!psa || !item || !texts.title || (data.selectedCorrectiveActions || []).some(a => (a.catalogId || a.id) === item.id)) return [];
      const a = psa.action, base = ['selectedCorrectiveActions', String(psa.index)];
      const change = (key: string, label: string, before: string | undefined, after: string): QualityChange =>
        ({ path: [...base, key], label, before: before ?? '', after });
      // Responsabile, termine e priorità decisi dal tecnico restano. La nomina del GIDI torna tra le proposte, se manca.
      return [
        change('id', 'Azione', a.id, item.id), change('catalogId', '', a.catalogId, item.id),
        change('title', 'Titolo', a.title, texts.title), change('description', 'Descrizione', a.description, texts.description ?? ''),
        change('evidenzaChiusura', 'Evidenza di chiusura', a.evidenzaChiusura, item.defaultEvidenza),
        change('verificaEfficacia', 'Verifica dell’efficacia', a.verificaEfficacia, item.defaultVerifica ?? '')
      ];
    }
    case 'cross-classe-tabella':
      // Critical wards and water births need the < LoD criterion: the technician chooses.
      if (data.structure?.repartiCriticiPartoAcqua === 'SI') return [];
      return [{ path: ['structure', 'tabellaRiferimento'], label: 'Tabella di riferimento LG 2015',
        before: data.structure?.tabellaRiferimento ?? '', after: 'TABELLA_11' }];
    case 'cross-campionamenti-azioni':
      if (check.code !== 'COERENZA-CAMPIONAMENTI-SEZ2') return [];
      return [{ path: ['structure', 'campionamentiEffettuati'], label: 'Campionamenti effettuati (Sez. 2)',
        before: data.structure?.campionamentiEffettuati ?? '', after: 'SI' }];
    default:
      return [];
  }
}

function signatureFixes(data: VracuChecklistData): QualityFix[] {
  const g = data.general, f = data.firme;
  const fixes: QualityFix[] = [];
  const add = (id: string, title: string, reason: string, changes: QualityChange[]) => {
    if (changes.length) fixes.push({ id, code: 'QC-FIRME', title, reason, blocking: false, sectionId: 'sec-10', targetId: 'sec-10', changes });
  };
  if (g.tecnico?.trim() && !f.tecnicoNome?.trim()) {
    add('qc-firma-tecnico', 'Nome del tecnico nel riquadro firme', 'Il tecnico è indicato in Sezione 1 ma non nel riquadro firme.',
      [{ path: ['firme', 'tecnicoNome'], label: 'Firme · tecnico', before: '', after: g.tecnico.trim() }]);
  }
  if (g.referente?.trim() && !f.referenteNome?.trim()) {
    add('qc-firma-referente', 'Nome del referente nel riquadro firme', 'Il referente è indicato in Sezione 1 ma non nel riquadro firme.',
      [{ path: ['firme', 'referenteNome'], label: 'Firme · referente', before: '', after: g.referente.trim() }]);
  }
  // Only the date of a signature already present: a missing signature stays missing.
  const date = g.dataSopralluogo?.trim();
  if (date) {
    add('qc-firma-date', 'Data delle firme', 'Le firme presenti non hanno data: si propone la data del sopralluogo.', [
      ...(f.tecnicoFirmaDataUrl && !f.tecnicoData?.trim() ? [{ path: ['firme', 'tecnicoData'], label: 'Firme · data tecnico', before: '', after: date }] : []),
      ...(f.referenteFirmaDataUrl && !f.referenteData?.trim() ? [{ path: ['firme', 'referenteData'], label: 'Firme · data referente', before: '', after: date }] : [])
    ]);
  }
  return fixes;
}

export function qualityFixes(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): QualityFix[] {
  const report = evaluateCrossConsistencyChecks(data, thresholds);
  const fromChecks = report.checks
    .filter(check => check.status === 'BLOCCO' || check.status === 'INCOERENZA')
    .flatMap((check): QualityFix[] => {
      const changes = changesFor(check, data);
      return changes.length ? [{
        id: check.id + ':' + check.code, code: check.code, title: check.title, reason: check.message,
        blocking: check.blocking, sectionId: check.sectionId, targetId: check.targetId, changes
      }] : [];
    });
  return [...fromChecks, ...signatureFixes(data)].sort((a, b) => Number(b.blocking) - Number(a.blocking));
}

export function describeChange(change: QualityChange): string {
  return change.label + ': ' + (change.before ? show(change.before) : 'vuoto') + ' → ' + show(change.after);
}

/** Applies the changes of a confirmed proposal. Returns the same object when nothing changes. */
export function applyQualityFix(data: VracuChecklistData, fix: QualityFix): VracuChecklistData {
  let next = data;
  for (const change of fix.changes) {
    if (String(get(next, change.path) ?? '') === change.after) continue;
    next = set(next, change.path, change.after);
  }
  return next;
}

/** Puts back the previous values of a fix, skipping fields changed after it was applied. */
export function undoQualityFix(data: VracuChecklistData, fix: QualityFix): VracuChecklistData {
  let next = data;
  for (const change of [...fix.changes].reverse()) {
    if (String(get(next, change.path) ?? '') !== change.after) continue;
    next = set(next, change.path, change.before);
  }
  return next;
}

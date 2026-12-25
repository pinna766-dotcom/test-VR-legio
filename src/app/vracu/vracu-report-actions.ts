import type { NonConformityRecord } from './management/vracu-management.types';
import type { ReportFindingRef, SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

const normalize = (text: string) => text.normalize('NFC').trim().replace(/\s+/gu, ' ').replace(/[.!?]+$/u, '').toLocaleLowerCase('it');
const joinSeparator = ' · ';
const combine = (...values: string[]) => [...new Set(values.flatMap(value => value.split(joinSeparator).map(part => part.trim())).filter(Boolean))].join(joinSeparator);
const rank = { 'Alta / Urgente': 2, Media: 1, Ordinaria: 0 };

function key(action: SelectedCorrectiveAction): string {
  return normalize(action.description.trim() || action.title);
}

function addFinding(action: SelectedCorrectiveAction, finding: NonConformityRecord): void {
  const ref: ReportFindingRef = {
    key: finding.ncKey,
    code: finding.code,
    source: finding.sourceLabel,
    title: finding.title,
    responsible: finding.assignedTo,
    deadline: finding.targetDate
  };
  action.findingRefs = [...(action.findingRefs ?? []), ref];
  action.responsabile = combine(action.responsabile, finding.assignedTo);
  action.scadenza = combine(action.scadenza, finding.targetDate);
  const priority = finding.severity === 'ALTA' ? 'Alta / Urgente' : finding.severity === 'MEDIA' ? 'Media' : 'Ordinaria';
  if (rank[priority] > rank[action.priorita]) action.priorita = priority;
}

/** Project the register into a draft/snapshot, never changing the editable selection. */
export function withConfirmedPrescriptions(
  data: VracuChecklistData, findings: readonly NonConformityRecord[]
): VracuChecklistData {
  const confirmed = findings.filter(f => data.surveyId && f.surveyId === data.surveyId && f.prescribedAction?.trim())
    .sort((a, b) => a.ncKey.localeCompare(b.ncKey));
  if (!confirmed.length) return data;

  const original = data.selectedCorrectiveActions ?? [];
  const actions = original.map(action => ({ ...action }));
  const manualActions = new Set(actions);
  const confirmedByText = new Map<string, SelectedCorrectiveAction>();
  const visited = new Set<string>();
  for (const finding of confirmed) {
    if (visited.has(finding.ncKey)) continue;
    visited.add(finding.ncKey);
    const text = finding.prescribedAction!.trim();
    const normalized = normalize(text);
    let action = confirmedByText.get(normalized);
    if (!action) {
      // Prefer an exact selected prescription. Do not equate two different instructions solely by their title.
      const manual = actions.filter(candidate => manualActions.has(candidate) && key(candidate) === normalized);
      if (manual.length) {
        action = manual[0];
        for (const duplicate of manual.slice(1)) {
          action.responsabile = combine(action.responsabile, duplicate.responsabile);
          action.scadenza = combine(action.scadenza, duplicate.scadenza);
          action.evidenzaChiusura = combine(action.evidenzaChiusura, duplicate.evidenzaChiusura);
          const check = combine(action.verificaEfficacia ?? '', duplicate.verificaEfficacia ?? '');
          if (check) action.verificaEfficacia = check;
          const origins = [...(action.origini ?? []), ...(duplicate.origini ?? [])];
          if (origins.length) action.origini = origins.filter((o, i) => origins.findIndex((x) => x.key === o.key) === i);
          const links = [...new Set([...(action.gestisce ?? []), ...(duplicate.gestisce ?? [])])];
          if (links.length) action.gestisce = links;
          const eased = [...new Set([...(action.mitiga ?? []), ...(duplicate.mitiga ?? [])])];
          if (eased.length) action.mitiga = eased;
          if (rank[duplicate.priorita] > rank[action.priorita]) action.priorita = duplicate.priorita;
          actions.splice(actions.indexOf(duplicate), 1);
        }
      } else {
        action = {
          id: 'NC-' + finding.code, category: 'custom', title: text, description: '',
          priorita: 'Media', responsabile: '', scadenza: '', evidenzaChiusura: ''
        };
        actions.push(action);
      }
      confirmedByText.set(normalized, action);
    }
    addFinding(action, finding);
  }
  return { ...data, reportCorrectiveActions: actions };
}

export function reportCorrectiveActions(data: VracuChecklistData): readonly SelectedCorrectiveAction[] {
  return data.reportCorrectiveActions ?? data.selectedCorrectiveActions ?? [];
}

export function reportActionFindingText(action: SelectedCorrectiveAction): string {
  const refs = action.findingRefs;
  if (!refs?.length) return '';
  const splitAssignments = refs.some(ref => ref.responsible !== refs[0].responsible || ref.deadline !== refs[0].deadline);
  return 'Rilievi collegati:\n' + refs.map(ref => {
    const title = ref.title.startsWith(ref.code) ? ref.title : `${ref.code} · ${ref.title}`;
    const assignment = splitAssignments
      ? ` · Responsabile: ${ref.responsible || 'da definire'} · Scadenza: ${ref.deadline || 'da definire'}`
      : '';
    return `${title} (${ref.source})${assignment}`;
  }).join('\n');
}

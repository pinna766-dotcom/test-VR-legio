import { CORRECTIVE_ACTIONS_CATALOG } from './vracu.constants';
import type { CorrectiveActionPriority, SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

const priorities: CorrectiveActionPriority[] = ['Alta / Urgente', 'Media', 'Ordinaria'];

// Only explicit selections are prescriptions. Never promote suggested measures.
export function prescribedActions(data: VracuChecklistData): SelectedCorrectiveAction[] {
  // Confirmed register prescriptions (reportCorrectiveActions) replace the plain selection when present.
  return [...(data.reportCorrectiveActions ?? data.selectedCorrectiveActions ?? [])].sort((a, b) =>
    priorities.indexOf(a.priorita) - priorities.indexOf(b.priorita));
}

/** Criterio di efficacia: quello scritto nell'azione o, per le azioni salvate in precedenza, quello del catalogo. */
export function effectivenessCheck(a: SelectedCorrectiveAction): string {
  return a.verificaEfficacia?.trim() || CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === (a.catalogId || a.id))?.defaultVerifica || '';
}

export function missingActionFields(a: SelectedCorrectiveAction): string[] {
  const missing: string[] = [];
  if (!a.title?.trim()) missing.push('titolo');
  if (!priorities.includes(a.priorita)) missing.push('priorità');
  if (!a.responsabile?.trim()) missing.push('responsabile');
  if (!a.scadenza?.trim()) missing.push('termine');
  if (!a.evidenzaChiusura?.trim()) missing.push('evidenza di chiusura');
  if (!effectivenessCheck(a)) missing.push('verifica dell’efficacia');
  return missing;
}

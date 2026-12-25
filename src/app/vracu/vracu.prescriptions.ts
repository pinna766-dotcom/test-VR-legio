import { CORRECTIVE_ACTIONS_CATALOG, NO_SOURCE } from './vracu.constants';
import type { CorrectiveActionPriority, SelectedCorrectiveAction, ThreeStageRiskNode, VracuChecklistData } from './vracu.types';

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

/** Cadenza della misura: quella scritta dal tecnico o quella del catalogo. */
export function actionFrequency(a: SelectedCorrectiveAction): string {
  return a.frequenza?.trim() || CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === (a.catalogId || a.id))?.defaultFrequenza || '';
}

/** Pagina della fonte da citare nella relazione. Una proposta tecnica senza fonte non ne cita nessuna. */
export function actionSource(a: SelectedCorrectiveAction): string {
  const fonte = a.isCustom ? '' : CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === (a.catalogId || a.id))?.fonte;
  return fonte && fonte !== NO_SOURCE ? fonte : '';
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

/** Azione che prescrive l'intervento già scritto nella matrice per un evento. I dati mancanti restano da completare. */
export function actionFromEvent(node: ThreeStageRiskNode, numero: number): SelectedCorrectiveAction {
  const title = node.azioneMiglioramento.trim();
  return {
    id: `AC-EV-${numero}`, category: 'custom', isCustom: true, title, description: title,
    priorita: node.livelloRivalutato === 'ELEVATO' ? 'Alta / Urgente' : 'Media',
    responsabile: node.responsabileMiglioramento?.trim() || '', scadenza: node.scadenzaMiglioramento?.trim() || '',
    evidenzaChiusura: 'Verbale dell’intervento e misure nei punti interessati',
    verificaEfficacia: 'Nuova valutazione dell’evento nella matrice ISTISAN con le evidenze raccolte dopo l’intervento',
    gestisce: ['6:' + node.nodoId]
  };
}

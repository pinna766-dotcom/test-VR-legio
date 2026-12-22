import { calculateIstisanRisk, evaluateCrossConsistencyChecks, validateSurveyState } from './vracu.logic';
import { collectNaResponses } from './vracu.na-review';
import { missingActionFields, prescribedActions } from './vracu.prescriptions';
import { included } from './vracu.sections';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';

/** Segnalazioni che non bloccano il lavoro ma tengono la relazione in bozza finché il tecnico non le risolve. */
const DRAFT_CHECKS = new Set(['COERENZA-SUPERAMENTO-AZIONI', 'MISURA-NON-LEGGIBILE', 'MISURE-DISCORDANTI', 'AZIONE-DA-RIESAMINARE']);

// Review the entire survey, even for an extract. Only the selected sources
// may contribute their text to the exported justification table.
export function reviewFinalReport(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences) {
  const { general, firme, pdfExcluded } = data;
  const cross = evaluateCrossConsistencyChecks(data, thresholds);
  const errors = validateSurveyState(data, thresholds).filter(issue => issue.severity === 'ERROR');
  const responses = collectNaResponses(data);
  const missingReasons = responses.filter(item => !item.reason.trim()).length;
  const actions = prescribedActions(data).map(action => ({ action, missing: missingActionFields(action) }));
  const incompleteActions = actions.filter(item => item.missing.length).length;
  const signaturesVisible = included(pdfExcluded, '14.firme');
  const actionsVisible = included(pdfExcluded, '8.4');
  const reasonsVisible = included(pdfExcluded, '14.motivazioni');
  const issues: { message: string; sectionId: string }[] = [];
  if (!general.denominazione.trim()) issues.push({ message: 'Indicare la denominazione della struttura.', sectionId: 'sec-1' });
  if (!general.dataSopralluogo?.trim()) issues.push({ message: 'Indicare la data del sopralluogo.', sectionId: 'sec-1' });
  if (!firme.tecnicoFirmaDataUrl?.trim()) issues.push({ message: 'Manca la firma del tecnico incaricato.', sectionId: 'sec-10' });
  // Una matrice iniziata e non completata non può stare in un definitivo. Se non è usata, non blocca:
  // il metodo dell'Allegato 12 resta sufficiente (la relazione dichiara che la matrice non è compilata).
  const matrixOpen = (data.threeStageRiskNodes || []).some(n => !n.isExample) && calculateIstisanRisk(data, thresholds).isIncompleta;
  if (matrixOpen) issues.push({ message: 'La matrice del rischio ISTISAN è iniziata ma non completa.', sectionId: 'sec-6' });
  const draft = !!(cross.blockingReasons.length || errors.length || issues.length || missingReasons ||
    incompleteActions || !signaturesVisible || (actions.length && !actionsVisible) ||
    matrixOpen || cross.inconsistencies.some(check => DRAFT_CHECKS.has(check.code)));
  return {
    responses, missingReasons, actions, incompleteActions, signaturesVisible, actionsVisible, reasonsVisible,
    issues, errors, blockers: cross.blockingReasons, warnings: cross.inconsistencies, draft
  };
}

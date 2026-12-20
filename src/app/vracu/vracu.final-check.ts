import { evaluateCrossConsistencyChecks, validateSurveyState } from './vracu.logic';
import { collectNaResponses } from './vracu.na-review';
import { missingActionFields, prescribedActions } from './vracu.prescriptions';
import { included } from './vracu.sections';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';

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
  const draft = !!(cross.blockingReasons.length || errors.length || issues.length || missingReasons ||
    incompleteActions || !signaturesVisible || (actions.length && !actionsVisible) ||
    cross.inconsistencies.some(check => check.code === 'COERENZA-SUPERAMENTO-AZIONI'));
  return {
    responses, missingReasons, actions, incompleteActions, signaturesVisible, actionsVisible, reasonsVisible,
    issues, errors, blockers: cross.blockingReasons, warnings: cross.inconsistencies, draft
  };
}

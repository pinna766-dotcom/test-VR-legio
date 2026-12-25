import { calculateIstisanRisk, evaluateCrossConsistencyChecks, validateSurveyState } from './vracu.logic';
import { criticalityCards, mergeSuggestions } from './vracu.cards';
import { mitigationProposals, reviewFindings } from './vracu.findings';
import { reportsAttached } from './vracu.lab-reports';
import { collectNaResponses } from './vracu.na-review';
import { missingActionFields, prescribedActions } from './vracu.prescriptions';
import { included } from './vracu.sections';
import type { AlertThresholdsPreferences, ReviewTarget, VracuChecklistData } from './vracu.types';

/** Segnalazioni che non bloccano il lavoro ma tengono la relazione in bozza finché il tecnico non le risolve. */
const DRAFT_CHECKS = new Set(['MISURA-NON-LEGGIBILE', 'MISURE-DISCORDANTI', 'AZIONE-DA-RIESAMINARE',
  'NO-SMENTITO', 'RISPOSTE-OPPOSTE', 'NA-MISURATO', 'NA-DA-VERIFICARE', 'STATO-DI-FATTO-SUPERATO', 'PIANO-NON-PERTINENTE', 'AZIONE-TESTO-SMENTITO',
  'REFERTI-CAMPIONAMENTI', 'MATRICE-DA-MOTIVARE', 'COERENZA-CAMPIONAMENTI-SEZ2']);

/** Un punto che tiene la relazione in bozza, con il campo in cui risolverlo. */
export interface DraftReason {
  id: string;
  message: string;
  /** Testo della domanda o indicazione su come risolvere. */
  hint?: string;
  sectionId: string;
  targetId?: string;
  /** Tutti i campi coinvolti, quando il punto ne riguarda più di uno. */
  targets?: ReviewTarget[];
  /** Si completa nella verifica finale: valore di data-reason o data-action del campo. */
  review?: string;
  /** Parte obbligatoria esclusa dalla relazione: basta includerla di nuovo. */
  include?: string;
}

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
  const { findings, uncovered } = reviewFindings(data, thresholds);
  const cards = criticalityCards(data, findings);
  // Approvata per criticità che non ci sono più: resterebbe nella relazione senza motivo.
  const known = new Set(findings.map(f => f.key));
  const staleMitigations = actions.map(x => x.action).filter(a => a.mitiga?.length && !a.mitiga.some(k => known.has(k)) && !findings.some(f => f.azioni.some(x => x.id === a.id)));
  const issues: { message: string; sectionId: string; targetId?: string }[] = [];
  if (!general.denominazione.trim()) issues.push({ message: 'Indicare la denominazione della struttura.', sectionId: 'sec-1', targetId: 'field-general-denominazione' });
  if (!general.dataSopralluogo?.trim()) issues.push({ message: 'Indicare la data del sopralluogo.', sectionId: 'sec-1', targetId: 'field-general-data' });
  // La relazione scrive «in attesa di conferma»: non può stare in un documento firmato.
  if (!data.structure.classePrioritaConfermata) issues.push({ message: 'Confermare la classificazione della struttura (Allegato VIII).', sectionId: 'sec-2', targetId: 'field-structure-priorita' });
  if (reportsAttached(data) && !data.structure.superamentiReferti) {
    issues.push({ message: 'Indicare se nei referti allegati risultano superamenti per Legionella.', sectionId: 'sec-2', targetId: 'field-structure-superamenti' });
  }
  if (!firme.tecnicoFirmaDataUrl?.trim()) issues.push({ message: 'Manca la firma del tecnico incaricato.', sectionId: 'sec-10', targetId: 'field-firme-tecnico' });
  // Una matrice iniziata e non completata non può stare in un definitivo. Se non è usata, non blocca:
  // il metodo dell'Allegato 12 resta sufficiente (la relazione dichiara che la matrice non è compilata).
  const matrixOpen = (data.threeStageRiskNodes || []).some(n => !n.isExample) && calculateIstisanRisk(data, thresholds).isIncompleta;
  if (matrixOpen) issues.push({ message: 'La matrice del rischio ISTISAN è iniziata ma non completa.', sectionId: 'sec-6' });
  // L'elenco è l'unica fonte della dicitura: se la relazione è in bozza, qui c'è sempre scritto perché.
  const draftChecks = cross.inconsistencies.filter(check => DRAFT_CHECKS.has(check.code));
  const errorTargets = new Set(errors.map(e => e.targetId).filter(Boolean));
  const reasons: DraftReason[] = [
    ...issues.map(x => ({ id: 'dato-' + x.message, ...x })),
    ...[...cross.blockingReasons, ...draftChecks].map(c => ({
      id: c.id, message: c.message.replace(/^BLOCCO CONSEGNA — /, ''), hint: c.hint, sectionId: c.sectionId, targetId: c.targetId, targets: c.reviewTargets
    })),
    ...errors.map(e => ({ id: 'errore-' + e.message, message: e.message, hint: e.hint, sectionId: e.sectionId || 'sec-diag', targetId: e.targetId })),
    // Lo stesso N.A. senza nota può essere già tra gli errori: una voce sola per campo.
    ...responses.filter(r => !r.reason.trim() && !(r.targetId && errorTargets.has(r.targetId))).map(r => ({
      id: 'na-' + r.id, message: `Manca la motivazione della risposta N.A.: ${r.label}`, sectionId: r.sectionId,
      ...(r.targetId ? { targetId: r.targetId } : { review: r.id })
    })),
    // Una criticità non gestita non può stare in una relazione definitiva, anche se la proposta è stata respinta.
    // Una voce per scheda: i rilievi uniti si gestiscono insieme.
    ...cards.filter(c => !c.gestita).map(c => ({ c, f: c.rilievi.find(f => !f.gestita)! })).map(({ c, f }) => ({
      id: 'criticita-' + f.key, message: `${f.bastano.length ? 'Criticità di gravità bassa senza azione né misura mitigante' : 'Criticità senza azione risolutiva'}: ${c.id} · ${[f.impianto, f.label].filter(Boolean).join(' · ')}` +
        (c.rilievi.length > 1 ? ` (scheda con ${c.rilievi.length} rilievi)` : ''),
      sectionId: 'sec-azioni', targetId: 'criticita-' + f.key
    })),
    ...staleMitigations.map(a => ({
      id: 'mitigante-' + a.id, message: `Misura mitigante «${a.title}»: la criticità per cui l’hai approvata non risulta più. Toglila dal piano o riesaminala.`,
      sectionId: 'sec-azioni', targetId: 'azione-' + (a.catalogId || a.id)
    })),
    ...actions.filter(x => x.missing.length).map(x => ({
      id: 'azione-' + x.action.id, message: `Azione correttiva «${x.action.title || 'senza titolo'}»: manca ${x.missing.join(', ')}.`,
      sectionId: 'sec-azioni', review: x.action.id
    })),
    ...(signaturesVisible ? [] : [{ id: 'firme-escluse', message: 'Le firme sono escluse dalla relazione.', sectionId: 'sec-10', include: '14.firme' }]),
    ...(!actions.length || actionsVisible ? [] : [{ id: 'azioni-escluse', message: 'Le azioni correttive (§ 8.4) sono escluse dalla relazione.', sectionId: 'sec-azioni', include: '8.4' }])
  ];
  const draft = reasons.length > 0;
  return {
    responses, missingReasons, actions, incompleteActions, signaturesVisible, actionsVisible, reasonsVisible,
    issues, errors, blockers: cross.blockingReasons, warnings: cross.inconsistencies, draftChecks, reasons, draft, findings, uncovered,
    mitigations: mitigationProposals(findings), cards, unioni: mergeSuggestions(data, cards)
  };
}

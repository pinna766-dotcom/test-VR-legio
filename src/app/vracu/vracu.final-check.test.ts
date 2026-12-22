import { test, expect } from 'vitest';
import { reviewFinalReport } from './vracu.final-check';
import { buildFinalReport, draftNotice } from './vracu.final-report';
import { createDemoChecklistData } from './vracu.logic';
import { updateNaReason } from './vracu.na-review';

test('La relazione firmata torna bozza se firme o prescrizioni sono escluse', () => {
  const d = createDemoChecklistData();
  expect(reviewFinalReport(d).draft).toBe(false);
  for (const id of ['14', '14.firme', '8', '8.4']) {
    d.pdfExcluded = [id];
    expect(reviewFinalReport(d).draft).toBe(true);
    const report = buildFinalReport(d);
    expect(report.draft).toBe(true);
    expect(report.notices).toContain(draftNotice);
  }
  d.pdfExcluded = ['8.3'];
  expect(buildFinalReport(d).draft).toBe(false);
});

test('La verifica rileva e consente di correggere una motivazione assente senza pubblicare sezioni escluse', () => {
  const d = createDemoChecklistData();
  d.general.fotoEseguita = 'NA';
  d.naMotivi = { ...d.naMotivi, fotoEseguita: '   ' };
  const r = reviewFinalReport(d);
  expect(r.missingReasons).toBe(1);
  expect(buildFinalReport(d).draft).toBe(true);
  const updated = updateNaReason(d, 'fotoEseguita', 'Motivo fotografico di collaudo');
  expect(reviewFinalReport(updated).missingReasons).toBe(0);
  expect(buildFinalReport(updated).draft).toBe(false);
  const table = () => buildFinalReport(updated).blocks.find(b => b.kind === 'table' && b.headers[0] === 'Voce del sopralluogo');
  expect(JSON.stringify(table())).toContain('Motivo fotografico di collaudo');
  updated.pdfExcluded = ['3'];
  expect(JSON.stringify(buildFinalReport(updated).blocks)).not.toContain('Motivo fotografico di collaudo');
  updated.pdfExcluded = ['14.motivazioni'];
  expect(table()).toBeUndefined();
  expect(reviewFinalReport(updated).responses.map(item => item.id)).toContain('fotoEseguita');
});

test('Si verificano solo le prescrizioni selezionate senza promuovere le proposte del piano', () => {
  const d = createDemoChecklistData();
  const a = d.selectedCorrectiveActions![0];
  a.responsabile = ' ';
  a.scadenza = '';
  a.evidenzaChiusura = '';
  const review = reviewFinalReport(d);
  expect(review.incompleteActions).toBe(1);
  expect(review.actions.find(item => item.action.id === a.id)?.missing).toEqual(['responsabile', 'termine', 'evidenza di chiusura']);
  expect(buildFinalReport(d).draft).toBe(true);
  d.selectedCorrectiveActions = [];
  expect(reviewFinalReport(d).actions).toEqual([]);
  expect(JSON.stringify(buildFinalReport(d))).toContain('Non risultano azioni correttive prescritte');
});

test('Ogni causa della bozza è scritta nell’elenco, una volta sola e con il campo da raggiungere', () => {
  const reasons = (change: (d: ReturnType<typeof createDemoChecklistData>) => void) => {
    const d = createDemoChecklistData();
    change(d);
    const review = reviewFinalReport(d);
    expect(review.draft).toBe(review.reasons.length > 0);
    expect(buildFinalReport(d).draft).toBe(review.draft);
    return review.reasons;
  };
  expect(reasons(() => undefined)).toEqual([]);
  expect(reasons(d => { d.general.denominazione = ''; })[0].targetId).toBe('field-general-denominazione');
  expect(reasons(d => { d.firme.tecnicoFirmaDataUrl = ''; }).map(r => r.targetId)).toEqual(['field-firme-tecnico']);
  expect(reasons(d => { d.frAnswers['FR.AF.1'] = { risposta: 'NA', note: '' }; }).filter(r => r.targetId === 'fr-FR.AF.1').length).toBe(1);
  expect(reasons(d => { d.selectedCorrectiveActions![0].scadenza = ''; })[0]).toMatchObject({ sectionId: 'sec-azioni', review: createDemoChecklistData().selectedCorrectiveActions![0].id });
  expect(reasons(d => { d.pdfExcluded = ['14.firme']; })[0].include).toBe('14.firme');
});

test('Un superamento con la prescrizione confermata nel registro delle non conformità non resta senza azioni', () => {
  const d = createDemoChecklistData();
  const action = d.selectedCorrectiveActions![0];
  d.legionellaRows = [{ ...d.legionellaRows[0], id: 'qa', puntoPrelievo: 'Doccia', valoreRilevato: '2500', limiteRiferimento: '100' }];
  d.structure.campionamentiEffettuati = 'SI';
  d.selectedCorrectiveActions = [];
  const code = 'COERENZA-SUPERAMENTO-AZIONI';
  expect(reviewFinalReport(d).draftChecks.map(c => c.code)).toContain(code);
  d.reportCorrectiveActions = [action];
  expect(reviewFinalReport(d).draftChecks.map(c => c.code)).not.toContain(code);
});

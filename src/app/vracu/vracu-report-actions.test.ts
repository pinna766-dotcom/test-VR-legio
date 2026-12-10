import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createDemoChecklistData } from './vracu.logic';
import { createEmptyManagementStore, extractNonConformitiesRegister } from './management/vracu-management.logic';
import { reportActionFindingText, withConfirmedPrescriptions } from './vracu-report-actions';
import { generateVracuPdf } from './vracu.pdf';
import { sameSurveyRevision, surveyRevisionSnapshot, CROSS_CHECK_RULESET } from './vracu-workflow';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';

test('Il piano riunisce conferme identiche, conserva entrambi i rilievi e non cambia i dati del fascicolo', async () => {
  const data = createDemoChecklistData();
  data.surveyId = 'qa-prescrizioni';
  const text = 'Verifica QA del ramo al piano due';
  data.selectedCorrectiveActions = [{
    id: 'AC-QA', title: 'Ramo Piano 2', description: text, category: 'custom',
    priorita: 'Media', responsabile: 'Manutentore', scadenza: '', evidenzaChiusura: 'Verbale'
  }];
  const raw = JSON.stringify(data);
  const detected = extractNonConformitiesRegister([data], createEmptyManagementStore());
  const a = detected.find(nc => nc.code === 'FR.AC.3')!;
  const b = detected.find(nc => nc.code === 'SEZ7-B11')!;
  assert.ok(a && b);
  assert.equal(withConfirmedPrescriptions(data, detected), data);
  const draft = withConfirmedPrescriptions(data, [
    { ...a, prescribedAction: text, assignedTo: 'Manutentore', targetDate: '2027-01-20' },
    { ...b, prescribedAction: '  VERIFICA QA del ramo al piano due.  ', assignedTo: 'Installatore', targetDate: '2027-01-22' },
    { ...a, ncKey: 'other', surveyId: 'other', prescribedAction: 'Prescrizione di un altro fascicolo' }
  ]);
  assert.equal(JSON.stringify(data), raw);
  assert.equal(draft.reportCorrectiveActions?.length, 1);
  const [action] = draft.reportCorrectiveActions!;
  assert.equal(action.id, 'AC-QA');
  assert.equal(action.evidenzaChiusura, 'Verbale');
  assert.equal(action.priorita, 'Alta / Urgente');
  assert.deepEqual(action.findingRefs?.map(ref => ref.code), ['FR.AC.3', 'SEZ7-B11']);
  const refs = reportActionFindingText(action);
  assert.match(refs, /FR\.AC\.3.*Manutentore.*2027-01-20/);
  assert.match(refs, /SEZ7-B11.*Installatore.*2027-01-22/);
  const snapshot = surveyRevisionSnapshot(draft);
  assert.equal(sameSurveyRevision({
    id: 'qa', number: 1, issuedAt: '2026-12-10', technician: 'QA', checks: [], wordBase64: '',
    ruleset: CROSS_CHECK_RULESET, thresholds: DEFAULT_ALERT_THRESHOLDS, snapshot
  }, data, DEFAULT_ALERT_THRESHOLDS), false);

  vi.stubGlobal('fetch', undefined);
  try {
    const pdf = (await generateVracuPdf(snapshot)).output();
    assert.match(pdf, /Rilievi collegati/);
    assert.match(pdf, /Verifica QA del ramo al piano due/);
    assert.match(pdf, /SEZ7-B11/);
    assert.doesNotMatch(pdf, /Prescrizione di un altro fascicolo/);
    const excluded = (await generateVracuPdf({ ...snapshot, excludedReportSections: ['actions'] })).output();
    assert.doesNotMatch(excluded, /Rilievi collegati|Verifica QA del ramo al piano due/);
  } finally {
    vi.unstubAllGlobals();
  }
});

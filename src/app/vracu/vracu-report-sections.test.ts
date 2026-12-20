import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createDemoChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { includesReportSection } from './vracu-report-sections';

test('La selezione delle sezioni non può rimuovere un blocco di verifica', () => {
  const data = createDemoChecklistData();
  data.structure.classePriorita = 'CLASSE_A';
  data.general.gidi.denominazioneReferente = '';
  assert.ok(includesReportSection(data, 'congruence'));
  data.excludedReportSections = ['congruence'];
  assert.equal(includesReportSection(data, 'congruence'), false);
  assert.equal(evaluateCrossConsistencyChecks(data).canDeliver, false);
});

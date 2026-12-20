import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createDemoChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { includesReportSection, numberedWordOutline } from './vracu-report-sections';

test('La selezione delle sezioni non può rimuovere un blocco di verifica', () => {
  const data = createDemoChecklistData();
  data.structure.classePriorita = 'CLASSE_A';
  data.general.gidi.denominazioneReferente = '';
  assert.ok(includesReportSection(data, 'congruence'));
  data.excludedReportSections = ['congruence'];
  assert.equal(includesReportSection(data, 'congruence'), false);
  assert.equal(evaluateCrossConsistencyChecks(data).canDeliver, false);
});

test('Capitoli e sottocapitoli Word hanno una numerazione continua senza alterare le chiavi salvate', () => {
  const selection = { excludedReportSections: ['word-1', 'word-sub-2.2', 'word-sub-3.1', 'word-sub-4.1'] };
  const outline = numberedWordOutline(selection);
  assert.equal(outline.length, 10);
  assert.equal(outline[0].label, '1. Riferimenti normativi e documentali');
  assert.deepEqual(outline[0].children.map(child => child.label), [
    '1.1 Riferimenti normativi nazionali', '1.2 Norme tecniche applicabili', '1.3 Documentazione esaminata'
  ]);
  assert.equal(outline[1].children[0].id, 'word-sub-3.2');
  assert.equal(outline[2].children[0].label, '3.1 Acqua fredda sanitaria (AFS)');
});

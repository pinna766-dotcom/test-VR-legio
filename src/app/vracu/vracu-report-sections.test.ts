import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createDemoChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { generateVracuPdf } from './vracu.pdf';
import { includesReportSection, TECH_REPORT_SECTIONS } from './vracu-report-sections';

test('La selezione delle sezioni non può rimuovere un blocco di verifica', () => {
  const data = createDemoChecklistData();
  data.structure.classePriorita = 'CLASSE_A';
  data.general.gidi.denominazioneReferente = '';
  assert.ok(includesReportSection(data, 'congruence'));
  data.excludedReportSections = ['congruence'];
  assert.equal(includesReportSection(data, 'congruence'), false);
  assert.equal(evaluateCrossConsistencyChecks(data).canDeliver, false);
});

test('Il PDF rispetta la selezione indipendente e non crea pagine vuote per le sezioni escluse', async () => {
  vi.stubGlobal('fetch', undefined);
  try {
    const data = createDemoChecklistData();
    data.excludedReportSections = TECH_REPORT_SECTIONS.map(section => section.id);
    const matrixOnly = await generateVracuPdf(data);
    assert.match(matrixOnly.output(), /Matrice di congruenza e controlli automatici incrociati/);
    assert.match(matrixOnly.output(), /Tracciabilit/);
    assert.doesNotMatch(matrixOnly.output(), /SEZIONE 8.*MISURE DI CAMPO|SEZIONE 10.*ANNOTAZIONI LIBERE/);

    data.excludedReportSections = ['congruence', ...data.excludedReportSections];
    const coverOnly = await generateVracuPdf(data);
    assert.equal(coverOnly.getNumberOfPages(), 1);
    assert.doesNotMatch(coverOnly.output(), /Matrice di congruenza|COERENZA-ACCUMULO-FRAC7/);
  } finally {
    vi.unstubAllGlobals();
  }
});

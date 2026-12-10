import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createDemoChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { generateVracuPdf } from './vracu.pdf';
import { includesReportSection, numberedWordOutline, technicalChapterNumbers, TECH_REPORT_SECTIONS } from './vracu-report-sections';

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
    assert.doesNotMatch(matrixOnly.output(), /Temperature ai punti di controllo|ANNOTAZIONI LIBERE/);

    data.excludedReportSections = ['congruence', ...data.excludedReportSections];
    const coverOnly = await generateVracuPdf(data);
    assert.equal(coverOnly.getNumberOfPages(), 1);
    assert.doesNotMatch(coverOnly.output(), /Matrice di congruenza|COERENZA-ACCUMULO-FRAC7/);
  } finally {
    vi.unstubAllGlobals();
  }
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

test('Il PDF rinumera i capitoli realmente presenti e può omettere la tabella senza omettere la tracciabilità', async () => {
  vi.stubGlobal('fetch', undefined);
  try {
    const data = createDemoChecklistData();
    data.leadRows = [];
    data.photos = [];
    data.excludedReportSections = [
      ...TECH_REPORT_SECTIONS.filter(s => !['lead', 'photos', 'closure', 'sampling'].includes(s.id)).map(s => s.id),
      'sampling-plan', 'sampling-points', 'sampling-interpretation', 'closure-signatures', 'congruence-table'
    ];
    assert.deepEqual([...technicalChapterNumbers(data, 'pdf', false)], [['sampling', 1], ['closure', 2], ['congruence', 3]]);
    const pdf = (await generateVracuPdf(data)).output();
    assert.match(pdf, /1\. Punti di prelievo/);
    assert.match(pdf, /2\. ANNOTAZIONI LIBERE/);
    assert.match(pdf, /3\. Matrice di congruenza/);
    assert.match(pdf, /Tracciabilit/);
    assert.doesNotMatch(pdf, /IL TECNICO INCARICATO|Nessun punto di prelievo registrato|Piano di campionamento:/);
  } finally {
    vi.unstubAllGlobals();
  }
});

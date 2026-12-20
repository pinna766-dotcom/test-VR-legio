import { expect, test } from 'vitest';
import { createDemoChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { previewLabImport } from './vracu-lab-import';
import { createFollowUpSurvey, CROSS_CHECK_RULESET, sameSurveyRevision, samplingPointCode, surveyRevisionSnapshot } from './vracu-workflow';
import { buildOfflineExportBundle, InMemoryVracuBackend, VracuOfflineRepository } from './vracu.indexeddb';

const header = 'codice_punto;id_campione;rapporto;risultato;unita;lod;loq\n';

test('La preview abbina un campione censurato e segnala campioni duplicati o privi di punto', () => {
  const followUp = createFollowUpSurvey(createDemoChecklistData());
  const code = samplingPointCode(followUp.legionellaRows[0]);
  const result = previewLabImport(header + `${code};C1;R1;"< LoD";UFC/L;20;50\nBAD;C2;R1;100;UFC/L;;\nBAD;C2;R1;200;UFC/L;;`, followUp.legionellaRows);
  expect(result[0].issues).toEqual([]);
  expect(result[0].source).toMatchObject({ result: '< LoD', lod: 20, loq: 50, sampleId: 'C1' });
  expect(result[1].issues).toContain('Nessun punto con questo codice.');
  expect(result[2].issues).toContain('Punto o campione duplicato.');
  followUp.legionellaRows[0].valoreRilevato = '50';
  expect(previewLabImport(header + `${code};C3;R1;100;UFC/L;;`, followUp.legionellaRows)[0].issues)
    .toContain('Il punto contiene già un risultato.');
});

test('Il sopralluogo successivo riprende il codice del punto e azzera osservazioni e firma', () => {
  const source = createDemoChecklistData();
  const next = createFollowUpSurvey(source);
  expect(next.surveyId).not.toEqual(source.surveyId);
  expect(next.previousSurveyId).toBe(source.surveyId);
  expect(samplingPointCode(next.legionellaRows[0])).toBe(samplingPointCode(source.legionellaRows[0]));
  expect(next.legionellaRows[0].valoreRilevato).toBeUndefined();
  expect(next.firme.tecnicoFirmaDataUrl).toBe('');
  expect(next.general.dataSopralluogo).toBe('');
});

test('Il controllo accumuli trova il bollitore fuori soglia in entrambi gli ordinamenti', () => {
  const data = createDemoChecklistData();
  data.altreMisureNonPresente = false;
  data.frAnswers['FR.AC.7'] = { risposta: 'SI', note: '' };
  data.altreMisureRows = ['65', '54'].map((valoreRilevato, index) => ({
    grandezza: 'Temperatura al fondo dell’accumulo ACS', valoreRilevato, puntoNote: `Bollitore ${index + 1}`
  }));
  for (let run = 0; run < 2; run++) {
    const check = evaluateCrossConsistencyChecks(data).checks.find(row => row.code === 'COERENZA-ACCUMULO-FRAC7');
    expect(check?.status).toBe('BLOCCO');
    expect(check?.message).toContain('Bollitore 2: 54 °C');
    data.altreMisureRows.reverse();
  }
});

test('Una revisione emessa resta immutata nel backup dopo una modifica alla bozza', async () => {
  const data = createDemoChecklistData();
  const revision = {
    id: 'revision-test', number: 1, issuedAt: '2026-12-04T17:00:00Z', technician: 'Tecnico di prova',
    ruleset: CROSS_CHECK_RULESET, thresholds: DEFAULT_ALERT_THRESHOLDS, checks: evaluateCrossConsistencyChecks(data).checks,
    snapshot: surveyRevisionSnapshot(data), wordBase64: 'ZmlsZQ==', pdfBase64: 'JVBERi0='
  };
  data.issuedRevisions = [revision];
  expect(sameSurveyRevision(revision, data, DEFAULT_ALERT_THRESHOLDS)).toBe(true);
  data.general.denominazione = 'Bozza modificata';
  expect(sameSurveyRevision(revision, data, DEFAULT_ALERT_THRESHOLDS)).toBe(false);
  const repo = new VracuOfflineRepository(new InMemoryVracuBackend());
  await repo.saveAssessment(data, { markActive: true, enqueueSync: true });
  const backup = buildOfflineExportBundle({
    activeSurveyId: data.surveyId!, surveys: await repo.loadAllAssessments(), archiveIndex: [],
    pendingSyncQueue: await repo.getSyncQueue(), originOnline: false
  });
  const restored = new VracuOfflineRepository(new InMemoryVracuBackend());
  for (const survey of Object.values(JSON.parse(JSON.stringify(backup)).surveys) as typeof data[]) {
    await restored.saveAssessment(survey);
  }
  expect((await restored.loadAssessment(data.surveyId!))?.issuedRevisions?.[0]).toEqual(revision);
});

test('La data effettiva del referto CSV è facoltativa e convalidata', () => {
  const d = createFollowUpSurvey(createDemoChecklistData());
  const code = samplingPointCode(d.legionellaRows[0]);
  const withDate = header.trimEnd() + ';data_rapporto\n';
  const base = `${code};C1;R1;100;UFC/L;;;`;
  expect(previewLabImport(withDate + base + '2026-11-04', d.legionellaRows)[0]).toMatchObject({
    source: { reportDate: '2026-11-04' }, issues: []
  });
  const invalid = previewLabImport(withDate + base + '2026-02-30', d.legionellaRows)[0];
  expect(invalid.issues).toContain('Data rapporto non valida: usa AAAA-MM-GG.');
  expect(invalid.source.reportDate).toBeUndefined();
  expect(previewLabImport(withDate + base, d.legionellaRows)[0].issues).toEqual([]);
});

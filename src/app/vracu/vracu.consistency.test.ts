import { test } from 'vitest';
import assert from 'node:assert/strict';
import { VRACU_SCHEMA } from './vracu.constants';
import {
  createDemoChecklistData,
  createInitialChecklistData,
  evaluateCrossConsistencyChecks,
  evaluateSection11MatrixRow,
  validateSurveyState
} from './vracu.logic';

function getRowByComponent(componente: string) {
  const row = VRACU_SCHEMA.section11.find((r) => r.componente === componente);
  assert.ok(row, `Riga sezione 11 non trovata: ${componente}`);
  return row;
}

test('Demo survey has zero cross-consistency blockers/warnings and remains deliverable', () => {
  const demo = createDemoChecklistData();
  const report = evaluateCrossConsistencyChecks(demo);
  assert.equal(report.blockingCount, 0);
  assert.equal(report.warningCount, 0);
  assert.equal(report.canDeliver, true);
  assert.equal(validateSurveyState(demo).length, 0);
});

test('Classe A without GIDI referent triggers BLOCCO consegna and ERROR diagnostic', () => {
  const data = createInitialChecklistData();
  data.structure.classePriorita = 'CLASSE_A';
  data.general.gidi.denominazioneReferente = '';

  const report = evaluateCrossConsistencyChecks(data);
  const gidiCheck = report.checks.find((c) => c.code === 'GIDI-PRIORITARIO');
  assert.ok(gidiCheck);
  assert.equal(gidiCheck.status, 'BLOCCO');
  assert.equal(gidiCheck.blocking, true);
  assert.equal(report.canDeliver, false);
  assert.equal(report.blockingCount, 1);

  const matrixRow = evaluateSection11MatrixRow(data, getRowByComponent('Gestione e documentazione'));
  assert.equal(matrixRow.status, 'BLOCCO');
  assert.equal(matrixRow.primaryIssue?.code, 'GIDI-PRIORITARIO');

  const diags = validateSurveyState(data);
  const diag = diags.find((d) => d.code === 'GIDI-PRIORITARIO');
  assert.ok(diag);
  assert.equal(diag.severity, 'ERROR');
  assert.equal(diag.blocking, true);

  // Adding GIDI referent immediately clears the block
  data.general.gidi.denominazioneReferente = 'Ing. Mario Rossi';
  const cleared = evaluateCrossConsistencyChecks(data);
  assert.equal(cleared.canDeliver, true);
  assert.equal(cleared.blockingCount, 0);
  assert.equal(cleared.checks.find((c) => c.code === 'GIDI-PRIORITARIO')?.status, 'CONFORME');
});

test('Classe B without GIDI referent emits INCOERENZA (WARNING) without hard delivery block', () => {
  const data = createInitialChecklistData();
  data.structure.classePriorita = 'CLASSE_B';
  data.general.gidi.denominazioneReferente = '';

  const report = evaluateCrossConsistencyChecks(data);
  const gidiCheck = report.checks.find((c) => c.code === 'GIDI-PRIORITARIO');
  assert.ok(gidiCheck);
  assert.equal(gidiCheck.status, 'INCOERENZA');
  assert.equal(gidiCheck.blocking, false);
  assert.equal(report.canDeliver, true);

  const diags = validateSurveyState(data);
  const diag = diags.find((d) => d.code === 'GIDI-PRIORITARIO');
  assert.ok(diag);
  assert.equal(diag.severity, 'WARNING');
});

test('ACS temperature < 50 °C (Sez. 8.1 or Sez. 8.6) with FR.AC.3 = SI signals INCOERENZA', () => {
  const data = createDemoChecklistData();
  data.ramiMortiRows = [];
  data.temperatureRows[0] = {
    ...data.temperatureRows[0],
    puntoControllo: 'Bagno Camera 104',
    tempAcs: '44,5'
  };
  data.frAnswers['FR.AC.3'] = { risposta: 'SI', note: '' };
  data.frAnswers['FR.AC.6'] = { risposta: 'NO', note: 'T ACS < 50 °C rilevata in camera 104' };
  data.sez7Answers['B6'] = { ...data.sez7Answers['B6'], risposta: 'NO' };

  const report = evaluateCrossConsistencyChecks(data);
  const frac3Check = report.checks.find((c) => c.code === 'COERENZA-ACS-FRAC3');
  assert.ok(frac3Check);
  assert.equal(frac3Check.status, 'INCOERENZA');
  assert.equal(frac3Check.blocking, false);
  assert.match(frac3Check.message, /44\.5 °C/);
  assert.equal(report.canDeliver, true);

  const tempRow = evaluateSection11MatrixRow(data, getRowByComponent('Temperature'));
  assert.equal(tempRow.status, 'INCOERENZA');
  assert.equal(tempRow.primaryIssue?.code, 'COERENZA-ACS-FRAC3');

  const deadLegRow = evaluateSection11MatrixRow(data, getRowByComponent('Rami morti e linee a limitato utilizzo'));
  assert.equal(deadLegRow.status, 'INCOERENZA');

  // Also test trigger via Sez. 8.6 return temperature < 50 °C
  const dataRic = createDemoChecklistData();
  dataRic.ricircoloNonPresente = false;
  dataRic.ricircoloRows = [
    {
      id: 'ric-test',
      colonnaMontante: 'Colonna B',
      tempMandata: '58',
      tempRitorno: '46',
      deltaMandataRitorno: '12',
      esito: 'CRITICO_LT_50'
    }
  ];
  dataRic.frAnswers['FR.AC.3'] = { risposta: 'SI', note: '' };
  const ricReport = evaluateCrossConsistencyChecks(dataRic);
  assert.equal(ricReport.checks.find((c) => c.code === 'COERENZA-ACS-FRAC3')?.status, 'INCOERENZA');
});

test('ACS temperature < 50 °C with FR.AC.6 = SI triggers BLOCCO consegna', () => {
  const data = createDemoChecklistData();
  data.temperatureRows[0] = {
    ...data.temperatureRows[0],
    puntoControllo: 'Doccia Piano 2',
    tempAcs: '43'
  };
  data.frAnswers['FR.AC.6'] = { risposta: 'SI', note: '' };

  const report = evaluateCrossConsistencyChecks(data);
  const frac6Check = report.checks.find((c) => c.code === 'COERENZA-ACS-FRAC6');
  assert.ok(frac6Check);
  assert.equal(frac6Check.status, 'BLOCCO');
  assert.equal(frac6Check.blocking, true);
  assert.equal(report.canDeliver, false);

  const tempRow = evaluateSection11MatrixRow(data, getRowByComponent('Temperature'));
  assert.equal(tempRow.status, 'BLOCCO');
});

test('ACS temperature < 50 °C with Sez. 7 B6 = SI triggers BLOCCO consegna', () => {
  const data = createDemoChecklistData();
  data.temperatureRows[0] = { ...data.temperatureRows[0], puntoControllo: 'Lavabo Camera 1', tempAcs: '47' };
  data.sez7Answers['B6'] = { ...data.sez7Answers['B6'], risposta: 'SI' };

  const report = evaluateCrossConsistencyChecks(data);
  const b6Check = report.checks.find((c) => c.code === 'COERENZA-ACS-SEZ7');
  assert.ok(b6Check);
  assert.equal(b6Check.status, 'BLOCCO');
  assert.equal(report.canDeliver, false);
});

test('AFS temperature > 20 °C with FR.AF.5 = SI triggers BLOCCO consegna', () => {
  const data = createDemoChecklistData();
  data.temperatureRows[0] = { ...data.temperatureRows[0], puntoControllo: 'Lavabo Camera 1', tempAfs: '23.5' };
  data.frAnswers['FR.AF.5'] = { risposta: 'SI', note: '' };

  const report = evaluateCrossConsistencyChecks(data);
  const afsCheck = report.checks.find((c) => c.code === 'COERENZA-AFS-FRAF5');
  assert.ok(afsCheck);
  assert.equal(afsCheck.status, 'BLOCCO');
  assert.equal(report.canDeliver, false);
});

test('Accumulo bottom temperature < 60 °C (Sez. 8.7) with FR.AC.7 = SI triggers BLOCCO', () => {
  const data = createDemoChecklistData();
  data.altreMisureNonPresente = false;
  data.altreMisureRows = [
    {
      grandezza: 'Temperatura al fondo dell’accumulo ACS',
      valoreRilevato: '54',
      puntoNote: 'Bollitore 1'
    }
  ];
  data.frAnswers['FR.AC.7'] = { risposta: 'SI', note: '' };

  const report = evaluateCrossConsistencyChecks(data);
  const accCheck = report.checks.find((c) => c.code === 'COERENZA-ACCUMULO-FRAC7');
  assert.ok(accCheck);
  assert.equal(accCheck.status, 'BLOCCO');
  assert.equal(report.canDeliver, false);

  const accRow = evaluateSection11MatrixRow(data, getRowByComponent('Accumuli ACS'));
  assert.equal(accRow.status, 'BLOCCO');
});

test('Dead leg in Sez. 8.5 with FR.AC.3 = SI triggers BLOCCO', () => {
  const data = createDemoChecklistData();
  data.ramiMortiRows = [
    {
      id: 'rm-1',
      ubicazione: 'Ala dismessa',
      linea: 'ACS',
      condizione: 'ramo_morto',
      intercettabileMonte: 'SI'
    }
  ];
  data.frAnswers['FR.AC.3'] = { risposta: 'SI', note: '' };

  const report = evaluateCrossConsistencyChecks(data);
  const rmCheck = report.checks.find((c) => c.code === 'COERENZA-RAMI-MORTI');
  assert.ok(rmCheck);
  assert.equal(rmCheck.status, 'BLOCCO');
  assert.equal(report.canDeliver, false);
});

test('Absent Torri evaporative in Sez. 3 with active FR.TC.1 = SI triggers BLOCCO', () => {
  const data = createDemoChecklistData();
  data.coolingTowers.presente = 'NO';
  data.frAnswers['FR.TC.1'] = { risposta: 'SI', note: '' };

  const report = evaluateCrossConsistencyChecks(data);
  const tcCheck = report.checks.find((c) => c.code === 'COERENZA-IMPIANTI-ASSENTI');
  assert.ok(tcCheck);
  assert.equal(tcCheck.status, 'BLOCCO');
  assert.equal(report.canDeliver, false);

  const tcRow = evaluateSection11MatrixRow(data, getRowByComponent('Torri evaporative'));
  assert.equal(tcRow.status, 'BLOCCO');
});

test('Classe A associated with civilian TABELLA_6 triggers INCOERENZA', () => {
  const data = createDemoChecklistData();
  data.structure.classePriorita = 'CLASSE_A';
  data.structure.tabellaRiferimento = 'TABELLA_6';

  const report = evaluateCrossConsistencyChecks(data);
  const tabCheck = report.checks.find((c) => c.code === 'COERENZA-CLASSE-TABELLA');
  assert.ok(tabCheck);
  assert.equal(tabCheck.status, 'INCOERENZA');
  assert.equal(tabCheck.blocking, false);
});

test('Legionella superamento in Sez. 8.8 without selected corrective actions triggers INCOERENZA', () => {
  const data = createDemoChecklistData();
  data.selectedCorrectiveActions = [];
  data.legionellaRows = [
    {
      id: 'leg-super',
      puntoPrelievo: 'P1 · Doccia Reparto 1',
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '46',
      configurazione: 'con_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '2500',
      limiteRiferimento: '100',
      esitoConformita: 'superamento'
    }
  ];

  const report = evaluateCrossConsistencyChecks(data);
  const legCheck = report.checks.find((c) => c.code === 'COERENZA-SUPERAMENTO-AZIONI');
  assert.ok(legCheck);
  assert.equal(legCheck.status, 'INCOERENZA');
});

test('I collegamenti agli accumuli includono tutte le misure fuori soglia e solo le risposte coinvolte', () => {
  const data = createInitialChecklistData();
  const grandezza = 'Temperatura al fondo dell’accumulo ACS';
  data.altreMisureRows = [
    { grandezza, valoreRilevato: '54', puntoNote: 'Bollitore A' },
    { grandezza, valoreRilevato: '65', puntoNote: 'Bollitore B' },
    { grandezza, valoreRilevato: '55', puntoNote: 'Bollitore C' }
  ];
  data.frAnswers['FR.AC.7'] = { risposta: 'SI', note: '' };
  data.sez7Answers['B5'] = { ...data.sez7Answers['B5'], risposta: 'SI' };

  const report = evaluateCrossConsistencyChecks(data);
  const check = report.checks.find(c => c.code === 'COERENZA-ACCUMULO-FRAC7');
  assert.equal(check?.status, 'BLOCCO');
  assert.deepEqual(check?.reviewTargets?.map(target => target.targetId), [
    'fr-FR.AC.7', 'sez7-B5', 'cross-accumulo-0', 'cross-accumulo-2'
  ]);

  const row = evaluateSection11MatrixRow(data, getRowByComponent('Accumuli ACS'));
  assert.deepEqual(row.reviewTargets, check?.reviewTargets);
});

test('Le discordanze nella tabella indicano lo stato di fatto e le domande FR interessate', () => {
  const data = createInitialChecklistData();
  const row = getRowByComponent('Accumuli ACS');
  data.frAnswers[row.frCodes[0]] = { risposta: 'NO', note: 'Rilievo sintetico' };

  const result = evaluateSection11MatrixRow(data, row);
  assert.equal(result.status, 'DISCORDANZA');
  assert.ok(result.reviewTargets?.some(target => target.targetId.startsWith('cross-stato-')));
  assert.ok(result.reviewTargets?.some(target => target.targetId === `fr-${row.frCodes[0]}`));
});

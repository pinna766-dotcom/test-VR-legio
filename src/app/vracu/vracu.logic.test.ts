import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePlantRisk,
  calculateIstisanRisk,
  checkAccessibilityDependencyWarnings,
  validateSurveyState,
  syncPlantPresence,
  createDemoChecklistData,
  createInitialChecklistData
} from './vracu.logic';
import { FrItemState } from './vracu.types';

test('calculatePlantRisk for Cold Water (FR_AF) thresholds', () => {
  // Up to 1 NO => VERDE (1 / 3 verde)
  const answersVerde: Record<string, FrItemState> = {
    'FR.AF.1': { risposta: 'NO', note: 'test' },
    'FR.AF.2': { risposta: 'SI', note: '' },
    'FR.AF.3': { risposta: 'SI', note: '' },
    'FR.AF.4': { risposta: 'SI', note: '' },
    'FR.AF.5': { risposta: 'SI', note: '' },
    'FR.AF.6': { risposta: 'SI', note: '' }
  };
  const evalVerde = calculatePlantRisk('FR_AF', answersVerde);
  assert.equal(evalVerde.level, 'VERDE');
  assert.equal(evalVerde.levelLabel, '1 / 3 verde');
  assert.equal(evalVerde.noCount, 1);
  assert.deepEqual(evalVerde.noCodes, ['FR.AF.1']);

  // 2 to 4 NO => GIALLO (2 / 3 giallo)
  const answersGiallo: Record<string, FrItemState> = {
    'FR.AF.1': { risposta: 'NO', note: 'test' },
    'FR.AF.2': { risposta: 'NO', note: 'test' },
    'FR.AF.3': { risposta: 'SI', note: '' },
    'FR.AF.4': { risposta: 'SI', note: '' },
    'FR.AF.5': { risposta: 'SI', note: '' },
    'FR.AF.6': { risposta: 'SI', note: '' }
  };
  const evalGiallo = calculatePlantRisk('FR_AF', answersGiallo);
  assert.equal(evalGiallo.level, 'GIALLO');
  assert.equal(evalGiallo.levelLabel, '2 / 3 giallo');
  assert.equal(evalGiallo.noCount, 2);

  // 5 or more NO => ROSSO (3 / 3 rosso)
  const answersRosso: Record<string, FrItemState> = {
    'FR.AF.1': { risposta: 'NO', note: 'test' },
    'FR.AF.2': { risposta: 'NO', note: 'test' },
    'FR.AF.3': { risposta: 'NO', note: 'test' },
    'FR.AF.4': { risposta: 'NO', note: 'test' },
    'FR.AF.5': { risposta: 'NO', note: 'test' },
    'FR.AF.6': { risposta: 'SI', note: '' }
  };
  const evalRosso = calculatePlantRisk('FR_AF', answersRosso);
  assert.equal(evalRosso.level, 'ROSSO');
  assert.equal(evalRosso.levelLabel, '3 / 3 rosso');
  assert.equal(evalRosso.noCount, 5);
});

test('calculatePlantRisk for Cooling Towers (FR_TC) thresholds', () => {
  // If plant not present
  const evalNotPresent = calculatePlantRisk('FR_TC', {}, false);
  assert.equal(evalNotPresent.level, 'NON_PRESENTE');

  // If present: up to 1 NO = verde, 2 NO = giallo, 3 NO = rosso
  const answers1: Record<string, FrItemState> = {
    'FR.TC.1': { risposta: 'NO', note: 'test' },
    'FR.TC.2': { risposta: 'SI', note: '' },
    'FR.TC.3': { risposta: 'SI', note: '' }
  };
  assert.equal(calculatePlantRisk('FR_TC', answers1, true).level, 'VERDE');

  const answers2: Record<string, FrItemState> = {
    'FR.TC.1': { risposta: 'NO', note: 'test' },
    'FR.TC.2': { risposta: 'NO', note: 'test' },
    'FR.TC.3': { risposta: 'SI', note: '' }
  };
  assert.equal(calculatePlantRisk('FR_TC', answers2, true).level, 'GIALLO');

  const answers3: Record<string, FrItemState> = {
    'FR.TC.1': { risposta: 'NO', note: 'test' },
    'FR.TC.2': { risposta: 'NO', note: 'test' },
    'FR.TC.3': { risposta: 'NO', note: 'test' }
  };
  assert.equal(calculatePlantRisk('FR_TC', answers3, true).level, 'ROSSO');
});

test('checkAccessibilityDependencyWarnings catches B4=NO with B5=SI', () => {
  const issues = checkAccessibilityDependencyWarnings({
    B4: { risposta: 'NO' },
    B5: { risposta: 'SI' }
  });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].code, 'B5');
  assert.equal(issues[0].severity, 'ERROR');
});

test('validateSurveyState with initial blank data flags missing answers', () => {
  const blankData = createInitialChecklistData();
  const issues = validateSurveyState(blankData);
  assert.ok(issues.length > 0);
  const unansweredFr = issues.filter((i) => i.section === 'Sezione 5' && i.message.includes('Casella lasciata in bianco'));
  assert.equal(unansweredFr.length, 23); // All 23 FR items
});

test('validateSurveyState on demo data produces 0 errors', () => {
  const demoData = createDemoChecklistData();
  const issues = validateSurveyState(demoData);
  const errors = issues.filter((i) => i.severity === 'ERROR');
  assert.equal(errors.length, 0);
});

test('syncPlantPresence synchronizes plant absence, FR answers, and Sez 9 component', () => {
  const initial = createInitialChecklistData();
  const updated = syncPlantPresence(initial, 'torri', false);
  assert.equal(updated.coolingTowers.presente, 'NO');
  assert.equal(updated.frAnswers['FR.TC.1'].risposta, 'NA');
  assert.equal(updated.frAnswers['FR.TC.2'].risposta, 'NA');
  assert.equal(updated.frAnswers['FR.TC.3'].risposta, 'NA');
  assert.equal(updated.sez9Components['torri_evaporative']?.esito, 'non_presente');

  const issues = validateSurveyState(updated);
  // FR.TC items should NOT have "Casella lasciata in bianco" errors because they are marked NA
  const tcMissing = issues.filter((i) => i.code?.startsWith('FR.TC') && i.message.includes('Casella lasciata in bianco'));
  assert.equal(tcMissing.length, 0);
});

test('validateSurveyState attaches targetId and sectionId to issues for UI navigation', () => {
  const initial = createInitialChecklistData();
  const issues = validateSurveyState(initial);
  assert.ok(issues.length > 0);
  for (const issue of issues) {
    if (issue.section === 'Sezione 5' && issue.code) {
      assert.equal(issue.targetId, `fr-${issue.code}`);
      assert.equal(issue.sectionId, 'sec-5');
    }
  }
});

test('hotWater contains portataBollitori and Section 8 has non-present toggles', () => {
  const initial = createInitialChecklistData();
  assert.equal(initial.hotWater.portataBollitori, '');
  assert.equal(initial.ricircoloNonPresente, false);
  assert.equal(initial.altreMisureNonPresente, false);

  const demo = createDemoChecklistData();
  assert.equal(demo.hotWater.portataBollitori, '45 l/min');
  assert.equal(demo.ricircoloNonPresente, false);
  assert.equal(demo.altreMisureNonPresente, false);
});

test('calculateIstisanRisk evaluates risk matrix and hazard vectors correctly', () => {
  const demo = createDemoChecklistData();
  const assessment = calculateIstisanRisk(demo);

  // RSA has nosocomiale tipologia and utenza fragile -> G = 5
  assert.equal(assessment.gravitaCalcolata, 5);
  assert.equal(assessment.gravitaEffettiva, 5);
  assert.ok(assessment.probabilitaCalcolata >= 1 && assessment.probabilitaCalcolata <= 5);
  assert.ok(assessment.punteggioRischio >= 1 && assessment.punteggioRischio <= 25);
  assert.ok(['BASSO', 'MEDIO', 'ALTO'].includes(assessment.livelloRischio));
  assert.equal(assessment.pericoli.length, 4);
  assert.ok(assessment.azioniPrescritte.length > 0);

  // Test high-risk scenario
  const highRisk = createDemoChecklistData();
  highRisk.frAnswers['FR.AF.2'] = { risposta: 'NO', note: 'Rami morti diffusi' };
  highRisk.frAnswers['FR.AC.3'] = { risposta: 'NO', note: 'Rami morti ACS' };
  highRisk.frAnswers['FR.AC.6'] = { risposta: 'NO', note: 'ACS a 38 °C terminali' };
  highRisk.frAnswers['FR.AC.7'] = { risposta: 'NO', note: 'Accumulo ACS a 44 °C' };
  highRisk.frAnswers['FR.AF.5'] = { risposta: 'NO', note: 'AFS a 27 °C' };
  highRisk.structure.registroIgiene = 'NO';
  highRisk.sez7Answers['F2'] = { risposta: 'NO', rilievoStatoDiFatto: 'Nessun registro' };

  const highEval = calculateIstisanRisk(highRisk);
  assert.equal(highEval.gravitaCalcolata, 5);
  assert.ok(highEval.probabilitaCalcolata >= 3);
  assert.ok(highEval.punteggioRischio >= 13);
  assert.equal(highEval.livelloRischio, 'ALTO');
  assert.ok(highEval.azioniPrescritte.some(a => a.toLowerCase().includes('sanificazione')));

  // Test technician override
  highRisk.istisanOverride = {
    attivaOverride: true,
    probabilita: 2,
    gravita: 3,
    motivo: 'Filtri antibatterici assoluti già installati su tutti i terminali della struttura.'
  };
  const overrideEval = calculateIstisanRisk(highRisk);
  assert.equal(overrideEval.hasOverride, true);
  assert.equal(overrideEval.probabilitaEffettiva, 2);
  assert.equal(overrideEval.gravitaEffettiva, 3);
  assert.equal(overrideEval.punteggioRischio, 6);
  assert.equal(overrideEval.livelloRischio, 'BASSO');
});



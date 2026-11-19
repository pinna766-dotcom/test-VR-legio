import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySection8AutoRules,
  applyTmvCorrelationToThreeStageNodes,
  areAlertThresholdsDefault,
  buildRecommendedCorrectiveActions,
  calculateDisinfectionKinetics,
  calculateIstisanRisk,
  calculateLotPrevalence,
  calculatePlantRisk,
  calculateSamplingPointsPlan,
  checkAccessibilityDependencyWarnings,
  createBlankResetChecklistData,
  createDefaultThreeStageNodes,
  createDemoChecklistData,
  createInitialChecklistData,
  evaluateSampleConformity,
  evaluateTmvMaintenance,
  formatLegionellaLimitLabel,
  getDefaultLegionellaLimit,
  getRecommendedCorrectiveActionIds,
  getThreeStageRiskLevel,
  recalculateSurveyForAlertThresholds,
  recalculateThreeStageNode,
  sanitizeAlertThresholds,
  syncPlantPresence,
  syncRecommendedPointsToSection88,
  toggleCorrectiveActionInList,
  validateSurveyState
} from './vracu.logic';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { buildWordReportModel } from './vracu.word-model';
import { generateStandaloneHtml } from './vracu.html-export';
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
  const unansweredFr = issues.filter(
    (i) => i.section === 'Sezione 5' && i.message.includes('Non verificato')
  );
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

test('3-Stage PSA Risk Matrix locks G0 across all stages and reduces P monotonically by integer C', () => {
  // User-specified RSA case: P0=4, G0=5, C=3 => R0=20 (ALTO), P_res=2 => R_res=10 (MEDIO), P_post=1 => R_post=5 (BASSO)
  const rsaCase = recalculateThreeStageNode({
    nodoId: 'rsa-test',
    nomeNodo: 'Nodo Test RSA',
    descrizionePericolo: 'Test',
    probabilitaIniziale: 4,
    gravitaIniziale: 5,
    rischioIniziale: 0,
    livelloIniziale: 'BASSO',
    misuraControllo: 'Barriere convalidate',
    efficaciaControlloC: 3,
    rischioResiduo: 0,
    livelloResiduo: 'BASSO',
    azioneMiglioramento: 'Mantenimento',
    rischioPostIntervento: 0,
    livelloPostIntervento: 'BASSO'
  });

  assert.equal(rsaCase.gravitaIniziale, 5);
  assert.equal(rsaCase.rischioIniziale, 20);
  assert.equal(rsaCase.livelloIniziale, 'ALTO');
  assert.equal(rsaCase.probabilitaResidua, 2);
  assert.equal(rsaCase.rischioResiduo, 10);
  assert.equal(rsaCase.livelloResiduo, 'MEDIO');
  assert.equal(rsaCase.probabilitaPostIntervento, 1);
  assert.equal(rsaCase.rischioPostIntervento, 5);
  assert.equal(rsaCase.livelloPostIntervento, 'BASSO');

  // C=1 (no barrier reduction) with high P0=5, G0=5 => R0=25, R_res=25 (ALTO), P_post=4 => R_post=20 (ALTO)
  const weakBarrier = recalculateThreeStageNode({ ...rsaCase, probabilitaIniziale: 5, efficaciaControlloC: 1 });
  assert.equal(weakBarrier.probabilitaResidua, 5);
  assert.equal(weakBarrier.rischioResiduo, 25);
  assert.equal(weakBarrier.livelloResiduo, 'ALTO');
  assert.equal(weakBarrier.probabilitaPostIntervento, 4);
  assert.equal(weakBarrier.rischioPostIntervento, 20);
  assert.equal(weakBarrier.livelloPostIntervento, 'ALTO');

  // C=2 reduces P by 1, clamped at min 1
  const c2Case = recalculateThreeStageNode({ ...rsaCase, probabilitaIniziale: 1, gravitaIniziale: 4, efficaciaControlloC: 2 });
  assert.equal(c2Case.probabilitaResidua, 1);
  assert.equal(c2Case.rischioResiduo, 4);
  assert.equal(c2Case.probabilitaPostIntervento, 1);
  assert.equal(c2Case.rischioPostIntervento, 4);

  // Exact 5x5 band boundaries
  assert.equal(getThreeStageRiskLevel(6), 'BASSO');
  assert.equal(getThreeStageRiskLevel(7), 'MEDIO');
  assert.equal(getThreeStageRiskLevel(12), 'MEDIO');
  assert.equal(getThreeStageRiskLevel(13), 'ALTO');

  // All default nodes must satisfy formula invariants (every stage is integer P x locked G0)
  for (const node of createDefaultThreeStageNodes()) {
    const expectedR0 = node.probabilitaIniziale * node.gravitaIniziale;
    const deltaP = node.efficaciaControlloC === 3 ? 2 : node.efficaciaControlloC === 2 ? 1 : 0;
    const expectedPRes = Math.max(1, node.probabilitaIniziale - deltaP);
    const expectedPPost = Math.max(1, expectedPRes - 1);
    assert.equal(node.rischioIniziale, expectedR0);
    assert.equal(node.probabilitaResidua, expectedPRes);
    assert.equal(node.rischioResiduo, expectedPRes * node.gravitaIniziale);
    assert.equal(node.probabilitaPostIntervento, expectedPPost);
    assert.equal(node.rischioPostIntervento, expectedPPost * node.gravitaIniziale);
  }
});

test('calculatePlantRisk handles all-NA and partial non-verificato states cleanly', () => {
  const allNaAf: Record<string, FrItemState> = {};
  for (let i = 1; i <= 6; i++) {
    allNaAf[`FR.AF.${i}`] = { risposta: 'NA', note: 'Motivato' };
  }
  const naEval = calculatePlantRisk('FR_AF', allNaAf, true);
  assert.equal(naEval.level, 'NON_PRESENTE');
  assert.match(naEval.levelLabel, /Non applicabile/i);

  const blankEval = calculatePlantRisk('FR_AC', {}, true);
  assert.equal(blankEval.level, 'NON_VALUTABILE');
  assert.match(blankEval.levelLabel, /Non verificato/i);
});

test('getDefaultLegionellaLimit & calculateLotPrevalence handle LIMITE_100_UFCL and large lots (>100 samples)', () => {
  assert.equal(getDefaultLegionellaLimit('LIMITE_100_UFCL', 'NO'), '< 100 UFC/L');
  assert.equal(getDefaultLegionellaLimit('TABELLA_6', 'SI'), '< 100 UFC/L');

  // Zero-tolerance check on 150 samples with 1 positive: percentage ~0.7% < 20%, yet MUST trigger sogliaSuperata
  const bigLot = Array.from({ length: 150 }, (_, idx) => ({
    id: `row-${idx}`,
    puntoPrelievo: `Punto ${idx}`,
    circuito: 'ACS' as const,
    tipologiaPrelievo: 'dopo_scorrimento' as const,
    tempPrelievo: '50',
    configurazione: 'con_terminale' as const,
    parametroRicercato: 'legionella_spp' as const,
    valoreRilevato: idx === 0 ? '250 UFC/L' : '< 100 UFC/L',
    limiteRiferimento: '< 100 UFC/L',
    esitoConformita: (idx === 0 ? 'superamento' : 'conforme') as 'superamento' | 'conforme'
  }));
  const prev = calculateLotPrevalence(bigLot, 'LIMITE_100_UFCL', 'A');
  assert.equal(prev.totaleCampioni, 150);
  assert.equal(prev.positiviConta, 1);
  assert.equal(prev.sogliaSuperata, true);
});

test('evaluateSampleConformity parses Lead units, word-boundary n.d., indeterminato, and limits', () => {
  assert.equal(evaluateSampleConformity('12,5 µg/L', '10 µg/L', true), 'superamento');
  assert.equal(evaluateSampleConformity('6,0 µg/L', '5 µg/L', true), 'superamento');
  assert.equal(evaluateSampleConformity('3,2 µg/L', '10 µg/L', true), 'conforme');
  assert.equal(evaluateSampleConformity('n.d.', '10 µg/L', true), 'conforme');
  assert.equal(evaluateSampleConformity('indeterminato', '10 µg/L', true), '');
  assert.equal(evaluateSampleConformity('non determinabile', '< 100 UFC/L', false), 'in_attesa');
  assert.equal(evaluateSampleConformity('presente (colonie)', '< 1000 UFC/L', false), 'superamento');
});

test('calculateIstisanRisk integrates Lead, Section 8 temperatures/kinetics/Legionella, and marks unverified surveys preliminary', () => {
  const initial = createInitialChecklistData();
  const initialIstisan = calculateIstisanRisk(initial);
  assert.equal(initialIstisan.isPreliminare, true);
  assert.match(initialIstisan.livelloLabel, /Stima Preliminare/);

  // Lead superamento with units raises chemical hazard score >= 4
  const leadTest = createDemoChecklistData();
  leadTest.leadRows = [
    {
      id: 'pb-1',
      puntoPrelievo: 'Rubinetto mensa',
      circuito: 'AFS',
      tempoRistagnoOre: '8h',
      valoreRilevatoUgL: '14,2 µg/L',
      limiteUgL: '10 µg/L',
      esitoConformita: 'superamento',
      noteAzioni: ''
    }
  ];
  const leadEval = calculateIstisanRisk(leadTest);
  const chemVector = leadEval.pericoli.find((p) => p.id === 'chimico');
  assert.ok(chemVector && chemVector.score >= 4);

  // Legionella high count raises microbiological vector to 5
  const legTest = createDemoChecklistData();
  legTest.legionellaRows = [
    {
      id: 'leg-hi',
      puntoPrelievo: 'Doccia Degenza 3',
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '42',
      configurazione: 'con_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '12000 UFC/L',
      limiteRiferimento: '< 1000 UFC/L',
      esitoConformita: 'superamento'
    }
  ];
  const legEval = calculateIstisanRisk(legTest);
  const microVector = legEval.pericoli.find((p) => p.id === 'microbiologico');
  assert.equal(microVector?.score, 5);
});

test('calculateDisinfectionKinetics preserves blank state and validates cloro_gas and perossido_argento', () => {
  const blankKinetics = calculateDisinfectionKinetics({
    agenteDisinfettante: '',
    concentrazioneResiduo: 0,
    tempoContattoMinuti: 0,
    phRilevato: 7.2,
    temperaturaAcqua: 20,
    prodottoCt: 0,
    frazioneAcidoIpoclorosoPercentuale: 0,
    condizioneInefficaciaRilevata: false,
    motivazioneInefficacia: '',
    raccomandazioneAzione: '',
    includiNelReport: false
  });
  assert.equal(blankKinetics.agenteDisinfettante, '');
  assert.equal(blankKinetics.condizioneInefficaciaRilevata, false);

  const highPhChlorineGas = calculateDisinfectionKinetics({
    agenteDisinfettante: 'cloro_gas',
    concentrazioneResiduo: 0.3,
    tempoContattoMinuti: 10,
    phRilevato: 8.2,
    temperaturaAcqua: 25,
    prodottoCt: 0,
    frazioneAcidoIpoclorosoPercentuale: 0,
    condizioneInefficaciaRilevata: false,
    motivazioneInefficacia: '',
    raccomandazioneAzione: '',
    includiNelReport: true
  });
  assert.equal(highPhChlorineGas.condizioneInefficaciaRilevata, true);
  assert.match(highPhChlorineGas.motivazioneInefficacia, /HClO/i);

  const lowPeroxide = calculateDisinfectionKinetics({
    agenteDisinfettante: 'perossido_argento',
    concentrazioneResiduo: 4,
    tempoContattoMinuti: 30,
    phRilevato: 7.4,
    temperaturaAcqua: 20,
    prodottoCt: 0,
    frazioneAcidoIpoclorosoPercentuale: 0,
    condizioneInefficaciaRilevata: false,
    motivazioneInefficacia: '',
    raccomandazioneAzione: '',
    includiNelReport: true
  });
  assert.equal(lowPeroxide.condizioneInefficaciaRilevata, true);

  const reset = createBlankResetChecklistData();
  assert.equal(reset.disinfectionKinetics?.agenteDisinfettante, '');
  assert.equal(reset.threeStageRiskNodes?.length, 6);
  assert.deepEqual(reset.selectedCorrectiveActions, []);
});

test('Selectable corrective actions drive Word model Cap 9/10 and HTML export strictly', () => {
  const initial = createInitialChecklistData();
  assert.deepEqual(initial.selectedCorrectiveActions, []);

  // No corrective actions selected -> Cap 9.1 has 0 rows (no auto-injected fallback actions)
  const emptyWord = buildWordReportModel(initial);
  assert.equal(emptyWord.cap9.misureCorrettive.length, 0);
  assert.match(emptyWord.cap10.criticitaInterventiPrioritari, /Nessuna azione correttiva selezionata/i);

  const af = calculatePlantRisk('FR_AF', initial.frAnswers, true);
  const ac = calculatePlantRisk('FR_AC', initial.frAnswers, true);
  const tc = calculatePlantRisk('FR_TC', initial.frAnswers, false);
  const ia = calculatePlantRisk('FR_IA', initial.frAnswers, false);
  const al = calculatePlantRisk('FR_ALTRI', initial.frAnswers, false);

  const emptyHtml = generateStandaloneHtml(initial, af, ac, tc, ia, al, []);
  assert.match(emptyHtml, /AZIONI CORRETTIVE SELEZIONATE PER IL PIANO D'INTERVENTO \(0\)/);
  assert.ok(!emptyHtml.includes('AC-AFS-04'));

  // Recommendations detect dead leg in Demo RSA
  const demo = createDemoChecklistData();
  const recIds = getRecommendedCorrectiveActionIds(demo);
  assert.ok(recIds.includes('AC-ACS-02'));
  assert.ok((demo.selectedCorrectiveActions || []).some((a) => a.id === 'AC-ACS-02'));
  assert.ok(buildRecommendedCorrectiveActions(demo).length >= 1);

  // Explicit toggle & custom action appear ONLY when selected
  const itemA = CORRECTIVE_ACTIONS_CATALOG.find((c) => c.id === 'AC-ACS-02')!;
  const itemB = CORRECTIVE_ACTIONS_CATALOG.find((c) => c.id === 'AC-TERM-01')!;
  const itemUnselected = CORRECTIVE_ACTIONS_CATALOG.find((c) => c.id === 'AC-AFS-04')!;

  let selected = toggleCorrectiveActionInList([], itemA, initial);
  selected = toggleCorrectiveActionInList(selected, itemB, initial);
  assert.equal(selected.length, 2);

  selected = [
    ...selected,
    {
      id: 'AC-CUST-99',
      category: 'custom',
      title: 'Sostituzione collettore Piano Interrato',
      description: 'Intervento urgente su valvola principale',
      priorita: 'Alta / Urgente',
      responsabile: 'Ing. Bianchi',
      scadenza: 'Entro 15 giorni',
      evidenzaChiusura: 'Verbale collaudo',
      isCustom: true
    }
  ];

  const customizedSurvey = {
    ...initial,
    selectedCorrectiveActions: selected
  };

  const wordWith3 = buildWordReportModel(customizedSurvey);
  assert.equal(wordWith3.cap9.misureCorrettive.length, 3);
  assert.deepEqual(
    wordWith3.cap9.misureCorrettive.map((r) => r.id),
    ['AC-ACS-02', 'AC-TERM-01', 'AC-CUST-99']
  );
  assert.ok(wordWith3.cap10.criticitaInterventiPrioritari.includes('AC-CUST-99'));
  assert.ok(!wordWith3.cap9.misureCorrettive.some((r) => r.id === itemUnselected.id));

  const htmlWith3 = generateStandaloneHtml(customizedSurvey, af, ac, tc, ia, al, []);
  assert.match(htmlWith3, /AZIONI CORRETTIVE SELEZIONATE PER IL PIANO D'INTERVENTO \(3\)/);
  assert.ok(htmlWith3.includes('Sostituzione collettore Piano Interrato'));
  assert.ok(htmlWith3.includes('AC-TERM-01'));
  assert.ok(!htmlWith3.includes('AC-AFS-04'));

  // Deselect itemA -> only 2 remain
  customizedSurvey.selectedCorrectiveActions = toggleCorrectiveActionInList(
    customizedSurvey.selectedCorrectiveActions,
    itemA,
    initial
  );
  const wordAfterUncheck = buildWordReportModel(customizedSurvey);
  assert.equal(wordAfterUncheck.cap9.misureCorrettive.length, 2);
  assert.ok(!wordAfterUncheck.cap9.misureCorrettive.some((r) => r.id === 'AC-ACS-02'));
});

test('sanitizeAlertThresholds clamps bounds, preserves defaults, and tracks custom state', () => {
  assert.equal(areAlertThresholdsDefault(DEFAULT_ALERT_THRESHOLDS), true);

  const clamped = sanitizeAlertThresholds({
    acsErogazioneMinC: 99,
    acsRicircoloMinC: 10,
    acsAccumuloMinC: 120,
    afsMaxC: -5,
    legionellaOrdinarioUfcL: 500,
    legionellaCriticoUfcL: 0
  });
  assert.equal(clamped.acsErogazioneMinC, 85);
  assert.equal(clamped.acsRicircoloMinC, 25);
  assert.equal(clamped.acsAccumuloMinC, 95);
  assert.equal(clamped.afsMaxC, 5);
  assert.equal(clamped.legionellaOrdinarioUfcL, 500);
  assert.equal(clamped.legionellaCriticoUfcL, DEFAULT_ALERT_THRESHOLDS.legionellaCriticoUfcL);
  assert.equal(areAlertThresholdsDefault(clamped), false);
  assert.equal(formatLegionellaLimitLabel(500), '< 500 UFC/L');
});

test('Custom temperature & Legionella thresholds drive Section 8 auto-rules, conformity, diagnostics, and recalculation', () => {
  const customThresholds = sanitizeAlertThresholds({
    acsErogazioneMinC: 55,
    acsRicircoloMinC: 54,
    acsAccumuloMinC: 62,
    afsMaxC: 18,
    legionellaOrdinarioUfcL: 500,
    legionellaCriticoUfcL: 50
  });

  // Dynamic default Legionella limits reflect custom thresholds
  assert.equal(getDefaultLegionellaLimit('TABELLA_6', 'NO', customThresholds), '< 500 UFC/L');
  assert.equal(getDefaultLegionellaLimit('TABELLA_11', 'SI', customThresholds), '< 50 UFC/L');

  // Evaluate sample conformity with custom limit and fallback threshold
  assert.equal(evaluateSampleConformity('650 UFC/L', '< 500 UFC/L', false, customThresholds), 'superamento');
  assert.equal(evaluateSampleConformity('300 UFC/L', '< 500 UFC/L', false, customThresholds), 'conforme');
  assert.equal(evaluateSampleConformity('80 UFC/L', '', false, customThresholds), 'conforme');

  // Build survey with ACS=52°C, AFS=19°C, Ricircolo=52°C, Legionella=650 UFC/L
  // Under LG 2015 defaults (50 / 20 / 1000) these are compliant; under customThresholds they trigger alerts!
  const survey = createDemoChecklistData();
  survey.structure.tabellaRiferimento = 'TABELLA_6';
  survey.structure.repartiCriticiPartoAcqua = 'NO';
  survey.temperatureRows = [
    {
      id: 't-custom-1',
      puntoControllo: 'Degenza Camera 10',
      tempAcs: '52.0',
      tempAfs: '19.0',
      tempoScorrimento: '40 sec',
      oraRilievo: '10:00',
      acsConforme: true,
      afsConforme: true
    }
  ];
  survey.ricircoloNonPresente = false;
  survey.ricircoloRows = [
    {
      id: 'rec-custom-1',
      colonnaMontante: 'Colonna Est',
      tempMandata: '58',
      tempRitorno: '52.0',
      deltaMandataRitorno: '6.0',
      esito: 'CONFORME_GE_50'
    }
  ];
  survey.legionellaRows = [
    {
      id: 'leg-custom-1',
      puntoPrelievo: 'Lavabo Camera 10',
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '52',
      configurazione: 'con_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '650 UFC/L',
      limiteRiferimento: '< 1000 UFC/L',
      esitoConformita: 'conforme'
    }
  ];

  // Recalculate against customThresholds
  const { updatedData: recalc } = recalculateSurveyForAlertThresholds(survey, customThresholds, {
    syncLegionellaRowLimits: true
  });

  assert.equal(recalc.temperatureRows[0].acsConforme, false);
  assert.equal(recalc.temperatureRows[0].afsConforme, false);
  assert.equal(recalc.ricircoloRows[0].esito, 'CRITICO_LT_50');
  assert.equal(recalc.sez7Answers['B6']?.risposta, 'NO');
  assert.equal(recalc.sez7Answers['B8']?.risposta, 'NO');
  assert.equal(recalc.frAnswers['FR.AC.6']?.risposta, 'NO');
  assert.equal(recalc.frAnswers['FR.AF.5']?.risposta, 'NO');
  assert.match(recalc.frAnswers['FR.AC.6']?.note || '', /< 55 °C/);
  assert.equal(recalc.legionellaRows[0].limiteRiferimento, '< 500 UFC/L');
  assert.equal(recalc.legionellaRows[0].esitoConformita, 'superamento');

  // Lot prevalence should reflect the updated superamento
  const prev = calculateLotPrevalence(recalc.legionellaRows, 'TABELLA_6', 'CLASSE_C', customThresholds);
  assert.equal(prev.positiviConta, 1);

  // Diagnostics should emit threshold alert warnings
  const diag = validateSurveyState(recalc, customThresholds);
  assert.ok(diag.some((i) => i.code === 'SOGLIA-ACS' && i.severity === 'WARNING'));
  assert.ok(diag.some((i) => i.code === 'SOGLIA-AFS' && i.severity === 'WARNING'));
  assert.ok(diag.some((i) => i.code === 'SOGLIA-RICIRCOLO' && i.severity === 'WARNING'));
  assert.ok(diag.some((i) => i.code === 'SOGLIA-LEGIONELLA' && i.severity === 'WARNING'));

  // ISTISAN risk & corrective action recommendations react to custom threshold violations
  const istisan = calculateIstisanRisk(recalc, customThresholds);
  const bioVector = istisan.pericoli.find((p) => p.id === 'microbiologico');
  assert.ok(bioVector && bioVector.score >= 4);
  assert.ok(bioVector.criticalPoints.some((pt) => pt.includes('Legionella') || pt.includes('ACS')));
  const recActions = getRecommendedCorrectiveActionIds(recalc, customThresholds);
  assert.ok(recActions.includes('AC-ACS-03'));
  assert.ok(recActions.includes('AC-AFS-03'));
  assert.ok(recActions.includes('AC-ACS-04'));
  assert.ok(recActions.includes('AC-DIS-03'));

  // Auto-rules with default thresholds leave 52°C ACS & 19°C AFS compliant
  const underDefault = applySection8AutoRules(survey, DEFAULT_ALERT_THRESHOLDS);
  assert.equal(underDefault.updatedData.temperatureRows[0].acsConforme, true);
  assert.equal(underDefault.updatedData.temperatureRows[0].afsConforme, true);
});

test('calculateSamplingPointsPlan computes base normative minimums (ACS=6, AFS=2/3)', () => {
  const base = createInitialChecklistData();
  base.coldWater.serbatoiRaccolta = 'NO';
  base.hotWater.reteRicircoloPresente = 'SI';
  const planNoTank = calculateSamplingPointsPlan(base);

  assert.equal(planNoTank.minimoNormativoAcs, 6);
  assert.equal(planNoTank.minimoNormativoAfs, 2);
  assert.equal(planNoTank.totaleMinimoNormativo, 8);
  assert.equal(planNoTank.totaleConsigliato, 8);
  assert.equal(planNoTank.puntiConsigliati.length, 8);

  // Con serbatoio AFS => min AFS sale a 3 (totale 9)
  base.coldWater.serbatoiRaccolta = 'SI';
  base.coldWater.numeroSerbatoi = '1';
  const planWithTank = calculateSamplingPointsPlan(base);
  assert.equal(planWithTank.minimoNormativoAfs, 3);
  assert.equal(planWithTank.totaleMinimoNormativo, 9);
  assert.equal(planWithTank.totaleConsigliato, 9);

  // Ricircolo ACS assente mantiene 6 punti ACS riallocando su terminali + avvertenza normativa
  base.hotWater.reteRicircoloPresente = 'NO';
  const planNoRec = calculateSamplingPointsPlan(base);
  assert.equal(planNoRec.minimoNormativoAcs, 6);
  assert.ok(planNoRec.avvertenzeNormative.some((a) => a.includes('ricircolo')));
});

test('calculateSamplingPointsPlan handles healthcare >150 beds, critical wards, special plants and demo survey', () => {
  const demo = createDemoChecklistData();
  const demoPlan = calculateSamplingPointsPlan(demo);

  assert.equal(demoPlan.tabellaApplicata, 'TABELLA_11');
  assert.equal(demoPlan.minimoNormativoAcs, 12); // 2 comparti ACS in demo -> 2 * 6
  assert.ok(demoPlan.totaleConsigliato >= demoPlan.totaleMinimoNormativo);
  assert.equal(demoPlan.puntiConsigliati.length, demoPlan.totaleConsigliato);
  assert.ok(demoPlan.vociCalcolo.some((v) => v.id === 'calc-acs-postiletto'));
  assert.ok(demoPlan.vociCalcolo.some((v) => v.id === 'calc-acs-reparti-critici'));

  // Struttura con 350 posti letto => +ceil((350-150)/100) = +2 ACS e +2 AFS
  const hosp = createInitialChecklistData();
  hosp.structure.tipologia = 'nosocomiale';
  hosp.structure.tabellaRiferimento = 'TABELLA_11';
  hosp.structure.classePriorita = 'CLASSE_A';
  hosp.structure.repartiCriticiPartoAcqua = 'SI';
  hosp.coldWater.serbatoiRaccolta = 'NO';
  hosp.coolingTowers.presente = 'SI';
  hosp.coolingTowers.numeroTorri = '2';
  hosp.aeraulic.presente = 'SI';
  hosp.aeraulic.umidificazioneAcquaLiquida = 'SI';
  hosp.aeraulic.numeroUta = '1';
  hosp.otherPlantsPresence.vasche = 'presente'; // 2 punti
  hosp.coldWater.presenzaTubazioniPiombo = 'accertata';
  hosp.samplingCalculator = {
    ...hosp.samplingCalculator!,
    postiLetto: 350,
    copriTutteColonne: false,
    includiPuntiCriticiRilievi: false
  };

  const hospPlan = calculateSamplingPointsPlan(hosp);
  // ACS: 6 base + 2 (>150 p.l.) + 2 (reparti critici) = 10
  assert.equal(hospPlan.totaleAcs, 10);
  // AFS: 2 base + 2 (>150 p.l.) = 4
  assert.equal(hospPlan.totaleAfs, 4);
  // Speciali: 2 torri + 1 UTA + 2 vasca = 5
  assert.equal(hospPlan.totaleImpiantiSpeciali, 5);
  assert.equal(hospPlan.totaleConsigliato, 19);
  assert.equal(hospPlan.puntiPiomboConsigliati, 2);
  assert.match(hospPlan.frequenzaMonitoraggio, /Trimestrale/);

  // Word model integration check
  const wordModel = buildWordReportModel(hosp);
  assert.match(wordModel.cap7.dimensionamentoCampionamento, /19 punti/);
  assert.match(wordModel.cap7.dimensionamentoCampionamento, /Piombo \(Pb\)/);
});

test('calculateSamplingPointsPlan respects manual overrides and syncRecommendedPointsToSection88 avoids duplicates/overwrites', () => {
  const survey = createInitialChecklistData();
  survey.samplingCalculator = {
    ...survey.samplingCalculator!,
    usaParametriAutomatici: false,
    numeroImpiantiAcs: 2,
    numeroBollitoriAcs: 2,
    reteRicircoloPresente: true,
    numeroColonneRicircolo: 8,
    numeroImpiantiAfs: 1,
    numeroSerbatoiAfs: 2,
    numeroTorriEvaporative: 0,
    numeroUtaAcqua: 0,
    numeroVascheIdromassaggio: 1,
    numeroRiunitiPiscineFontane: 0,
    postiLetto: 0,
    numeroUnitaCamere: 0,
    numeroPiani: 4,
    repartiCriticiPresenti: false,
    copriTutteColonne: true,
    includiPuntiCriticiRilievi: false,
    includiPiomboDls18: true
  };

  const plan = calculateSamplingPointsPlan(survey);
  // ACS: 2*6 = 12 base + (8 colonne - 6 terminali base) = 14
  assert.equal(plan.totaleAcs, 14);
  // AFS: 3 base (con serbatoi) + 1 serbatoio aggiuntivo = 4
  assert.equal(plan.totaleAfs, 4);
  // Vasca idro: 2
  assert.equal(plan.totaleImpiantiSpeciali, 2);
  assert.equal(plan.totaleConsigliato, 20);
  // >1 impianti ACS + piombo => 3 punti Pb
  assert.equal(plan.puntiPiomboConsigliati, 3);

  // Pre-seed a user row that already has a measurement
  survey.legionellaRows = [
    {
      id: 'existing-1',
      puntoPrelievo: plan.puntiConsigliati[0].etichettaPunto,
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '61.2',
      configurazione: 'senza_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '< 100 UFC/L',
      limiteRiferimento: '< 1000 UFC/L',
      esitoConformita: 'conforme'
    },
    {
      id: 'empty-slot',
      puntoPrelievo: '',
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '',
      configurazione: 'con_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '',
      limiteRiferimento: '< 1000 UFC/L',
      esitoConformita: ''
    }
  ];

  const synced = syncRecommendedPointsToSection88(survey, plan, 'append_missing');
  // 19 new points added because 1 was already present; empty slot reused so total = 20
  assert.equal(synced.addedLegionellaCount, 19);
  assert.equal(synced.updatedLegionellaRows.length, 20);
  // Existing measurement must remain untouched
  assert.equal(synced.updatedLegionellaRows[0].valoreRilevato, '< 100 UFC/L');
  assert.equal(synced.updatedLegionellaRows[0].tempPrelievo, '61.2');
  // Lead rows populated (3 non-empty points filling initial blank slots)
  assert.equal(synced.addedLeadCount, 3);
  assert.equal(synced.updatedLeadRows.filter((r) => r.puntoPrelievo.trim() !== '').length, 3);

  // Re-running sync is idempotent
  survey.legionellaRows = synced.updatedLegionellaRows;
  survey.leadRows = synced.updatedLeadRows;
  const secondSync = syncRecommendedPointsToSection88(survey, plan, 'append_missing');
  assert.equal(secondSync.addedLegionellaCount, 0);
  assert.equal(secondSync.addedLeadCount, 0);
});

test('calculateSamplingPointsPlan builds accurate riepilogoRapido for ACS_E_AFS, SOLO_ACS and SOLO_AFS', () => {
  // 1. Demo / standard dual-network facility -> ACS_E_AFS
  const demo = createDemoChecklistData();
  const demoPlan = calculateSamplingPointsPlan(demo);
  const demoSum = demoPlan.riepilogoRapido;

  assert.equal(demoSum.regimeGlobale, 'ACS_E_AFS');
  assert.match(demoSum.titoloRegimeGlobale, /ENTRAMBE LE RETI/i);
  assert.equal(
    demoSum.puntiSoloAcs + demoSum.puntiSoloAfs + demoSum.puntiEntrambiAcs + demoSum.puntiEntrambiAfs + demoSum.puntiSpeciali,
    demoPlan.totaleConsigliato
  );
  const centAcs = demoSum.vociRiepilogo.find((v) => v.id === 'sum-centrale-acs');
  const termDist = demoSum.vociRiepilogo.find((v) => v.id === 'sum-terminali-distali');
  assert.equal(centAcs?.regime, 'SOLO_ACS');
  assert.equal(termDist?.regime, 'ACS_E_AFS');

  // 2. Manual override with AFS = 0 -> SOLO_ACS
  const onlyAcsSurvey = createInitialChecklistData();
  onlyAcsSurvey.samplingCalculator = {
    ...onlyAcsSurvey.samplingCalculator!,
    usaParametriAutomatici: false,
    numeroImpiantiAcs: 1,
    numeroBollitoriAcs: 1,
    reteRicircoloPresente: true,
    numeroColonneRicircolo: 2,
    numeroImpiantiAfs: 0,
    numeroSerbatoiAfs: 0,
    includiPuntiCriticiRilievi: false,
    includiPiomboDls18: false
  };
  const onlyAcsPlan = calculateSamplingPointsPlan(onlyAcsSurvey);
  assert.equal(onlyAcsPlan.totaleAcs, 6);
  assert.equal(onlyAcsPlan.totaleAfs, 0);
  assert.equal(onlyAcsPlan.riepilogoRapido.regimeGlobale, 'SOLO_ACS');
  assert.equal(onlyAcsPlan.riepilogoRapido.puntiSoloAcs, 6);
  assert.equal(onlyAcsPlan.riepilogoRapido.puntiEntrambiAcs, 0);
  assert.ok(onlyAcsPlan.riepilogoRapido.vociRiepilogo.every((v) => v.regime === 'SOLO_ACS'));

  // 3. Hot water modalitaProduzione = NA -> SOLO_AFS
  const onlyAfsSurvey = createInitialChecklistData();
  onlyAfsSurvey.hotWater.modalitaProduzione = 'NA';
  onlyAfsSurvey.coldWater.serbatoiRaccolta = 'SI';
  onlyAfsSurvey.coldWater.numeroSerbatoi = '1';
  const onlyAfsPlan = calculateSamplingPointsPlan(onlyAfsSurvey);
  assert.equal(onlyAfsPlan.totaleAcs, 0);
  assert.equal(onlyAfsPlan.totaleAfs, 3);
  assert.equal(onlyAfsPlan.riepilogoRapido.regimeGlobale, 'SOLO_AFS');
  assert.equal(onlyAfsPlan.riepilogoRapido.puntiSoloAfs, 3);
  assert.equal(onlyAfsPlan.riepilogoRapido.puntiSoloAcs, 0);
  assert.ok(onlyAfsPlan.riepilogoRapido.vociRiepilogo.every((v) => v.regime === 'SOLO_AFS'));
});

test('TMV maintenance checklist correlates accurately with ISTISAN 5x5 and 3-Stage PSA risk matrices', () => {
  // 1. Initial survey remains preliminary with 0 TMV penalty
  const initial = createInitialChecklistData();
  const initTmv = evaluateTmvMaintenance(initial);
  assert.equal(initTmv.rischioTmvLivello, 'NON_VERIFICATO');
  assert.equal(initTmv.deltaProbPoints, 0);
  assert.equal(calculateIstisanRisk(initial).isPreliminare, true);

  // 2. Demo survey has compliant TMVs with 0 risk penalty and 0 validation errors
  const demo = createDemoChecklistData();
  const demoTmv = evaluateTmvMaintenance(demo);
  assert.equal(demoTmv.rischioTmvLivello, 'BASSO');
  assert.equal(demoTmv.deltaProbPoints, 0);
  assert.equal(demoTmv.conformingDevices, 2);
  assert.equal(validateSurveyState(demo).length, 0);

  // 3. Introduce critical TMV defects and verify matrix escalation + corrective actions + diagnostics
  const survey = createInitialChecklistData();
  survey.structure.tipologia = 'collettivo';
  survey.structure.classePriorita = 'CLASSE_C';
  survey.structure.utenzaFragile = 'SI';
  survey.general.gidi.denominazioneReferente = 'Mario Bianchi';
  survey.sez7Answers['B10'] = { risposta: 'SI', rilievoStatoDiFatto: 'Dichiarati conformi in Sez. 7' };

  const baselineIstisan = calculateIstisanRisk(survey);

  survey.tmvAudit!.presente = 'SI';
  survey.tmvAudit!.checklist['TMV-5'] = {
    id: 'TMV-5',
    risposta: 'NO',
    note: 'Tratto tiepido a valle di 3,5 metri verso soffioni doccia'
  };
  survey.tmvAudit!.checklist['TMV-6'] = {
    id: 'TMV-6',
    risposta: 'NO',
    note: 'Trafilamento ACS su AFS attraverso valvole di ritegno'
  };
  survey.tmvAudit!.checklist['TMV-8'] = {
    id: 'TMV-8',
    risposta: 'NO',
    note: 'Test fail-safe non eseguito e cartuccia bloccata'
  };
  survey.tmvAudit!.devices.push({
    id: 'tmv-crit-1',
    ubicazione: 'Docce Reparto 2 - TMV-02',
    tipologia: 'doccia_miscelatore',
    tempAcsMonteC: '46.5',
    tempAfsMonteC: '22.0',
    tempMiscelataC: '46.0',
    lunghezzaTrattoValleM: '3.5',
    valvoleRitegno: 'NO',
    puliziaFiltri: 'NO',
    testFailSafe: 'NO',
    dataUltimaManutenzione: '',
    note: 'Necessaria sostituzione valvola'
  });

  const critTmv = evaluateTmvMaintenance(survey);
  assert.equal(critTmv.rischioTmvLivello, 'ALTO');
  assert.equal(critTmv.criticalDevices, 1);
  assert.ok(critTmv.deltaProbPoints > 1.5);
  assert.equal(critTmv.suggestedThreeStageP0, 5);
  assert.equal(critTmv.suggestedThreeStageC, 1);
  assert.ok(critTmv.recommendedActionIds.includes('AC-TERM-TMV-01'));
  assert.ok(critTmv.recommendedActionIds.includes('AC-TERM-TMV-02'));

  const escalatedIstisan = calculateIstisanRisk(survey);
  assert.ok(escalatedIstisan.probabilitaCalcolata > baselineIstisan.probabilitaCalcolata);
  assert.equal(escalatedIstisan.gravitaCalcolata, 5);
  assert.ok(escalatedIstisan.punteggioRischio > baselineIstisan.punteggioRischio);
  assert.ok(
    escalatedIstisan.pericoli.some((p) => p.criticalPoints.some((c) => c.includes('TMV')))
  );

  // 4. 3-Stage Matrix correlation updates nodo-5 idempotently keeping 6 nodes
  survey.threeStageRiskNodes = applyTmvCorrelationToThreeStageNodes(survey);
  assert.equal(survey.threeStageRiskNodes.length, 6);
  const nodo5Once = survey.threeStageRiskNodes.find((n) => n.nodoId === 'nodo-5')!;
  assert.equal(nodo5Once.probabilitaIniziale, 5);
  assert.equal(nodo5Once.efficaciaControlloC, 1);
  assert.match(nodo5Once.descrizionePericolo, /Correlazione TMV: ALTO/);
  const reapplied = applyTmvCorrelationToThreeStageNodes(survey);
  const nodo5Twice = reapplied.find((n) => n.nodoId === 'nodo-5')!;
  assert.equal(nodo5Twice.descrizionePericolo, nodo5Once.descrizionePericolo);

  // 5. Recommended corrective actions & cross-check diagnostics
  const recIds = getRecommendedCorrectiveActionIds(survey);
  assert.ok(recIds.includes('AC-TERM-TMV-01'));
  assert.ok(recIds.includes('AC-TERM-TMV-02'));
  const diag = validateSurveyState(survey);
  assert.ok(diag.some((d) => d.code === 'B10-TMV'));

  // 6. Report exports reflect TMV audit
  const wordModel = buildWordReportModel(survey);
  assert.ok(wordModel.cap5.criticitaRiscontrate.some((c) => c.id === 'SEZ8-TER-TMV'));
  const html = generateStandaloneHtml(
    survey,
    calculatePlantRisk('FR_AF', survey.frAnswers, true),
    calculatePlantRisk('FR_AC', survey.frAnswers, true),
    calculatePlantRisk('FR_TC', survey.frAnswers, false),
    calculatePlantRisk('FR_IA', survey.frAnswers, false),
    calculatePlantRisk('FR_ALTRI', survey.frAnswers, 'assente'),
    diag
  );
  assert.match(html, /SEZIONE 8-TER/);
  assert.match(html, /Docce Reparto 2/);
});


import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  applySection8AutoRules,
  applyStructuralTemplate,
  applyTmvCorrelationToThreeStageNodes,
  areAlertThresholdsDefault,
  buildRecommendedCorrectiveActions,
  calculateDisinfectionKinetics,
  calculateIstisanRisk,
  calculateLotPrevalence,
  calculatePlantRisk,
  calculateSamplingPointsPlan,
  checkAccessibilityDependencyWarnings,
  classifyIstisanMatrixCell,
  createBlankResetChecklistData,
  createDefaultThreeStageNodes,
  createDemoChecklistData,
  createEmptyThreeStageNode,
  createInitialChecklistData,
  evaluateAnalyticalResultsForSurvey,
  evaluateCriticalWardAndWaterBirth,
  evaluateSampleConformity,
  evaluateStructurePriorityClassification,
  evaluateTable6,
  evaluateTable7,
  evaluateTable8,
  evaluateTable11,
  evaluateTmvMaintenance,
  formatLegionellaLimitLabel,
  getDefaultLegionellaLimit,
  getDidacticExampleThreeStageNodes,
  getRecommendedCorrectiveActionIds,
  getThreeStageRiskLevel,
  INCOMPLETE_EVALUATION_MESSAGE,
  migrateLegacyStructureData,
  normalizePriorityClass,
  proposePriorityClassForStructure,
  recalculateSurveyForAlertThresholds,
  recalculateThreeStageNode,
  resolveApplicableAnalyticalTable,
  sanitizeAlertThresholds,
  syncPlantPresence,
  syncRecommendedPointsToSection88,
  toggleCorrectiveActionInList,
  validateSurveyState
} from './vracu.logic';
import {
  CORRECTIVE_ACTIONS_CATALOG,
  DEFAULT_ALERT_THRESHOLDS,
  PRIORITY_CLASSES_ALLEGATO_VIII,
  PRIORITY_STRUCTURE_SUBTYPES
} from './vracu.constants';
import { buildWordReportModel } from './vracu.word-model';
import { generateStandaloneHtml } from './vracu.html-export';
import { FrItemState, PriorityStructureSubtype } from './vracu.types';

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

test('calculateIstisanRisk evaluates Table 6 matrix per event and technician override without weighted sums', () => {
  const demo = createDemoChecklistData();
  const assessment = calculateIstisanRisk(demo);

  // Demo has complete evaluated events; worst event is nodo-3 (P=4 x G=5 = 20 -> ELEVATO)
  assert.equal(assessment.isIncompleta, false);
  assert.equal(assessment.probabilitaCalcolata, 4);
  assert.equal(assessment.gravitaCalcolata, 5);
  assert.equal(assessment.probabilitaEffettiva, 4);
  assert.equal(assessment.gravitaEffettiva, 5);
  assert.equal(assessment.punteggioRischio, 20);
  assert.equal(assessment.livelloRischio, 'ELEVATO');
  assert.equal(assessment.pericoli.length, 4);
  assert.ok(assessment.azioniPrescritte.length > 0);
  assert.match(assessment.notaMetodologicaIstisan, /Tabella 6.*ISTISAN 22\/32/i);

  // Test technician synthesis override using exact Table 6 cell classification
  const ovDemo = createDemoChecklistData();
  ovDemo.istisanOverride = {
    attivaOverride: true,
    probabilita: 2,
    gravita: 3,
    motivo: 'Valutazione motivata dopo verifiche integrative.'
  };
  const overrideEval = calculateIstisanRisk(ovDemo);
  assert.equal(overrideEval.hasOverride, true);
  assert.equal(overrideEval.probabilitaEffettiva, 2);
  assert.equal(overrideEval.gravitaEffettiva, 3);
  assert.equal(overrideEval.punteggioRischio, 6);
  // In Table 6, P=2 x G=3 is MEDIO (unlike old 1-6 threshold that marked 6 as BASSO)
  assert.equal(overrideEval.livelloRischio, 'MEDIO');
});

test('ISTISAN 22/32 Table 6 Matrix classifies all 25 (P, G) cells strictly and avoids product-only thresholds', () => {
  // Complete 5x5 Table 6 truth table: rows P=5..1, cols G=1..5
  const expectedTable6: Record<number, ['BASSO' | 'MEDIO' | 'ALTO' | 'ELEVATO', 'BASSO' | 'MEDIO' | 'ALTO' | 'ELEVATO', 'BASSO' | 'MEDIO' | 'ALTO' | 'ELEVATO', 'BASSO' | 'MEDIO' | 'ALTO' | 'ELEVATO', 'BASSO' | 'MEDIO' | 'ALTO' | 'ELEVATO']> = {
    5: ['MEDIO', 'ALTO', 'ALTO', 'ELEVATO', 'ELEVATO'],
    4: ['MEDIO', 'MEDIO', 'ALTO', 'ALTO', 'ELEVATO'],
    3: ['BASSO', 'MEDIO', 'MEDIO', 'ALTO', 'ELEVATO'],
    2: ['BASSO', 'BASSO', 'MEDIO', 'ALTO', 'ALTO'],
    1: ['BASSO', 'BASSO', 'BASSO', 'MEDIO', 'ALTO']
  };

  let cellCount = 0;
  for (let p = 1; p <= 5; p++) {
    for (let g = 1; g <= 5; g++) {
      cellCount++;
      assert.equal(
        classifyIstisanMatrixCell(p, g),
        expectedTable6[p][g - 1],
        `Mismatch at cell P=${p}, G=${g}`
      );
    }
  }
  assert.equal(cellCount, 25);

  // Null/invalid scores must return INCOMPLETO, never BASSO
  assert.equal(classifyIstisanMatrixCell(null, 3), 'INCOMPLETO');
  assert.equal(classifyIstisanMatrixCell(3, null), 'INCOMPLETO');
  assert.equal(classifyIstisanMatrixCell(0, 5), 'INCOMPLETO');

  // Same product R = P x G MUST yield different classes based on Table 6 coordinates
  assert.equal(classifyIstisanMatrixCell(1, 5), 'ALTO');   // 1*5 = 5 -> A
  assert.equal(classifyIstisanMatrixCell(5, 1), 'MEDIO');  // 5*1 = 5 -> M
  assert.equal(classifyIstisanMatrixCell(3, 5), 'ELEVATO'); // 3*5 = 15 -> E
  assert.equal(classifyIstisanMatrixCell(5, 3), 'ALTO');   // 5*3 = 15 -> A
  assert.equal(classifyIstisanMatrixCell(2, 4), 'ALTO');   // 2*4 = 8 -> A
  assert.equal(classifyIstisanMatrixCell(4, 2), 'MEDIO');  // 4*2 = 8 -> M
  assert.equal(getThreeStageRiskLevel(2, 3), 'MEDIO');
});

test('Per-event ISTISAN evaluation rejects unverified EFFICACE claims, forbids auto-reduction from C, and isolates provisional forecast', () => {
  // 1. Legacy efficaciaControlloC MUST NOT reduce probabilitaRivalutata automatically
  const noAutoReduction = recalculateThreeStageNode({
    nodoId: 'evt-no-auto',
    nomeNodo: 'Bollitori di accumulo ACS',
    sistemaInteressato: 'Rete ACS',
    componente: 'Bollitori',
    pericolo: 'Biologico (Legionella spp.)',
    eventoPericoloso: 'Proliferazione in accumulo ACS < 55 °C',
    fontePericolo: 'Bollitori di accumulo',
    modalitaEsposizione: 'Inalazione aerosol',
    evidenzaIniziale: 'Rilievo termometro 48 °C',
    descrizionePericolo: 'Proliferazione in accumulo ACS < 55 °C',
    probabilitaIniziale: 4,
    gravitaIniziale: 5,
    motivazioneIniziale: 'T accumulo < 55 °C in struttura sanitaria',
    rischioIniziale: 0,
    livelloIniziale: 'INCOMPLETO',
    misuraControllo: 'Controllo termico e flussaggi',
    descrizioneMisura: 'Verifica T e spurgo fondo settimanale',
    evidenzaDocumentaleMisura: 'Registro manutenzione',
    evidenzaStrumentaleMisura: 'Termometro tarato 61 °C',
    ultimaVerificaMisura: '2026-10-20',
    frequenzaMonitoraggioMisura: 'Settimanale',
    responsabileMisura: 'GIDI',
    giudizioEfficaciaMisura: 'EFFICACE',
    motivazioneGiudizioMisura: 'Controlli documentati e T conforme',
    efficaciaControlloC: 3, // legacy field present, must be ignored
    azioneMiglioramento: 'Installazione sonda in continuo',
    responsabileMiglioramento: 'Manutentore',
    scadenzaMiglioramento: '2027-01-31',
    statoAttuazioneMiglioramento: 'PROGRAMMATA',
    probabilitaPostIntervento: 1,
    gravitaPostIntervento: 5,
    rischioResiduo: null,
    livelloResiduo: 'INCOMPLETO',
    rischioPostIntervento: null,
    livelloPostIntervento: 'INCOMPLETO'
  });

  // Stage 1 computed deterministically from P0 x G0 and Table 6
  assert.equal(noAutoReduction.rischioIniziale, 20);
  assert.equal(noAutoReduction.livelloIniziale, 'ELEVATO');
  // Stage 3A remains INCOMPLETO (null) because technician has NOT manually set probabilitaRivalutata / gravitaRivalutata
  assert.equal(noAutoReduction.probabilitaRivalutata, null);
  assert.equal(noAutoReduction.gravitaRivalutata, null);
  assert.equal(noAutoReduction.rischioResiduo, null);
  assert.equal(noAutoReduction.livelloResiduo, 'INCOMPLETO');
  assert.equal(noAutoReduction.valutazioneCompleta, false);
  // Stage 3B forecast is calculated separately and explicitly marked provisional
  assert.equal(noAutoReduction.rischioPostIntervento, 5);
  assert.equal(noAutoReduction.livelloPostIntervento, 'ALTO');
  assert.equal(noAutoReduction.rischioAttesoNonAncoraRaggiunto, true);

  // 2. Marking EFFICACE without evidence, verification date, or motivation triggers validation warning & incomplete status
  const invalidEffective = recalculateThreeStageNode({
    ...noAutoReduction,
    evidenzaDocumentaleMisura: '',
    evidenzaStrumentaleMisura: '',
    ultimaVerificaMisura: '',
    motivazioneGiudizioMisura: '',
    probabilitaRivalutata: 2,
    gravitaRivalutata: 5,
    motivazioneRivalutazione: 'Test',
    evidenzeRivalutazione: 'Test',
    statoAttuazioneMiglioramento: 'REALIZZATA_VERIFICATA'
  });
  assert.ok((invalidEffective.misuraValidazioneAvvisi?.length || 0) > 0);
  assert.equal(invalidEffective.valutazioneCompleta, false);
  assert.equal(invalidEffective.rischioAttesoNonAncoraRaggiunto, false);

  // 3. Default three-stage nodes are empty; newly added blank node starts unevaluated (INCOMPLETO, never defaulting to BASSO)
  assert.deepEqual(createDefaultThreeStageNodes(), []);
  const emptyNode = createEmptyThreeStageNode('nodo-empty-test');
  assert.equal(emptyNode.probabilitaIniziale, null);
  assert.equal(emptyNode.gravitaIniziale, null);
  assert.equal(emptyNode.rischioIniziale, null);
  assert.equal(emptyNode.livelloIniziale, 'INCOMPLETO');
  assert.equal(emptyNode.giudizioEfficaciaMisura, 'NON_VERIFICATA');
  assert.equal(emptyNode.valutazioneCompleta, false);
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

test('getDefaultLegionellaLimit & calculateLotPrevalence handle critical < LoD and large lots (>100 samples)', () => {
  assert.equal(getDefaultLegionellaLimit('LIMITE_100_UFCL', 'NO'), '< LoD (assenza; < 100 UFC/L)');
  assert.equal(getDefaultLegionellaLimit('TABELLA_6', 'SI'), '< LoD (assenza; < 100 UFC/L)');
  assert.equal(getDefaultLegionellaLimit('CRITICI_PARTO_ACQUA', 'SI', undefined, 10), '< LoD (10 UFC/L)');
  assert.equal(getDefaultLegionellaLimit('TABELLA_6', 'NO'), '≤ 100 UFC/L');
  assert.equal(getDefaultLegionellaLimit('TABELLA_7', 'NO'), '≤ 1.000 UFC/L');
  assert.equal(getDefaultLegionellaLimit('TABELLA_8', 'NO'), '≤ 100 UFC/L');
  assert.equal(getDefaultLegionellaLimit('TABELLA_11', 'NO'), '≤ 100 UFC/L');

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

test('evaluateSampleConformity parses Lead units, ambiguous n.d. as manual check, indeterminato, and limits', () => {
  assert.equal(evaluateSampleConformity('12,5 µg/L', '10 µg/L', true), 'superamento');
  assert.equal(evaluateSampleConformity('6,0 µg/L', '5 µg/L', true), 'superamento');
  assert.equal(evaluateSampleConformity('3,2 µg/L', '10 µg/L', true), 'conforme');
  assert.equal(evaluateSampleConformity('non rilevato', '10 µg/L', true), 'conforme');
  assert.equal(evaluateSampleConformity('n.d.', '10 µg/L', true), 'verifica_manuale');
  assert.equal(evaluateSampleConformity('indeterminato', '10 µg/L', true), 'verifica_manuale');
  assert.equal(evaluateSampleConformity('non determinabile', '< 100 UFC/L', false), 'verifica_manuale');
  assert.equal(evaluateSampleConformity('in analisi', '< 100 UFC/L', false), 'in_attesa');
  assert.equal(evaluateSampleConformity('presente (colonie)', '< 1000 UFC/L', false), 'superamento');
});

test('calculateIstisanRisk never defaults incomplete surveys to BASSO and tracks Lead/Legionella hazard findings', () => {
  const initial = createInitialChecklistData();
  const initialIstisan = calculateIstisanRisk(initial);
  assert.equal(initialIstisan.isIncompleta, true);
  assert.equal(initialIstisan.livelloRischio, 'INCOMPLETO');
  assert.equal(initialIstisan.livelloLabel, INCOMPLETE_EVALUATION_MESSAGE);
  assert.equal(initialIstisan.punteggioRischio, null);

  // Lead superamento with units raises chemical hazard criticalPoints count and marks chimico ALTO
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
  assert.ok(chemVector && chemVector.score >= 1 && chemVector.level === 'ALTO');

  // Legionella high count marks microbiological vector ALTO with critical points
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
  assert.ok(microVector && microVector.level === 'ALTO' && microVector.score >= 1);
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
  assert.equal(reset.threeStageRiskNodes?.length, 0);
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

test('Custom temperature & Legionella thresholds: thermal alerts apply, while Legionella Level C alerts NEVER alter normative Level B limits/conformity', () => {
  const customThresholds = sanitizeAlertThresholds({
    acsErogazioneMinC: 55,
    acsRicircoloMinC: 54,
    acsAccumuloMinC: 62,
    afsMaxC: 18,
    legionellaOrdinarioUfcL: 500,
    legionellaCriticoUfcL: 50
  });

  // Level B normative Legionella criteria NEVER change when internal alert thresholds change
  assert.equal(getDefaultLegionellaLimit('TABELLA_6', 'NO', customThresholds), '≤ 100 UFC/L');
  assert.equal(getDefaultLegionellaLimit('TABELLA_11', 'SI', customThresholds), '< LoD (assenza; < 100 UFC/L)');

  // Evaluate sample conformity uses explicit criterion / normative criterion, never Level C internal alert
  assert.equal(evaluateSampleConformity('650 UFC/L', '< 500 UFC/L', false, customThresholds), 'superamento');
  assert.equal(evaluateSampleConformity('300 UFC/L', '< 500 UFC/L', false, customThresholds), 'conforme');
  assert.equal(evaluateSampleConformity('80 UFC/L', '', false, customThresholds), 'conforme');

  // Build survey with ACS=52°C, AFS=19°C, Ricircolo=52°C, Legionella=650 UFC/L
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

  // Thermal internal thresholds apply to temperature controls
  assert.equal(recalc.temperatureRows[0].acsConforme, false);
  assert.equal(recalc.temperatureRows[0].afsConforme, false);
  assert.equal(recalc.ricircoloRows[0].esito, 'CRITICO_LT_50');
  assert.equal(recalc.sez7Answers['B6']?.risposta, 'NO');
  assert.equal(recalc.sez7Answers['B8']?.risposta, 'NO');
  assert.equal(recalc.frAnswers['FR.AC.6']?.risposta, 'NO');
  assert.equal(recalc.frAnswers['FR.AF.5']?.risposta, 'NO');
  assert.match(recalc.frAnswers['FR.AC.6']?.note || '', /< 55 °C/);

  // Legionella row normative limit syncs to Level B (≤ 100 UFC/L), NOT to Level C internal threshold (< 500 UFC/L)
  assert.equal(recalc.legionellaRows[0].limiteRiferimento, '≤ 100 UFC/L');
  assert.equal(recalc.legionellaRows[0].esitoConformita, 'superamento');

  // Lot prevalence Level B is invariant to Level C threshold changes, while separate avvisiSogliaInterna is emitted
  const prevDefault = calculateLotPrevalence(recalc.legionellaRows, 'TABELLA_6', 'CLASSE_C', DEFAULT_ALERT_THRESHOLDS);
  const prevCustom = calculateLotPrevalence(recalc.legionellaRows, 'TABELLA_6', 'CLASSE_C', customThresholds);
  assert.equal(prevCustom.positiviConta, prevDefault.positiviConta);
  assert.equal(prevCustom.percentualePositivi, prevDefault.percentualePositivi);
  assert.equal(prevCustom.avvisiSogliaInterna?.length, 1);

  // Diagnostics emit thermal threshold warnings AND separate Level C internal Legionella alert
  const diag = validateSurveyState(recalc, customThresholds);
  assert.ok(diag.some((i) => i.code === 'SOGLIA-ACS' && i.severity === 'WARNING'));
  assert.ok(diag.some((i) => i.code === 'SOGLIA-AFS' && i.severity === 'WARNING'));
  assert.ok(diag.some((i) => i.code === 'SOGLIA-RICIRCOLO' && i.severity === 'WARNING'));
  assert.ok(diag.some((i) => i.code === 'ALLERTA-SOGLIA-INTERNA-LEGIONELLA' && i.severity === 'WARNING'));

  // ISTISAN risk & corrective action recommendations react to thermal violations and normative microbiological findings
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

test('calculateSamplingPointsPlan — 1 & 2. ACS con ricircolo e ACS senza ricircolo (nessuna sostituzione automatica)', () => {
  // 1a. ACS con ricircolo + bollitore di accumulo => 1 mandata + 1 ricircolo + 1 fondo + 3 sentinella = 6 minimi
  const acsRecWithBoiler = createInitialChecklistData();
  acsRecWithBoiler.structure.tipologia = 'recettivo';
  acsRecWithBoiler.hotWater.modalitaProduzione = 'bollitore_accumulo';
  acsRecWithBoiler.hotWater.bollitoriAccumuloPresenti = 'SI';
  acsRecWithBoiler.hotWater.numeroBollitori = '1';
  acsRecWithBoiler.hotWater.reteRicircoloPresente = 'SI';
  acsRecWithBoiler.coldWater.serbatoiRaccolta = 'NA';

  const planRecBoiler = calculateSamplingPointsPlan(acsRecWithBoiler);
  assert.equal(planRecBoiler.configurazioneIncompleta, false);
  assert.equal(planRecBoiler.minimoNormativoAcs, 6);
  assert.equal(planRecBoiler.totaleMinimoNormativo, 6);
  assert.equal(planRecBoiler.totaleRaccomandatoAggiuntivo, 0);
  assert.equal(planRecBoiler.totalePuntiMinimiImpianto, 3); // mandata + ricircolo + fondo
  assert.equal(planRecBoiler.totalePuntiSentinella, 3); // 3 terminali sentinella
  assert.ok(planRecBoiler.puntiConsigliati.some((p) => p.id === 'rec-acs-1-ricircolo' && p.categoriaPiano === 'minimo'));
  assert.ok(planRecBoiler.puntiConsigliati.some((p) => p.id === 'rec-acs-1-fondo' && p.categoriaPiano === 'minimo'));

  // 1b. ACS con ricircolo SENZA bollitore (produzione istantanea) => 1 mandata + 1 ricircolo + 3 sentinella = 5 minimi
  const acsRecNoBoiler = createInitialChecklistData();
  acsRecNoBoiler.hotWater.modalitaProduzione = 'istantanea';
  acsRecNoBoiler.hotWater.bollitoriAccumuloPresenti = 'NO';
  acsRecNoBoiler.hotWater.numeroBollitori = '0';
  acsRecNoBoiler.hotWater.reteRicircoloPresente = 'SI';
  acsRecNoBoiler.coldWater.serbatoiRaccolta = 'NA';

  const planRecNoBoiler = calculateSamplingPointsPlan(acsRecNoBoiler);
  assert.equal(planRecNoBoiler.minimoNormativoAcs, 5);
  assert.equal(planRecNoBoiler.totalePuntiMinimiImpianto, 2); // mandata + ricircolo
  assert.equal(planRecNoBoiler.totalePuntiSentinella, 3);
  assert.equal(planRecNoBoiler.puntiConsigliati.some((p) => p.id === 'rec-acs-1-fondo'), false);

  // 2a. ACS SENZA ricircolo con bollitore => 1 mandata + 1 fondo + 3 sentinella = 5 minimi (NESSUNA sostituzione con 4° terminale!)
  const acsNoRecBoiler = createInitialChecklistData();
  acsNoRecBoiler.hotWater.modalitaProduzione = 'bollitore_accumulo';
  acsNoRecBoiler.hotWater.bollitoriAccumuloPresenti = 'SI';
  acsNoRecBoiler.hotWater.numeroBollitori = '1';
  acsNoRecBoiler.hotWater.reteRicircoloPresente = 'NO';
  acsNoRecBoiler.coldWater.serbatoiRaccolta = 'NA';

  const planNoRecBoiler = calculateSamplingPointsPlan(acsNoRecBoiler);
  assert.equal(planNoRecBoiler.minimoNormativoAcs, 5);
  assert.equal(planNoRecBoiler.totaleMinimoNormativo, 5);
  assert.equal(planNoRecBoiler.totalePuntiMinimiImpianto, 2); // mandata + fondo
  assert.equal(planNoRecBoiler.totalePuntiSentinella, 3); // esattamente 3, NON 4
  assert.equal(planNoRecBoiler.puntiConsigliati.some((p) => p.id === 'rec-acs-1-ricircolo'), false);
  assert.ok(planNoRecBoiler.avvertenzeNormative.some((a) => /non viene sostituito automaticamente/i.test(a)));

  // 2b. ACS SENZA ricircolo e SENZA bollitore => 1 mandata + 3 sentinella = 4 minimi
  const acsInstantNoRec = createInitialChecklistData();
  acsInstantNoRec.hotWater.modalitaProduzione = 'istantanea';
  acsInstantNoRec.hotWater.bollitoriAccumuloPresenti = 'NO';
  acsInstantNoRec.hotWater.reteRicircoloPresente = 'NO';
  acsInstantNoRec.coldWater.serbatoiRaccolta = 'NA';

  const planInstantNoRec = calculateSamplingPointsPlan(acsInstantNoRec);
  assert.equal(planInstantNoRec.minimoNormativoAcs, 4);
  assert.equal(planInstantNoRec.totalePuntiMinimiImpianto, 1);
  assert.equal(planInstantNoRec.totalePuntiSentinella, 3);
});

test('calculateSamplingPointsPlan — 3 & 4. AFS con serbatoio e AFS senza serbatoio', () => {
  // 3. AFS con 1 serbatoio => 1 fondo + 2 sentinella = 3 minimi
  const afs1Tank = createInitialChecklistData();
  afs1Tank.structure.tipologia = 'recettivo';
  afs1Tank.hotWater.modalitaProduzione = 'NA';
  afs1Tank.coldWater.fonte = 'rete_municipale';
  afs1Tank.coldWater.serbatoiRaccolta = 'SI_PREFABBRICATI';
  afs1Tank.coldWater.numeroSerbatoi = '1';

  const plan1Tank = calculateSamplingPointsPlan(afs1Tank);
  assert.equal(plan1Tank.configurazioneIncompleta, false);
  assert.equal(plan1Tank.minimoNormativoAfs, 3);
  assert.equal(plan1Tank.totaleAcs, 0);
  assert.equal(plan1Tank.totaleAfs, 3);
  assert.equal(plan1Tank.totaleRaccomandatoAggiuntivo, 0);
  assert.equal(plan1Tank.totalePuntiMinimiImpianto, 1); // fondo serbatoio
  assert.equal(plan1Tank.totalePuntiSentinella, 2); // più lontano + più caldo
  assert.equal(plan1Tank.riepilogoRapido.regimeGlobale, 'SOLO_AFS');

  // 3b. AFS con 2 serbatoi => 3 minimi + 1 raccomandato (2° serbatoio)
  afs1Tank.coldWater.numeroSerbatoi = '2';
  const plan2Tanks = calculateSamplingPointsPlan(afs1Tank);
  assert.equal(plan2Tanks.minimoNormativoAfs, 3);
  assert.equal(plan2Tanks.totaleRaccomandatoAggiuntivo, 1);
  assert.equal(plan2Tanks.totaleAfs, 4);
  const extraTankPt = plan2Tanks.puntiConsigliati.find((p) => p.id === 'rec-afs-tank-2');
  assert.equal(extraTankPt?.categoriaPiano, 'raccomandato');
  assert.equal(extraTankPt?.obbligatorioNorma, false);

  // 4. AFS senza serbatoio => 2 sentinella = 2 minimi
  const afsNoTank = createInitialChecklistData();
  afsNoTank.structure.tipologia = 'recettivo';
  afsNoTank.hotWater.modalitaProduzione = 'NA';
  afsNoTank.coldWater.fonte = 'rete_municipale';
  afsNoTank.coldWater.serbatoiRaccolta = 'NO';

  const planNoTank = calculateSamplingPointsPlan(afsNoTank);
  assert.equal(planNoTank.configurazioneIncompleta, false);
  assert.equal(planNoTank.minimoNormativoAfs, 2);
  assert.equal(planNoTank.totaleAfs, 2);
  assert.equal(planNoTank.totalePuntiMinimiImpianto, 0);
  assert.equal(planNoTank.totalePuntiSentinella, 2);
});

test('calculateSamplingPointsPlan — 5. Più impianti ACS (con configurazioni reali diverse)', () => {
  // 5a. 2 impianti ACS con ricircolo e 3 bollitori => 2*(1+1+1+3)=12 minimi + 1 bollitore extra raccomandato
  const multiAcs = createInitialChecklistData();
  multiAcs.samplingCalculator = {
    ...multiAcs.samplingCalculator!,
    usaParametriAutomatici: false,
    numeroImpiantiAcs: 2,
    numeroBollitoriAcs: 3,
    reteRicircoloPresente: true,
    numeroColonneRicircolo: 4,
    numeroImpiantiAfs: 1,
    numeroSerbatoiAfs: 0,
    copriTutteColonne: false,
    includiPuntiCriticiRilievi: false,
    includiPiomboDls18: false
  };
  const planMulti = calculateSamplingPointsPlan(multiAcs);
  assert.equal(planMulti.minimoNormativoAcs, 12);
  assert.equal(planMulti.minimoNormativoAfs, 2);
  assert.equal(planMulti.totaleMinimoNormativo, 14);
  assert.equal(planMulti.totaleRaccomandatoAggiuntivo, 1); // 3° bollitore
  assert.equal(planMulti.totalePianificatiAttivi, 15);

  // 5b. 2 impianti ACS SENZA ricircolo e 1 solo bollitore => 2 mandate + 0 ricircoli + 1 fondo + 6 sentinella = 9 minimi
  multiAcs.samplingCalculator = {
    ...multiAcs.samplingCalculator!,
    numeroImpiantiAcs: 2,
    numeroBollitoriAcs: 1,
    reteRicircoloPresente: false,
    numeroImpiantiAfs: 0,
    numeroSerbatoiAfs: 0
  };
  const planMultiAsym = calculateSamplingPointsPlan(multiAcs);
  assert.equal(planMultiAsym.minimoNormativoAcs, 9);
  assert.equal(planMultiAsym.totaleMinimoNormativo, 9);
  assert.equal(planMultiAsym.totaleRaccomandatoAggiuntivo, 0);
  assert.equal(planMultiAsym.riepilogoRapido.regimeGlobale, 'SOLO_ACS');
});

test('calculateSamplingPointsPlan — 6. Reparti critici, >150 p.l. solo sanitari, nessuna soglia arbitraria camere/Pb', () => {
  // Struttura sanitaria con reparti critici e 350 posti letto
  const hosp = createInitialChecklistData();
  hosp.structure.tipologia = 'nosocomiale';
  hosp.structure.tabellaRiferimento = 'TABELLA_11';
  hosp.structure.classePriorita = 'CLASSE_A';
  hosp.structure.repartiCriticiPartoAcqua = 'SI';
  hosp.coldWater.fonte = 'rete_municipale';
  hosp.coldWater.serbatoiRaccolta = 'NO';
  hosp.hotWater.modalitaProduzione = 'bollitore_accumulo';
  hosp.hotWater.bollitoriAccumuloPresenti = 'SI';
  hosp.hotWater.numeroBollitori = '1';
  hosp.hotWater.reteRicircoloPresente = 'SI';
  hosp.coolingTowers.presente = 'SI';
  hosp.coolingTowers.numeroTorri = '2';
  hosp.aeraulic.presente = 'SI';
  hosp.aeraulic.umidificazioneAcquaLiquida = 'SI';
  hosp.aeraulic.statoUmidificazione = 'in_funzione';
  hosp.aeraulic.numeroUta = '1';
  hosp.otherPlantsPresence.vasche = 'presente';
  hosp.coldWater.presenzaTubazioniPiombo = 'accertata';
  hosp.samplingCalculator = {
    ...hosp.samplingCalculator!,
    postiLetto: 350,
    copriTutteColonne: false,
    includiPuntiCriticiRilievi: false
  };

  const hospPlan = calculateSamplingPointsPlan(hosp);
  // ACS minimo: 6 base + 2 (>150 p.l.) = 8; reparti critici = +1 RACCOMANDATO (NON +2 obbligatori!)
  assert.equal(hospPlan.minimoNormativoAcs, 8);
  assert.equal(hospPlan.totaleAcs, 9);
  const critPoint = hospPlan.puntiConsigliati.find((p) => p.id === 'rec-acs-crit-1');
  assert.equal(critPoint?.categoriaPiano, 'raccomandato');
  assert.equal(critPoint?.obbligatorioNorma, false);
  assert.equal(hospPlan.puntiConsigliati.filter((p) => p.id.startsWith('rec-acs-crit-')).length, 1);
  // AFS minimo: 2 base + 2 (>150 p.l.) = 4
  assert.equal(hospPlan.minimoNormativoAfs, 4);
  assert.equal(hospPlan.totaleAfs, 4);
  // Impianti speciali: 2 torri (minimo) + 1 UTA (raccomandato) + 2 vasca (minimo) = 5 (4 min + 1 racc)
  assert.equal(hospPlan.totaleImpiantiSpeciali, 5);
  assert.equal(hospPlan.totaleMinimoNormativo, 16); // 8 ACS + 4 AFS + 2 torri + 2 vasca
  assert.equal(hospPlan.totaleRaccomandatoAggiuntivo, 2); // 1 reparti critici + 1 UTA
  assert.equal(hospPlan.totalePianificatiAttivi, 18);
  // Piombo: indicativo 2 punti separati (nessuna formula arbitraria legata al numero impianti ACS)
  assert.equal(hospPlan.puntiPiomboConsigliati, 2);
  assert.match(hospPlan.frequenzaMonitoraggio, /Trimestrale/);

  // Struttura ricettiva (hotel) con 180 camere e 250 posti letto: NON applica +1/100 p.l. né +1/50 camere arbitrari!
  const hotel = createInitialChecklistData();
  hotel.structure.tipologia = 'recettivo';
  hotel.structure.classePriorita = 'CLASSE_C';
  hotel.hotWater.modalitaProduzione = 'bollitore_accumulo';
  hotel.hotWater.bollitoriAccumuloPresenti = 'SI';
  hotel.hotWater.numeroBollitori = '1';
  hotel.hotWater.reteRicircoloPresente = 'SI';
  hotel.coldWater.fonte = 'rete_municipale';
  hotel.coldWater.serbatoiRaccolta = 'NO';
  hotel.samplingCalculator = {
    ...hotel.samplingCalculator!,
    postiLetto: 250,
    numeroUnitaCamere: 180,
    numeroPiani: 5,
    includiPuntiCriticiRilievi: false
  };
  const hotelPlan = calculateSamplingPointsPlan(hotel);
  assert.equal(hotelPlan.minimoNormativoAcs, 6);
  assert.equal(hotelPlan.minimoNormativoAfs, 2);
  assert.equal(hotelPlan.totaleRaccomandatoAggiuntivo, 0);
  assert.equal(hotelPlan.vociCalcolo.some((v) => v.id === 'calc-acs-postiletto'), false);
  assert.equal(hotelPlan.vociCalcolo.some((v) => v.id === 'calc-acs-camere'), false);
  assert.ok(hotelPlan.avvertenzeNormative.some((a) => /non fissano una soglia numerica fissa/i.test(a)));

  // Verifica integrazione Word model
  const wordModel = buildWordReportModel(hosp);
  assert.match(wordModel.cap7.dimensionamentoCampionamento, /Minimo da fonte tecnica: 16 punti/);
  assert.match(wordModel.cap7.dimensionamentoCampionamento, /Raccomandati da linee guida: 2 punti/);
  assert.match(wordModel.cap7.dimensionamentoCampionamento, /Piombo \(Pb\)/);
});

test('calculateSamplingPointsPlan — 7 & 8. Impianti assenti e configurazioni incomplete', () => {
  // 7a. Impianti assenti (automatico: ACS=NA e AFS=NA)
  const absentAuto = createInitialChecklistData();
  absentAuto.hotWater.modalitaProduzione = 'NA';
  absentAuto.coldWater.serbatoiRaccolta = 'NA';
  const planAbsentAuto = calculateSamplingPointsPlan(absentAuto);
  assert.equal(planAbsentAuto.configurazioneIncompleta, false);
  assert.equal(planAbsentAuto.impiantiAssenti, true);
  assert.equal(planAbsentAuto.totaleMinimoNormativo, 0);
  assert.equal(planAbsentAuto.totaleRaccomandatoAggiuntivo, 0);
  assert.equal(planAbsentAuto.totalePianificatiAttivi, 0);
  assert.equal(planAbsentAuto.puntiConsigliati.length, 0);
  assert.equal(planAbsentAuto.riepilogoRapido.regimeGlobale, 'NESSUNO');

  // 7b. Impianti assenti (manuale: tutto a 0)
  const absentManual = createInitialChecklistData();
  absentManual.samplingCalculator = {
    ...absentManual.samplingCalculator!,
    usaParametriAutomatici: false,
    numeroImpiantiAcs: 0,
    numeroBollitoriAcs: 0,
    reteRicircoloPresente: false,
    numeroImpiantiAfs: 0,
    numeroSerbatoiAfs: 0,
    numeroTorriEvaporative: 0,
    numeroUtaAcqua: 0,
    numeroVascheIdromassaggio: 0,
    numeroRiunitiPiscineFontane: 0,
    includiPuntiCriticiRilievi: false,
    includiPiomboDls18: false
  };
  const planAbsentManual = calculateSamplingPointsPlan(absentManual);
  assert.equal(planAbsentManual.impiantiAssenti, true);
  assert.equal(planAbsentManual.totalePianificatiAttivi, 0);

  // 8a. Configurazione completamente vuota (nuovo sopralluogo): NON forza 6 ACS + 2 AFS fittizi!
  const emptySurvey = createInitialChecklistData();
  const planEmpty = calculateSamplingPointsPlan(emptySurvey);
  assert.equal(planEmpty.configurazioneIncompleta, true);
  assert.ok(planEmpty.campiConfigurazioneIncompleti.length >= 2);
  assert.equal(planEmpty.totaleMinimoNormativo, 0);
  assert.equal(planEmpty.totalePianificatiAttivi, 0);
  assert.equal(planEmpty.puntiConsigliati.length, 0);
  assert.ok(planEmpty.avvertenzeNormative.some((a) => /Configurazione impiantistica incompleta/i.test(a)));

  // 8b. Configurazione parziale: solo ACS produzione confermata, ma bollitori/ricircolo/AFS non verificati
  const partialSurvey = createInitialChecklistData();
  partialSurvey.hotWater.modalitaProduzione = 'bollitore_accumulo';
  const planPartial = calculateSamplingPointsPlan(partialSurvey);
  assert.equal(planPartial.configurazioneIncompleta, true);
  assert.ok(planPartial.campiConfigurazioneIncompleti.some((c) => /ricircolo/i.test(c)));
  assert.ok(planPartial.campiConfigurazioneIncompleti.some((c) => /AFS/i.test(c)));
  // Senza conferma di ricircolo e bollitori => solo 1 mandata + 3 sentinella = 4 (non inventa 6!)
  assert.equal(planPartial.minimoNormativoAcs, 4);
  assert.equal(planPartial.minimoNormativoAfs, 0);
});

test('calculateSamplingPointsPlan — punti aggiuntivi del tecnico, esclusioni motivate e separazione piano vs campioni prelevati', () => {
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
    includiPiomboDls18: true,
    puntiAggiuntiviTecnico: [
      {
        id: 'tech-pt-1',
        sistema: 'ACS',
        ubicazione: 'Ala Nord - Piano 3 - Bagno camera 312 (ramo poco utilizzato)',
        circuito: 'ACS',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: '≤ 100 UFC/L',
        motivazione: 'Camera frequentemente sfitta con temperatura instabile riscontrata in campo.',
        noteTecnico: 'Verificare dopo 48h di inutilizzo'
      }
    ],
    overridePuntiTecnico: {
      'rec-acs-col-7': {
        escluso: true,
        motivoEsclusione: 'Colonna 7 intercettata e sezionata per lavori strutturali in corso.',
        noteTecnico: 'Ripristinare nel piano al termine del cantiere'
      },
      'rec-acs-col-8': {
        escluso: true,
        motivoEsclusione: '   ' // Nota vuota: l'esclusione non deve essere applicata
      }
    }
  };

  const plan = calculateSamplingPointsPlan(survey);
  // Minimo teorico: ACS 12 + AFS 3 + Vasca 2 = 17
  assert.equal(plan.totaleMinimoNormativo, 17);
  // Raccomandati teorici: 2 colonne (7 e 8) + 1 serbatoio AFS extra = 3; colonna 7 esclusa con nota, colonna 8 resta attiva perché senza nota => 2 attivi
  assert.equal(plan.totaleRaccomandatoAggiuntivo, 2);
  // Aggiuntivi tecnico: 1
  assert.equal(plan.totaleAggiuntiviTecnico, 1);
  // Esclusi: 1 (solo colonna 7 con nota obbligatoria)
  assert.equal(plan.totaleEsclusi, 1);
  assert.equal(plan.puntiConsigliati.find((p) => p.id === 'rec-acs-col-8')?.stato, 'programmato');
  // Totale attivo: 17 + 2 + 1 = 20
  assert.equal(plan.totalePianificatiAttivi, 20);
  // Piombo indicativo: 2 (non più 3 legato ad ACS > 1)
  assert.equal(plan.puntiPiomboConsigliati, 2);

  const excludedPt = plan.puntiConsigliati.find((p) => p.id === 'rec-acs-col-7');
  assert.equal(excludedPt?.stato, 'escluso');
  assert.match(excludedPt?.motivoEsclusione || '', /sezionata/);

  const customPt = plan.puntiConsigliati.find((p) => p.id === 'tech-pt-1');
  assert.equal(customPt?.categoriaPiano, 'aggiuntivo');
  assert.equal(customPt?.isCustomTecnico, true);
  assert.equal(customPt?.stato, 'programmato');

  // Pre-seed una riga eseguita (con T e referto) e una riga solo programmata (in attesa senza misure)
  survey.legionellaRows = [
    {
      id: 'existing-1',
      planPointId: plan.puntiConsigliati[0].id,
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
      id: 'planned-only-slot',
      planPointId: plan.puntiConsigliati[1].id,
      puntoPrelievo: plan.puntiConsigliati[1].etichettaPunto,
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '',
      configurazione: 'senza_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '',
      limiteRiferimento: '< 1000 UFC/L',
      esitoConformita: 'in_attesa'
    }
  ];

  // Verifica netta separazione tra piano programmato e campioni realmente prelevati
  const planWithSamples = calculateSamplingPointsPlan(survey);
  assert.equal(planWithSamples.puntiInseritiSez88, 2);
  assert.equal(planWithSamples.campioniRealmentePrelevati, 1); // Solo existing-1 ha prelievo reale!
  assert.equal(planWithSamples.campioniConReferto, 1);
  assert.equal(planWithSamples.puntiConsigliati[0].stato, 'eseguito');
  assert.equal(planWithSamples.puntiConsigliati[1].stato, 'programmato'); // In Sez 8.8 ma senza prelievo -> resta programmato

  // Sync in Sez. 8.8: NON inserisce i punti esclusi (solo i 20 attivi, meno i 2 già presenti = +18)
  const synced = syncRecommendedPointsToSection88(survey, planWithSamples, 'append_missing', 'all_active');
  assert.equal(synced.addedLegionellaCount, 18);
  assert.equal(synced.updatedLegionellaRows.length, 20);
  assert.equal(synced.updatedLegionellaRows.some((r) => r.planPointId === 'rec-acs-col-7'), false);
  assert.equal(synced.updatedLegionellaRows.some((r) => r.planPointId === 'tech-pt-1'), true);
  assert.equal(synced.updatedLegionellaRows[0].valoreRilevato, '< 100 UFC/L');
  assert.equal(synced.addedLeadCount, 2);

  // Re-running sync is idempotent
  survey.legionellaRows = synced.updatedLegionellaRows;
  survey.leadRows = synced.updatedLeadRows;
  const secondSync = syncRecommendedPointsToSection88(survey, planWithSamples, 'append_missing', 'all_active');
  assert.equal(secondSync.addedLegionellaCount, 0);
  assert.equal(secondSync.addedLeadCount, 0);

  // Verifica anche il sopralluogo demo (coerenza totale riepilogoRapido vs piano attivo)
  const demo = createDemoChecklistData();
  const demoPlan = calculateSamplingPointsPlan(demo);
  assert.equal(demoPlan.configurazioneIncompleta, false);
  assert.equal(demoPlan.tabellaApplicata, 'TABELLA_11');
  assert.equal(demoPlan.minimoNormativoAcs, 13); // 2 comparti ACS con bollitori e ricircolo (12) + 1 per >150 p.l. (180 p.l. in RSA Classe A)
  assert.equal(
    demoPlan.riepilogoRapido.puntiSoloAcs +
      demoPlan.riepilogoRapido.puntiSoloAfs +
      demoPlan.riepilogoRapido.puntiEntrambiAcs +
      demoPlan.riepilogoRapido.puntiEntrambiAfs +
      demoPlan.riepilogoRapido.puntiSpeciali,
    demoPlan.totalePianificatiAttivi
  );
  assert.equal(demoPlan.riepilogoRapido.regimeGlobale, 'ACS_E_AFS');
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
  // ISTISAN 22/32 compliance: TMV audit emits NO arbitrary weighted probability increments
  assert.equal(critTmv.deltaProbPoints, 0);
  assert.equal(critTmv.bumpGravityToFive, false);
  assert.ok(critTmv.recommendedActionIds.includes('AC-TERM-TMV-01'));
  assert.ok(critTmv.recommendedActionIds.includes('AC-TERM-TMV-02'));

  const escalatedIstisan = calculateIstisanRisk(survey);
  const escalatedMicro = escalatedIstisan.pericoli.find((p) => p.id === 'microbiologico');
  assert.ok(escalatedMicro && escalatedMicro.score > (baselineIstisan.pericoli.find((p) => p.id === 'microbiologico')?.score || 0));
  assert.ok(
    escalatedIstisan.pericoli.some((p) => p.criticalPoints.some((c) => c.includes('TMV')))
  );

  // 4. Evidence correlation adds only the single TMV node idempotently (never spawning 6 precompiled defaults) WITHOUT overwriting manual P/G
  survey.threeStageRiskNodes = applyTmvCorrelationToThreeStageNodes(survey);
  assert.equal(survey.threeStageRiskNodes.length, 1);
  const nodo5Once = survey.threeStageRiskNodes.find((n) => n.nodoId === 'nodo-5')!;
  assert.equal(nodo5Once.probabilitaIniziale, null);
  assert.equal(nodo5Once.giudizioEfficaciaMisura, 'INEFFICACE');
  assert.match(nodo5Once.eventoPericoloso || nodo5Once.descrizionePericolo, /Correlazione TMV: ALTO/);
  assert.match(nodo5Once.evidenzaStrumentaleMisura || '', /Audit Sez\. 8-ter TMV/);
  const reapplied = applyTmvCorrelationToThreeStageNodes(survey);
  assert.equal(reapplied.length, 1);
  const nodo5Twice = reapplied.find((n) => n.nodoId === 'nodo-5')!;
  assert.equal(nodo5Twice.eventoPericoloso, nodo5Once.eventoPericoloso);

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
  assert.match(html, /\d+\. Check-list Manutenzione Valvole Termostatiche/);
  assert.match(html, /Docce Reparto 2/);
});

test('Allegato VIII D.Lgs. 18/2023 (mod. D.Lgs. 102/2025): classes A-D only, exact subtype mapping, and no CLASSE_E', () => {
  // 1. Catalog exposes strictly Classes A-D (never CLASSE_E) and requires GIDI for all four
  assert.deepEqual(
    PRIORITY_CLASSES_ALLEGATO_VIII.map((c) => c.id),
    ['CLASSE_A', 'CLASSE_B', 'CLASSE_C', 'CLASSE_D']
  );
  assert.ok(PRIORITY_CLASSES_ALLEGATO_VIII.every((c) => c.gidiObbligatorio === true));

  // 2. Verify all normative subtypes map to the exact Allegato VIII class
  const expectedMappings: [PriorityStructureSubtype, string][] = [
    ['sanitaria_con_ricovero', 'CLASSE_A'],
    ['sanitaria_senza_ricovero', 'CLASSE_B'],
    ['ricettiva_alberghiera', 'CLASSE_C'],
    ['campeggio', 'CLASSE_C'],
    ['istituto_penitenziario', 'CLASSE_C'],
    ['nave', 'CLASSE_C'],
    ['stazione', 'CLASSE_C'],
    ['aeroporto', 'CLASSE_C'],
    ['ristorazione_pubblica_collettiva', 'CLASSE_C'],
    ['mensa_aziendale', 'CLASSE_C'],
    ['mensa_scolastica', 'CLASSE_C'],
    ['caserma', 'CLASSE_D'],
    ['istituto_istruzione_sport', 'CLASSE_D'],
    ['palestra_centro_sportivo_fitness', 'CLASSE_D'],
    ['centro_benessere_spa', 'CLASSE_D'],
    ['altra_collettiva', 'CLASSE_D'],
    ['non_prioritario', 'NON_PRIORITARIO']
  ];

  for (const [subtype, expectedClass] of expectedMappings) {
    const def = PRIORITY_STRUCTURE_SUBTYPES.find((s) => s.id === subtype);
    assert.ok(def, `Missing subtype definition: ${subtype}`);
    assert.equal(def.classeProposta, expectedClass);

    const proposal = proposePriorityClassForStructure({ sottotipoPrioritario: subtype });
    assert.equal(proposal.classeProposta, expectedClass);
  }

  // 3. Bed count alone does not assign/change hotel priority class (hotel with 10 beds is still Classe C)
  const smallHotel = createInitialChecklistData();
  smallHotel.structure.tipologia = 'recettivo';
  smallHotel.structure.sottotipoPrioritario = 'ricettiva_alberghiera';
  assert.ok(smallHotel.samplingCalculator);
  smallHotel.samplingCalculator.postiLetto = 10;
  assert.equal(proposePriorityClassForStructure(smallHotel.structure).classeProposta, 'CLASSE_C');
  assert.equal(evaluateStructurePriorityClassification(smallHotel).classeProposta, 'CLASSE_C');

  const templatedHotel = applyStructuralTemplate(createInitialChecklistData(), 'recettivo_hotel');
  assert.equal(templatedHotel.structure.classePriorita, 'CLASSE_C');
  assert.equal(templatedHotel.structure.sottotipoPrioritario, 'ricettiva_alberghiera');
  assert.equal(templatedHotel.structure.classePrioritaConfermata, true);
});

test('Allegato VIII obligations vs recommendations: Classe D autocontrollo as recommendation, Penitentiary Classe C/D condition, and GIDI across A-D', () => {
  // 1. Classe A obligations include PSA & Team multidisciplinare
  const rsa = createInitialChecklistData();
  rsa.structure.sottotipoPrioritario = 'sanitaria_con_ricovero';
  rsa.structure.classePriorita = 'CLASSE_A';
  rsa.structure.classePrioritaConfermata = true;
  const rsaInfo = evaluateStructurePriorityClassification(rsa);
  assert.equal(rsaInfo.isPrioritariaAllegatoVIII, true);
  assert.equal(rsaInfo.gidiRichiesto, true);
  assert.ok(rsaInfo.obblighiApplicabili.some((o) => /Piano di Sicurezza dell'Acqua/i.test(o)));
  assert.ok(rsaInfo.obblighiApplicabili.some((o) => /Team multidisciplinare/i.test(o)));
  assert.ok(rsaInfo.obblighiApplicabili.some((o) => /piombo.*Legionella spp/i.test(o)));

  // 2. Classe D: verifica igienico-sanitaria is mandatory; piano di autocontrollo is a recommendation ONLY
  const gym = createInitialChecklistData();
  gym.structure.sottotipoPrioritario = 'palestra_centro_sportivo_fitness';
  gym.structure.classePriorita = 'CLASSE_D';
  gym.structure.classePrioritaConfermata = true;
  const gymInfo = evaluateStructurePriorityClassification(gym);
  assert.equal(gymInfo.gidiRichiesto, true);
  assert.ok(gymInfo.obblighiApplicabili.some((o) => /verifica igienico-sanitaria/i.test(o)));
  assert.ok(!gymInfo.obblighiApplicabili.some((o) => /piano di autocontrollo/i.test(o)));
  assert.ok(gymInfo.raccomandazioni.some((r) => /autocontrollo/i.test(r)));

  // 3. Istituti penitenziari: Classe C + special Allegato VIII note & optional Classe D action fallback
  const prison = createInitialChecklistData();
  prison.structure.sottotipoPrioritario = 'istituto_penitenziario';
  prison.structure.classePriorita = 'CLASSE_C';
  prison.structure.classePrioritaConfermata = true;
  const prisonInfoStd = evaluateStructurePriorityClassification(prison);
  assert.equal(prisonInfoStd.classeNormativa, 'CLASSE_C');
  assert.ok(prisonInfoStd.condizioniParticolari.some((c) => /penitenziari/i.test(c) && /Classe D/i.test(c)));
  assert.ok(prisonInfoStd.obblighiApplicabili.some((o) => /autocontrollo/i.test(o)));

  prison.structure.penitenziarioDerogaClasseD = true;
  const prisonInfoFallback = evaluateStructurePriorityClassification(prison);
  assert.equal(prisonInfoFallback.classeNormativa, 'CLASSE_C');
  assert.equal(prisonInfoFallback.penitenziarioDerogaClasseD, true);
  assert.ok(prisonInfoFallback.obblighiApplicabili.some((o) => /verifica igienico-sanitaria/i.test(o)));
  assert.ok(prisonInfoFallback.raccomandazioni.some((r) => /autocontrollo/i.test(r)));

  // 4. GIDI diagnostic triggers for all Classes A, B, C, and D when denominazioneReferente is missing
  for (const cls of ['CLASSE_A', 'CLASSE_B', 'CLASSE_C', 'CLASSE_D'] as const) {
    const s = createInitialChecklistData();
    s.structure.classePriorita = cls;
    s.structure.classePrioritaConfermata = true;
    const diags = validateSurveyState(s);
    assert.ok(
      diags.some((d) => d.code === 'GIDI-PRIORITARIO'),
      `Expected GIDI-PRIORITARIO diagnostic for ${cls}`
    );
  }
});

test('Priority class never gets conflated with plant risk level and CLASSE_E migrates cleanly with backward compatibility', () => {
  // 1. Changing statutory classePriorita alone on a collective structure does not alter ISTISAN clinical gravity
  const sC = createInitialChecklistData();
  sC.structure.tipologia = 'collettivo';
  sC.structure.sottotipoPrioritario = 'ristorazione_pubblica_collettiva';
  sC.structure.classePriorita = 'CLASSE_C';
  sC.structure.classePrioritaConfermata = true;

  const sD = createInitialChecklistData();
  sD.structure.tipologia = 'collettivo';
  sD.structure.sottotipoPrioritario = 'palestra_centro_sportivo_fitness';
  sD.structure.classePriorita = 'CLASSE_D';
  sD.structure.classePrioritaConfermata = true;

  const riskC = calculateIstisanRisk(sC);
  const riskD = calculateIstisanRisk(sD);
  // Unverified surveys must stay INCOMPLETO and never assume default gravita/livello BASSO
  assert.equal(riskC.livelloRischio, 'INCOMPLETO');
  assert.equal(riskD.livelloRischio, 'INCOMPLETO');
  assert.equal(riskC.gravitaCalcolata, riskD.gravitaCalcolata);

  // 2. Legacy CLASSE_E migrates to internal state NON_CLASSIFICATO while preserving historical audit trail
  assert.equal(normalizePriorityClass('CLASSE_E'), 'NON_CLASSIFICATO');
  const migrated = migrateLegacyStructureData({
    tipologia: 'industriale',
    classePriorita: 'CLASSE_E'
  });
  assert.equal(migrated.classePriorita, 'NON_CLASSIFICATO');
  assert.equal(migrated.classePrioritaStorica, 'CLASSE_E');
  assert.equal(migrated.classePrioritaConfermata, false);
  assert.match(migrated.classePrioritaMotivazione || '', /NON_CLASSIFICATO/);

  // 3. Migrated survey triggers verification warnings & Word/HTML never present CLASSE_E as Allegato VIII class
  const legacySurvey = createInitialChecklistData();
  legacySurvey.structure = migrated;
  const legacyEval = evaluateStructurePriorityClassification(legacySurvey);
  assert.equal(legacyEval.classeNormativa, 'NON_CLASSIFICATO');
  assert.equal(legacyEval.isPrioritariaAllegatoVIII, false);
  assert.equal(legacyEval.migrataDaStoricoClasseE, true);
  assert.equal(legacyEval.gidiRichiesto, false);

  const diags = validateSurveyState(legacySurvey);
  assert.ok(diags.some((d) => d.code === 'MIGRAZIONE-CLASSE-E'));
  assert.ok(diags.some((d) => d.code === 'CLASSIFICAZIONE-NON-CONFERMATA'));

  // 4. Manual override without motivation raises CLASSIFICAZIONE-SENZA-MOTIVAZIONE
  const manualNoMot = createInitialChecklistData();
  manualNoMot.structure.tipologia = 'recettivo';
  manualNoMot.structure.sottotipoPrioritario = 'ricettiva_alberghiera'; // proposes CLASSE_C
  manualNoMot.structure.classePriorita = 'CLASSE_B'; // manual override without motivation
  manualNoMot.structure.classePrioritaConfermata = true;
  const manualDiags = validateSurveyState(manualNoMot);
  assert.ok(manualDiags.some((d) => d.code === 'CLASSIFICAZIONE-SENZA-MOTIVAZIONE'));

  // 5. Word model and HTML export display migrated state cleanly without CLASSE_E as Allegato VIII class
  const wordModel = buildWordReportModel(legacySurvey);
  assert.match(wordModel.cap2.normeTecnicheApplicabili, /NON_CLASSIFICATO|Non classificato/i);
  assert.doesNotMatch(wordModel.cap2.normeTecnicheApplicabili, /Classe E\s*—/i);
  assert.match(
    wordModel.cap3.datiIdentificativi.find((r) => /Allegato VIII/i.test(r.label))?.value || '',
    /Non classificato/i
  );
  const html = generateStandaloneHtml(
    legacySurvey,
    calculatePlantRisk('FR_AF', legacySurvey.frAnswers, true),
    calculatePlantRisk('FR_AC', legacySurvey.frAnswers, true),
    calculatePlantRisk('FR_TC', legacySurvey.frAnswers, false),
    calculatePlantRisk('FR_IA', legacySurvey.frAnswers, false),
    calculatePlantRisk('FR_ALTRI', legacySurvey.frAnswers, 'assente'),
    diags
  );
  assert.doesNotMatch(html, /Classe E\s*—/i);
  assert.match(html, /Non classificato/i);
});

const makeLegRow = (id: string, valoreRilevato: string, scope?: 'IMPIANTO_IDRICO' | 'TORRE_EVAPORATIVA' | 'VASCA_IDROMASSAGGIO' | 'REPARTO_CRITICO_PARTO') => ({
  id,
  puntoPrelievo: `Punto ${id}`,
  circuito: 'ACS' as const,
  impiantoAssociato: scope || ('' as const),
  tipologiaPrelievo: 'dopo_scorrimento' as const,
  tempPrelievo: '50',
  configurazione: 'con_terminale' as const,
  parametroRicercato: 'legionella_spp' as const,
  valoreRilevato,
  limiteRiferimento: '≤ 100 UFC/L',
  esitoConformita: '' as const
});

test('LG 2015 Tabella 6 evaluates all 4 bands, cases/confirmation, exact 20% tie without auto-bucketing, and in-attesa samples', () => {
  // Band 1: <= 100 UFC/L (boundaries 100 vs <100 vs ND)
  const b1 = evaluateTable6({
    rows: [makeLegRow('1', '100'), makeLegRow('2', '< 100 UFC/L'), makeLegRow('3', 'In attesa')],
    presenzaCasi: 'NO',
    confermaRisultato: 'primo_rilievo'
  });
  assert.equal(b1.tabellaApplicata, 'TABELLA_6');
  assert.equal(b1.fasciaConcentrazione, 'SINO_100');
  assert.equal(b1.numeroCampioniValidi, 2);
  assert.equal(b1.numeroCampioniInAttesa, 1);
  assert.equal(b1.numeroCampioniPositivi, 0);
  assert.equal(b1.severitaEsito, 'CONFORME');

  // Band 2: 101 - 1.000 UFC/L (without cases vs with cases)
  const b2NoCases = evaluateTable6({
    rows: [makeLegRow('1', '101'), makeLegRow('2', '1.000 UFC/L')],
    presenzaCasi: 'NO',
    confermaRisultato: 'confermato'
  });
  assert.equal(b2NoCases.fasciaConcentrazione, 'TRA_101_1000');
  assert.equal(b2NoCases.severitaEsito, 'ATTENZIONE');
  assert.match(b2NoCases.azioniControllo.join(' '), /condizioni termiche|valutazione del rischio/i);

  const b2WithCases = evaluateTable6({
    rows: [makeLegRow('1', '450')],
    presenzaCasi: 'SI',
    confermaRisultato: 'primo_rilievo'
  });
  assert.equal(b2WithCases.fasciaConcentrazione, 'TRA_101_1000');
  assert.equal(b2WithCases.severitaEsito, 'AZIONE_RICHIESTA');
  assert.match(b2WithCases.azioniControllo.join(' '), /ripetere immediatamente il campionamento/i);

  // Band 3: 1.001 - 10.000 UFC/L without cases -> <20%, exact 20% tie, >20%
  const b3Lt20 = evaluateTable6({
    rows: [
      makeLegRow('1', '2500'),
      ...Array.from({ length: 5 }, (_, i) => makeLegRow(`ok-${i}`, '< 100'))
    ], // 1/6 = 16.7% < 20%
    presenzaCasi: 'NO',
    confermaRisultato: 'primo_rilievo'
  });
  assert.equal(b3Lt20.fasciaConcentrazione, 'TRA_1001_10000');
  assert.equal(b3Lt20.paritaEsattaSogliaPrevalenza, false);
  assert.equal(b3Lt20.richiedeValutazioneManuale, false);
  assert.equal(b3Lt20.sogliaPrevalenzaSuperata, false);
  assert.equal(b3Lt20.severitaEsito, 'AZIONE_RICHIESTA');

  // Exact 20%: 1 out of 5 MUST NOT be auto-converted to <20% or >20%
  const b3Exact20 = evaluateTable6({
    rows: [
      makeLegRow('1', '1001'),
      makeLegRow('2', '80'),
      makeLegRow('3', '< 100'),
      makeLegRow('4', 'non rilevato'),
      makeLegRow('5', '50')
    ],
    presenzaCasi: 'NO',
    confermaRisultato: 'primo_rilievo'
  });
  assert.equal(b3Exact20.fasciaConcentrazione, 'TRA_1001_10000');
  assert.equal(b3Exact20.percentualePositivita, 20);
  assert.equal(b3Exact20.paritaEsattaSogliaPrevalenza, true);
  assert.equal(b3Exact20.richiedeValutazioneManuale, true);
  assert.equal(b3Exact20.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.match(b3Exact20.motivoValutazioneManuale || '', /20%/);

  const b3Gt20 = evaluateTable6({
    rows: [makeLegRow('1', '10000'), makeLegRow('2', '< 100'), makeLegRow('3', '< 100')], // 33.3% > 20%
    presenzaCasi: 'NO',
    confermaRisultato: 'confermato'
  });
  assert.equal(b3Gt20.fasciaConcentrazione, 'TRA_1001_10000');
  assert.equal(b3Gt20.sogliaPrevalenzaSuperata, true);
  assert.equal(b3Gt20.severitaEsito, 'CRITICO');

  // Band 4: > 10.000 UFC/L
  const b4 = evaluateTable6({
    rows: [makeLegRow('1', '10.001')],
    presenzaCasi: 'NO'
  });
  assert.equal(b4.fasciaConcentrazione, 'OLTRE_10000');
  assert.equal(b4.severitaEsito, 'CRITICO');
  assert.match(b4.esitoInterpretazione, /disinfezione immediata/i);
});

test('LG 2015 Tabella 7 cooling towers covers all 4 bands, restart < 1.000, qualified personnel, and ZERO chemical dosages/recipes', () => {
  const b1 = evaluateTable7({ rows: [makeLegRow('t1', '1.000')], presenzaCasi: 'NO' });
  assert.equal(b1.tabellaApplicata, 'TABELLA_7');
  assert.equal(b1.fasciaConcentrazione, 'SINO_1000');
  assert.equal(b1.severitaEsito, 'CONFORME');

  const b2 = evaluateTable7({ rows: [makeLegRow('t2', '1001')], presenzaCasi: 'NO' });
  assert.equal(b2.fasciaConcentrazione, 'TRA_1001_10000');
  assert.equal(b2.severitaEsito, 'ATTENZIONE');

  const b3 = evaluateTable7({ rows: [makeLegRow('t3', '10001'), makeLegRow('t4', '100.000')], presenzaCasi: 'NO' });
  assert.equal(b3.fasciaConcentrazione, 'TRA_10001_100000');
  assert.equal(b3.severitaEsito, 'AZIONE_RICHIESTA');

  const b4 = evaluateTable7({ rows: [makeLegRow('t5', '100.001')], presenzaCasi: 'NO' });
  assert.equal(b4.fasciaConcentrazione, 'OLTRE_100000');
  assert.equal(b4.severitaEsito, 'CRITICO');
  const fullText = [b4.esitoInterpretazione, ...b4.azioniControllo, ...b4.raccomandazioniTecniche, ...b4.avvertenze].join(' ');
  assert.match(fullText, /personale qualificato/i);
  assert.match(fullText, /<\s*1\.000\s*UFC\/L/i);
  assert.match(fullText, /48 ore.*1 mese.*3 mesi.*6 mesi/i);
  // MUST NOT contain chemical dosages or recipes
  assert.doesNotMatch(fullText, /\b\d+\s*(mg\/l|ppm)\b|cloro libero|ipoclorito|biossido di cloro/i);
});

test('LG 2015 Tabella 8 hot tubs covers all 3 bands, separates all 4 required criteria, and omits chemical dosages (50 mg/L)', () => {
  const h1 = evaluateTable8({ rows: [makeLegRow('h1', '100')], presenzaCasi: 'NO' });
  assert.equal(h1.tabellaApplicata, 'TABELLA_8');
  assert.equal(h1.fasciaConcentrazione, 'SINO_100');
  assert.equal(h1.severitaEsito, 'CONFORME');
  assert.ok(h1.vascaDettaglio);
  assert.equal(h1.vascaDettaglio?.necessitaRicampionamento.richiesto, false);
  assert.equal(h1.vascaDettaglio?.necessitaRevisioneValutazione.richiesto, false);
  assert.equal(h1.vascaDettaglio?.sospensioneUtilizzoGestioneQualificata.richiestaSospensioneImmediata, false);

  const h2 = evaluateTable8({ rows: [makeLegRow('h2', '101'), makeLegRow('h3', '1000')], presenzaCasi: 'NO' });
  assert.equal(h2.fasciaConcentrazione, 'TRA_101_1000');
  assert.equal(h2.severitaEsito, 'AZIONE_RICHIESTA');
  assert.equal(h2.vascaDettaglio?.necessitaRicampionamento.richiesto, true);
  assert.equal(h2.vascaDettaglio?.necessitaRevisioneValutazione.richiesto, true);
  assert.equal(h2.vascaDettaglio?.sospensioneUtilizzoGestioneQualificata.richiestaSospensioneImmediata, false);

  const h3 = evaluateTable8({ rows: [makeLegRow('h4', '1001')], presenzaCasi: 'NO' });
  assert.equal(h3.fasciaConcentrazione, 'OLTRE_1000');
  assert.equal(h3.severitaEsito, 'CRITICO');
  assert.equal(h3.vascaDettaglio?.necessitaRicampionamento.richiesto, true);
  assert.equal(h3.vascaDettaglio?.necessitaRevisioneValutazione.richiesto, true);
  assert.equal(h3.vascaDettaglio?.sospensioneUtilizzoGestioneQualificata.richiestaSospensioneImmediata, true);
  assert.match(h3.vascaDettaglio?.sospensioneUtilizzoGestioneQualificata.dettaglio || '', /SOSPENSIONE IMMEDIATA.*personale qualificato.*<\s*100\s*UFC\/L/i);

  const hFullText = JSON.stringify(h3);
  assert.doesNotMatch(hFullText, /\b\d+\s*(mg\/l|ppm)\b|cloro|ipoclorito|biossido/i);
});

test('LG 2015 Tabella 11 healthcare covers 30% & 20% thresholds, exact ties, cases, aerosol restriction, and critical ward exclusion', () => {
  // Band 1 without cases -> conforme
  const t1 = evaluateTable11({ rows: [makeLegRow('s1', '90')], presenzaCasi: 'NO' });
  assert.equal(t1.fasciaConcentrazione, 'SINO_100');
  assert.equal(t1.severitaEsito, 'CONFORME');
  assert.match(t1.avvertenze.join(' '), /esclusi dalla Tabella 11/i);

  // Band 2 (101 - 1.000): exact 30% (3/10) MUST trigger manual evaluation
  const exact30Rows = [
    makeLegRow('1', '500'),
    makeLegRow('2', '400'),
    makeLegRow('3', '200'),
    ...Array.from({ length: 7 }, (_, i) => makeLegRow(`ok-${i}`, '< 100'))
  ];
  const t2Exact30 = evaluateTable11({ rows: exact30Rows, presenzaCasi: 'NO', confermaRisultato: 'primo_rilievo' });
  assert.equal(t2Exact30.fasciaConcentrazione, 'TRA_101_1000');
  assert.equal(t2Exact30.percentualePositivita, 30);
  assert.equal(t2Exact30.paritaEsattaSogliaPrevalenza, true);
  assert.equal(t2Exact30.richiedeValutazioneManuale, true);
  assert.equal(t2Exact30.severitaEsito, 'VALUTAZIONE_MANUALE');

  // Band 2 > 30% confirmed -> CRITICO
  const t2Gt30 = evaluateTable11({
    rows: [makeLegRow('1', '500'), makeLegRow('2', '< 100')], // 50% > 30%
    presenzaCasi: 'NO',
    confermaRisultato: 'confermato'
  });
  assert.equal(t2Gt30.sogliaPrevalenzaSuperata, true);
  assert.equal(t2Gt30.severitaEsito, 'CRITICO');

  // Band 3 (1.001 - 10.000): exact 20% tie & > 20% (includes shower/aerosol + clinical surveillance)
  const t3Exact20 = evaluateTable11({
    rows: [makeLegRow('1', '3000'), makeLegRow('2', '50'), makeLegRow('3', '50'), makeLegRow('4', '50'), makeLegRow('5', '50')],
    presenzaCasi: 'NO'
  });
  assert.equal(t3Exact20.fasciaConcentrazione, 'TRA_1001_10000');
  assert.equal(t3Exact20.paritaEsattaSogliaPrevalenza, true);
  assert.equal(t3Exact20.richiedeValutazioneManuale, true);
  assert.equal(t3Exact20.severitaEsito, 'VALUTAZIONE_MANUALE');

  const t3Gt20 = evaluateTable11({
    rows: [makeLegRow('1', '5000'), makeLegRow('2', '< 100')], // 50% > 20%
    presenzaCasi: 'NO'
  });
  assert.equal(t3Gt20.severitaEsito, 'CRITICO');
  assert.match(t3Gt20.azioniControllo.join(' '), /docce|aerosol/i);
  assert.match(t3Gt20.azioniControllo.join(' '), /sorveglianza clinica/i);
});

test('LG 2015 Critical Wards & Water-Birth exclusion applies strict < LoD (and < 100 UFC/L) rather than generic 100 UFC/L tolerance', () => {
  // 15 UFC/L would pass <=100 in Table 11, but MUST fail strict < LoD in critical wards/water birth
  const detectedLow = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('c1', '15 UFC/L')],
    metodoLoDUfcL: 10
  });
  assert.equal(detectedLow.tabellaApplicata, 'CRITICI_PARTO_ACQUA');
  assert.equal(detectedLow.fasciaConcentrazione, 'RILEVATA_GE_LOD');
  assert.equal(detectedLow.severitaEsito, 'CRITICO');
  assert.equal(detectedLow.sogliaPrevalenzaSuperata, true);

  // "< 100" when method LoD is 10 UFC/L does not prove absence < LoD -> LOD_NON_DETERMINATO manual check
  const coarseBound = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('c2', '< 100 UFC/L')],
    metodoLoDUfcL: 10
  });
  assert.equal(coarseBound.fasciaConcentrazione, 'LOD_NON_DETERMINATO');
  assert.equal(coarseBound.richiedeValutazioneManuale, true);
  assert.equal(coarseBound.severitaEsito, 'VALUTAZIONE_MANUALE');

  // "< 10 UFC/L" with LoD = 10 and verified absence of cases -> compliant
  const validLod = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('c3', '< 10 UFC/L')],
    metodoLoDUfcL: 10,
    presenzaCasi: 'NO'
  });
  assert.equal(validLod.fasciaConcentrazione, 'NON_RILEVABILE_LT_LOD');
  assert.equal(validLod.severitaEsito, 'CONFORME');
});

test('Table resolution depends on real plant/context rather than priority class, supports multi-plant separation, and detects conflicts', () => {
  // Priority class A/C/D NEVER forces Table 11/6 by itself without matching plant/context
  const hotel = createInitialChecklistData();
  hotel.structure.tipologia = 'recettivo';
  hotel.structure.sottotipoPrioritario = 'ricettiva_alberghiera';
  hotel.structure.classePriorita = 'CLASSE_C';
  hotel.structure.tabellaRiferimento = '';
  assert.equal(resolveApplicableAnalyticalTable(hotel), 'TABELLA_6');
  assert.equal(resolveApplicableAnalyticalTable(hotel, 'TORRE_EVAPORATIVA'), 'TABELLA_7');
  assert.equal(resolveApplicableAnalyticalTable(hotel, 'VASCA_IDROMASSAGGIO'), 'TABELLA_8');

  // Multi-plant hotel with cooling tower + hot tub + water supply evaluates each scope independently
  hotel.structure.legionellaCasiSegnalati = 'NO';
  hotel.coolingTowers.presente = 'SI';
  hotel.otherPlantsPresence.vasche = 'presente';
  hotel.legionellaRows = [
    makeLegRow('w1', '2000', 'IMPIANTO_IDRICO'),
    makeLegRow('w2', '< 100', 'IMPIANTO_IDRICO'),
    makeLegRow('w3', '< 100', 'IMPIANTO_IDRICO'),
    makeLegRow('w4', '< 100', 'IMPIANTO_IDRICO'),
    makeLegRow('w5', '< 100', 'IMPIANTO_IDRICO'), // exact 20% in Table 6
    makeLegRow('ct1', '120000', 'TORRE_EVAPORATIVA'), // Table 7 > 100.000
    makeLegRow('ht1', '1500', 'VASCA_IDROMASSAGGIO') // Table 8 > 1.000
  ];
  const multi = evaluateAnalyticalResultsForSurvey(hotel);
  assert.equal(multi.valutazionePrincipale.tabellaApplicata, 'TABELLA_6');
  assert.equal(multi.valutazionePrincipale.richiedeValutazioneManuale, true);
  assert.equal(multi.valutazioniSecondarie.length, 2);
  const t7 = multi.valutazioniSecondarie.find((e) => e.tabellaApplicata === 'TABELLA_7');
  const t8 = multi.valutazioniSecondarie.find((e) => e.tabellaApplicata === 'TABELLA_8');
  assert.equal(t7?.fasciaConcentrazione, 'OLTRE_100000');
  assert.equal(t8?.vascaDettaglio?.sospensioneUtilizzoGestioneQualificata.richiestaSospensioneImmediata, true);

  // Conflict warning if user forces Tabella 11 on non-healthcare hotel
  hotel.structure.tabellaRiferimento = 'TABELLA_11';
  const conflictDiags = validateSurveyState(hotel);
  assert.ok(conflictDiags.some((d) => d.code === 'CONFLITTO-TABELLA-IMPIANTO'));
  assert.ok(conflictDiags.some((d) => d.code === 'PARITA-SOGLIA-PREVALENZA'));
});

test('buildWordReportModel exposes all 15 ISTISAN event fields, flags incomplete surveys, and validateSurveyState flags EFFICACE without evidence', () => {
  const demo = createDemoChecklistData();
  const demoModel = buildWordReportModel(demo);

  assert.equal(demoModel.cap6.istisanSummary.isIncompleta, false);
  assert.ok(demoModel.cap6.tabellaValutazione.length >= 1);

  for (const row of demoModel.cap6.tabellaValutazione) {
    assert.ok(row.pericolo.trim().length > 0, 'pericolo missing');
    assert.ok(row.eventoPericoloso.trim().length > 0, 'eventoPericoloso missing');
    assert.ok(row.evidenza.trim().length > 0, 'evidenza missing');
    assert.ok(row.pIniziale.trim().length > 0, 'pIniziale missing');
    assert.ok(row.gIniziale.trim().length > 0, 'gIniziale missing');
    assert.ok(row.rIniziale.trim().length > 0, 'rIniziale missing');
    assert.ok(row.misureControllo.trim().length > 0, 'misureControllo missing');
    assert.ok(row.validazione.trim().length > 0, 'validazione missing');
    assert.ok(row.pRivalutata.trim().length > 0, 'pRivalutata missing');
    assert.ok(row.gRivalutata.trim().length > 0, 'gRivalutata missing');
    assert.ok(row.rRivalutato.trim().length > 0, 'rRivalutato missing');
    assert.ok(row.azioniMiglioramento.trim().length > 0, 'azioniMiglioramento missing');
    assert.ok(row.responsabile.trim().length > 0, 'responsabile missing');
    assert.ok(row.scadenza.trim().length > 0, 'scadenza missing');
    assert.ok(row.rischioAtteso.trim().length > 0, 'rischioAtteso missing');
  }

  assert.ok(
    demoModel.cap6.tabellaValutazione.some((r) => r.rischioAtteso.includes('Previsione non ancora raggiunta')),
    'Unfinished improvement forecast must explicitly state Previsione non ancora raggiunta'
  );

  // Incomplete initial survey must stay INCOMPLETO and show exact incomplete message in Word model
  const initial = createInitialChecklistData();
  const initialIstisan = calculateIstisanRisk(initial);
  assert.equal(initialIstisan.livelloRischio, 'INCOMPLETO');
  assert.equal(initialIstisan.pericoli.length, 4);
  for (const domain of initialIstisan.pericoli) {
    assert.equal(domain.level, 'INCOMPLETO', `Unverified domain ${domain.id} must be INCOMPLETO, never BASSO`);
  }
  const initialModel = buildWordReportModel(initial);
  assert.equal(initialModel.cap6.istisanSummary.isIncompleta, true);
  assert.equal(initialModel.cap6.istisanSummary.livello, 'INCOMPLETO');
  assert.equal(initialModel.cap6.istisanSummary.livelloLabel, INCOMPLETE_EVALUATION_MESSAGE);
  assert.equal(initialModel.cap6.istisanSummary.punteggio, null);

  // Clearing documentary + instrumental evidence on a measure marked EFFICACE triggers ISTISAN-MISURA-SENZA-EVIDENZA
  const tampered = createDemoChecklistData();
  assert.ok(tampered.threeStageRiskNodes?.length);
  tampered.threeStageRiskNodes = tampered.threeStageRiskNodes.map((n, idx) =>
    idx === 0
      ? {
          ...n,
          giudizioEfficaciaMisura: 'EFFICACE',
          evidenzaDocumentaleMisura: '',
          evidenzaStrumentaleMisura: ''
        }
      : n
  );
  const tamperedDiags = validateSurveyState(tampered);
  assert.ok(tamperedDiags.some((d) => d.code === 'ISTISAN-MISURA-SENZA-EVIDENZA'));
});

test('PARTE A - Allegato 12 LG 2015: 4-state handling, no green when incomplete, provisional metrics, NA motivation, separation from ISTISAN 22/32', () => {
  // 1. Missing/blank answers are NEVER treated as SI and NEVER produce a definitive VERDE level
  const partialAnswers: Record<string, FrItemState> = {
    'FR.AF.1': { risposta: 'SI', note: '' },
    'FR.AF.2': { risposta: 'SI', note: '' },
    'FR.AF.3': { risposta: 'NA', note: 'Assenza serbatoi di accumulo AFS' },
    // FR.AF.4 missing, FR.AF.5 explicit NON_VERIFICATO, FR.AF.6 blank ''
    'FR.AF.5': { risposta: 'NON_VERIFICATO', note: '' },
    'FR.AF.6': { risposta: '', note: '' }
  };
  const partialAf = calculatePlantRisk('FR_AF', partialAnswers, true);
  assert.equal(partialAf.siCount, 2);
  assert.equal(partialAf.noCount, 0);
  assert.equal(partialAf.naCount, 1);
  assert.equal(partialAf.nonVerificatoCount, 3);
  assert.equal(partialAf.unansweredCount, 3);
  assert.equal(partialAf.applicableCount, 5);
  assert.equal(partialAf.answeredApplicableCount, 2);
  assert.equal(partialAf.completionPercentage, 50);
  assert.equal(partialAf.level, 'NON_VALUTABILE');
  assert.notEqual(partialAf.level, 'VERDE');
  assert.equal(partialAf.isDefinitive, false);
  assert.equal(partialAf.definitiveLevelImpossible, true);
  assert.ok(partialAf.definitiveLevelImpossibleReason?.includes('3'));
  assert.equal(partialAf.provisionalLevel, 'VERDE');
  assert.match(partialAf.provisionalLevelLabel || '', /Provvisorio/i);

  // 2. Zero answered applicable items -> 0% completion, no provisional level, not VERDE
  const emptyAc = calculatePlantRisk('FR_AC', {}, true);
  assert.equal(emptyAc.siCount, 0);
  assert.equal(emptyAc.noCount, 0);
  assert.equal(emptyAc.naCount, 0);
  assert.equal(emptyAc.nonVerificatoCount, 7);
  assert.equal(emptyAc.completionPercentage, 0);
  assert.equal(emptyAc.level, 'NON_VALUTABILE');
  assert.equal(emptyAc.provisionalLevel, null);
  assert.equal(emptyAc.provisionalLevelLabel, null);
  assert.equal(emptyAc.definitiveLevelImpossible, true);

  // 3. Complete verification (0 non-verificati) produces definitive level and 100% completion
  const completeAf: Record<string, FrItemState> = {
    'FR.AF.1': { risposta: 'SI', note: '' },
    'FR.AF.2': { risposta: 'SI', note: '' },
    'FR.AF.3': { risposta: 'NA', note: 'Nessun accumulo AFS presente' },
    'FR.AF.4': { risposta: 'SI', note: '' },
    'FR.AF.5': { risposta: 'NO', note: 'Temperatura AFS > 20 °C' },
    'FR.AF.6': { risposta: 'SI', note: '' }
  };
  const evalCompleteAf = calculatePlantRisk('FR_AF', completeAf, true);
  assert.equal(evalCompleteAf.siCount, 4);
  assert.equal(evalCompleteAf.noCount, 1);
  assert.equal(evalCompleteAf.naCount, 1);
  assert.equal(evalCompleteAf.nonVerificatoCount, 0);
  assert.equal(evalCompleteAf.completionPercentage, 100);
  assert.equal(evalCompleteAf.level, 'VERDE');
  assert.equal(evalCompleteAf.isDefinitive, true);
  assert.equal(evalCompleteAf.definitiveLevelImpossible, false);
  assert.equal(evalCompleteAf.provisionalLevel, null);

  // 4. NA without technical motivation triggers diagnostic ERROR on the FR code (FR.AF.3)
  const surveyNa = createInitialChecklistData();
  surveyNa.frAnswers['FR.AF.3'] = { risposta: 'NA', note: '' };
  const diagsNa = validateSurveyState(surveyNa);
  assert.ok(
    diagsNa.some(
      (d) =>
        d.code === 'FR.AF.3' &&
        d.severity === 'ERROR' &&
        d.targetId === 'fr-FR.AF.3' &&
        /obbligatorio motivare/i.test(d.message)
    )
  );

  // 5. Allegato 12 remains strictly independent of ISTISAN 22/32 three-stage risk nodes
  const withHighIstisan = createInitialChecklistData();
  withHighIstisan.frAnswers = { ...completeAf };
  withHighIstisan.threeStageRiskNodes = [
    recalculateThreeStageNode({
      ...createEmptyThreeStageNode('nodo-sep'),
      sistemaInteressato: 'Rete AFS',
      componente: 'Serbatoio',
      pericolo: 'Biologico',
      eventoPericoloso: 'Proliferazione',
      evidenzaIniziale: 'Rilievo 25 °C',
      probabilitaIniziale: 5,
      gravitaIniziale: 5
    })
  ];
  const afAfterIstisan = calculatePlantRisk('FR_AF', withHighIstisan.frAnswers, true);
  assert.equal(afAfterIstisan.level, 'VERDE');
  assert.equal(afAfterIstisan.noCount, 1);
});

test('PARTE B - New survey has NO precompiled three-stage risk nodes, examples stay isolated from Word/DVR, and recalculateThreeStageNode keeps stages distinct', () => {
  // 1. New survey and blank reset start with 0 precompiled three-stage risk nodes
  const freshSurvey = createInitialChecklistData();
  assert.deepEqual(freshSurvey.threeStageRiskNodes, []);
  assert.equal(createDefaultThreeStageNodes().length, 0);
  assert.equal(createBlankResetChecklistData().threeStageRiskNodes?.length, 0);

  // 2. Didactic examples are strictly flagged isExample=true and NEVER included in ISTISAN, Word, or HTML outputs
  const examples = getDidacticExampleThreeStageNodes();
  assert.ok(examples.length >= 2);
  assert.ok(examples.every((ex) => ex.isExample === true));

  const surveyWithInjectedExamples = createInitialChecklistData();
  surveyWithInjectedExamples.threeStageRiskNodes = examples;

  const istisanWithExamplesOnly = calculateIstisanRisk(surveyWithInjectedExamples);
  assert.equal(istisanWithExamplesOnly.isIncompleta, true);
  assert.equal(istisanWithExamplesOnly.livelloRischio, 'INCOMPLETO');
  assert.equal(istisanWithExamplesOnly.punteggioRischio, null);

  const wordModelWithExamplesOnly = buildWordReportModel(surveyWithInjectedExamples);
  assert.equal(wordModelWithExamplesOnly.cap6.tabellaValutazione.length, 0);
  assert.ok(!wordModelWithExamplesOnly.cap6.tabellaValutazione.some((r) => r.sistemaId.startsWith('esempio-')));

  const htmlWithExamplesOnly = generateStandaloneHtml(
    surveyWithInjectedExamples,
    calculatePlantRisk('FR_AF', surveyWithInjectedExamples.frAnswers, true),
    calculatePlantRisk('FR_AC', surveyWithInjectedExamples.frAnswers, true),
    calculatePlantRisk('FR_TC', surveyWithInjectedExamples.frAnswers, false),
    calculatePlantRisk('FR_IA', surveyWithInjectedExamples.frAnswers, false),
    calculatePlantRisk('FR_ALTRI', surveyWithInjectedExamples.frAnswers, false),
    []
  );
  assert.match(htmlWithExamplesOnly, /Nessun evento pericoloso ancora inserito/i);
  assert.ok(!htmlWithExamplesOnly.includes('esempio-acs'));

  // 3. recalculateThreeStageNode: never applies C-based reduction, requires evidence for control effectiveness & P reduction, keeps R0 / R_riv / R_att distinct
  const noEvidenceReduction = recalculateThreeStageNode({
    ...createEmptyThreeStageNode('nodo-check-ev'),
    sistemaInteressato: 'Rete ACS',
    componente: 'Bollitore 1',
    pericolo: 'Biologico (Legionella spp.)',
    eventoPericoloso: 'Stratificazione termica',
    evidenzaIniziale: 'Sonda fondo bollitore 43 °C',
    probabilitaIniziale: 4,
    gravitaIniziale: 5,
    motivazioneIniziale: 'Temperatura in fascia critica',
    efficaciaControlloC: 3, // Legacy C must NOT reduce probability automatically
    misuraControllo: 'Controllo termico',
    giudizioEfficaciaMisura: 'NON_VERIFICATA',
    evidenzaDocumentaleMisura: '',
    evidenzaStrumentaleMisura: '',
    probabilitaRivalutata: 2, // Reduction attempted without verified/effective control
    gravitaRivalutata: 5,
    probabilitaPostIntervento: 1,
    gravitaPostIntervento: 4,
    azioneMiglioramento: 'Installazione pompa destratificatrice',
    statoAttuazioneMiglioramento: 'PROGRAMMATA'
  });
  assert.equal(noEvidenceReduction.rischioIniziale, 20);
  assert.equal(noEvidenceReduction.livelloIniziale, 'ELEVATO');
  assert.equal(noEvidenceReduction.rischioRivalutato, 10);
  assert.equal(noEvidenceReduction.rischioResiduo, 10);
  assert.equal(noEvidenceReduction.livelloRivalutato, 'ALTO');
  assert.equal(noEvidenceReduction.rischioPostIntervento, 4);
  assert.equal(noEvidenceReduction.livelloPostIntervento, 'MEDIO');
  assert.equal(noEvidenceReduction.efficaciaConEvidenza, false);
  assert.equal(noEvidenceReduction.rischioAttesoNonAncoraRaggiunto, true);
  assert.ok(
    (noEvidenceReduction.misuraValidazioneAvvisi || []).some((m) => /Riduzione della probabilità/i.test(m)),
    'Must warn when probabilitaRivalutata < probabilitaIniziale with unverified/ineffective control'
  );

  // 4. Legacy saved node is preserved cleanly without losing existing user data
  const legacySavedNode = recalculateThreeStageNode({
    nodoId: 'legacy-1',
    nomeNodo: 'Nodo storico personalizzato',
    descrizionePericolo: 'Evento già salvato in vecchio sopralluogo',
    probabilitaIniziale: 4,
    gravitaIniziale: 4,
    rischioIniziale: 16,
    livelloIniziale: 'ELEVATO',
    efficaciaControlloC: 2,
    misuraControllo: 'Spurgo settimanale documentato',
    probabilitaResidua: 3,
    rischioResiduo: 12,
    livelloResiduo: 'ALTO',
    azioneMiglioramento: 'Coibentazione montante',
    probabilitaPostIntervento: 2,
    rischioPostIntervento: 8,
    livelloPostIntervento: 'MEDIO'
  });
  assert.equal(legacySavedNode.nodoId, 'legacy-1');
  assert.equal(legacySavedNode.nomeNodo, 'Nodo storico personalizzato');
  assert.equal(legacySavedNode.eventoPericoloso, 'Evento già salvato in vecchio sopralluogo');
  assert.equal(legacySavedNode.rischioIniziale, 16);
  assert.equal(legacySavedNode.probabilitaRivalutata, 3);
  assert.equal(legacySavedNode.gravitaRivalutata, 4);
  assert.equal(legacySavedNode.rischioRivalutato, 12);
  assert.equal(legacySavedNode.rischioPostIntervento, 8);
});


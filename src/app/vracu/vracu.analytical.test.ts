import { test } from 'vitest';
import assert from 'node:assert/strict';

import {
  DEFAULT_ALERT_THRESHOLDS,
  LEAD_NORMATIVE_CRITERIA
} from './vracu.constants';
import {
  parseAnalyticalReading,
  parseLegionellaSampleReading,
  evaluateSampleConformity,
  getDefaultLegionellaLimit,
  resolveLeadNormativeCriterion,
  calculateLeadAssessment,
  evaluateLegionellaInternalAlerts
} from './vracu.analytical';
import {
  evaluateTable6,
  evaluateTable7,
  evaluateTable8,
  evaluateTable11,
  evaluateCriticalWardAndWaterBirth,
  evaluateAnalyticalResultsForSurvey,
  calculateLotPrevalence
} from './vracu.analytical-tables';
import {
  createInitialChecklistData,
  createDemoChecklistData,
  sanitizeAlertThresholds,
  calculateIstisanRisk,
  calculatePlantRisk,
  calculateSamplingPointsPlan,
  validateSurveyState,
  recalculateSurveyForAlertThresholds,
  syncRecommendedPointsToSection88
} from './vracu.logic';
import { buildWordReportModel } from './vracu.word-model';
import { generateStandaloneHtml } from './vracu.html-export';
import { LegionellaSamplingRow, LeadSamplingRow } from './vracu.types';

function makeLegRow(
  id: string,
  valoreRilevato: string,
  overrides: Partial<LegionellaSamplingRow> = {}
): LegionellaSamplingRow {
  return {
    id,
    puntoPrelievo: `Punto ${id}`,
    circuito: 'ACS',
    tipologiaPrelievo: 'dopo_scorrimento',
    tempPrelievo: '50',
    configurazione: 'con_terminale',
    parametroRicercato: 'legionella_spp',
    valoreRilevato,
    limiteRiferimento: '≤ 100 UFC/L',
    esitoConformita: '',
    ...overrides
  };
}

function makeLeadRow(
  id: string,
  valoreRilevatoUgL: string,
  overrides: Partial<LeadSamplingRow> = {}
): LeadSamplingRow {
  return {
    id,
    puntoPrelievo: `Rubinetto ${id}`,
    circuito: 'AFS',
    tempoRistagnoOre: '4h',
    valoreRilevatoUgL,
    limiteUgL: '10 µg/L',
    esitoConformita: '',
    noteAzioni: '',
    ...overrides
  };
}

// =============================================================================
// SEZIONE 2.5 — TEST OBBLIGATORI DEL PARSER ANALITICO CENTRALIZZATO
// =============================================================================

test('2.5 Parser obbligatorio: tutti i 15 casi richiesti e negazioni prima delle espressioni positive', () => {
  // 1. "non presente" -> Negativo qualitativo (MAI positivo!)
  const nonPresente = parseAnalyticalReading('non presente');
  assert.equal(nonPresente.rawValue, 'non presente');
  assert.equal(nonPresente.interpretationStatus, 'NEGATIVO_QUALITATIVO');
  assert.equal(nonPresente.qualitativePolarity, 'NEGATIVO');
  assert.equal(nonPresente.isValidForCalculation, true);
  assert.equal(nonPresente.requiresManualVerification, false);
  assert.equal(evaluateSampleConformity('non presente', '≤ 100 UFC/L', false), 'conforme');

  // 2. "presente" -> Positivo qualitativo
  const presente = parseAnalyticalReading('presente');
  assert.equal(presente.rawValue, 'presente');
  assert.equal(presente.interpretationStatus, 'POSITIVO_QUALITATIVO');
  assert.equal(presente.qualitativePolarity, 'POSITIVO');
  assert.equal(presente.numericValue, null);
  assert.equal(presente.isValidForCalculation, true);
  assert.equal(evaluateSampleConformity('presente', '≤ 100 UFC/L', false), 'superamento');

  // 3. "non rilevato" -> Non rilevato / Negativo qualitativo
  const nonRilevato = parseAnalyticalReading('non rilevato');
  assert.equal(nonRilevato.interpretationStatus, 'NON_RILEVATO');
  assert.equal(nonRilevato.qualitativePolarity, 'NEGATIVO');
  assert.equal(nonRilevato.isValidForCalculation, true);
  assert.equal(nonRilevato.requiresManualVerification, false);
  assert.equal(evaluateSampleConformity('non rilevato', '≤ 100 UFC/L', false), 'conforme');

  // 4. "rilevato" -> Positivo qualitativo
  const rilevato = parseAnalyticalReading('rilevato');
  assert.equal(rilevato.interpretationStatus, 'POSITIVO_QUALITATIVO');
  assert.equal(rilevato.qualitativePolarity, 'POSITIVO');
  assert.equal(rilevato.numericValue, null);
  assert.equal(evaluateSampleConformity('rilevato', '≤ 100 UFC/L', false), 'superamento');

  // 5. "0 UFC/L" -> Valore numerico zero
  const zeroUfc = parseAnalyticalReading('0 UFC/L');
  assert.equal(zeroUfc.rawValue, '0 UFC/L');
  assert.equal(zeroUfc.interpretationStatus, 'VALORE_ZERO');
  assert.equal(zeroUfc.operator, '=');
  assert.equal(zeroUfc.numericValue, 0);
  assert.equal(zeroUfc.unit, 'UFC/L');
  assert.equal(zeroUfc.isValidForCalculation, true);
  assert.equal(evaluateSampleConformity('0 UFC/L', '≤ 100 UFC/L', false), 'conforme');

  // 6. "100 UFC/L" -> Valore numerico esatto
  const exact100 = parseAnalyticalReading('100 UFC/L');
  assert.equal(exact100.interpretationStatus, 'VALORE_ESATTO');
  assert.equal(exact100.operator, '=');
  assert.equal(exact100.numericValue, 100);
  assert.equal(exact100.lowerBound, 100);
  assert.equal(exact100.upperBound, 100);
  assert.equal(exact100.unit, 'UFC/L');
  assert.equal(exact100.isValidForCalculation, true);
  assert.equal(evaluateSampleConformity('100 UFC/L', '≤ 100 UFC/L', false), 'conforme');
  assert.equal(evaluateSampleConformity('100 UFC/L', '< 100 UFC/L', false), 'superamento');

  // 7. "<100 UFC/L" -> Intervallo censurato (<)
  const lt100 = parseAnalyticalReading('<100 UFC/L');
  assert.equal(lt100.interpretationStatus, 'MINORE_SOGLIA');
  assert.equal(lt100.operator, '<');
  assert.equal(lt100.numericValue, null);
  assert.equal(lt100.upperBound, 100);
  assert.equal(lt100.upperBoundInclusive, false);
  assert.equal(lt100.isCensoredInterval, true);
  assert.equal(lt100.unit, 'UFC/L');
  assert.equal(evaluateSampleConformity('<100 UFC/L', '< 100 UFC/L', false), 'conforme');

  // 8. "≤100 UFC/L" -> Intervallo censurato (<=)
  const lte100 = parseAnalyticalReading('≤100 UFC/L');
  assert.equal(lte100.interpretationStatus, 'MINORE_UGUALE_SOGLIA');
  assert.equal(lte100.operator, '<=');
  assert.equal(lte100.numericValue, null);
  assert.equal(lte100.upperBound, 100);
  assert.equal(lte100.upperBoundInclusive, true);
  assert.equal(lte100.isCensoredInterval, true);
  assert.equal(evaluateSampleConformity('≤100 UFC/L', '≤ 100 UFC/L', false), 'conforme');
  // ≤ 100 rispetto a limite stretto < 100: potrebbe essere 100 -> verifica manuale!
  assert.equal(evaluateSampleConformity('≤100 UFC/L', '< 100 UFC/L', false), 'verifica_manuale');

  // 9. ">1000 UFC/L" -> Intervallo inferiore aperto (>)
  const gt1000 = parseAnalyticalReading('>1000 UFC/L');
  assert.equal(gt1000.interpretationStatus, 'MAGGIORE_SOGLIA');
  assert.equal(gt1000.operator, '>');
  assert.equal(gt1000.lowerBound, 1000);
  assert.equal(gt1000.lowerBoundInclusive, false);
  assert.equal(gt1000.isCensoredInterval, true);
  assert.equal(evaluateSampleConformity('>1000 UFC/L', '≤ 1000 UFC/L', false), 'superamento');

  // 10. "≥1000 UFC/L" -> Intervallo inferiore chiuso (>=)
  const gte1000 = parseAnalyticalReading('≥1000 UFC/L');
  assert.equal(gte1000.interpretationStatus, 'MAGGIORE_UGUALE_SOGLIA');
  assert.equal(gte1000.operator, '>=');
  assert.equal(gte1000.lowerBound, 1000);
  assert.equal(gte1000.lowerBoundInclusive, true);
  assert.equal(gte1000.isCensoredInterval, true);
  assert.equal(evaluateSampleConformity('≥1000 UFC/L', '< 1000 UFC/L', false), 'superamento');
  assert.equal(evaluateSampleConformity('≥1000 UFC/L', '≤ 1000 UFC/L', false), 'verifica_manuale');

  // 11. "<LOD" con LoD noto (sia da parametro che inline)
  const ltLodKnown = parseAnalyticalReading('<LOD', { lod: 10 });
  assert.equal(ltLodKnown.interpretationStatus, 'CENSURATO_LOD_NOTO');
  assert.equal(ltLodKnown.operator, '<');
  assert.equal(ltLodKnown.upperBound, 10);
  assert.equal(ltLodKnown.upperBoundInclusive, false);
  assert.equal(ltLodKnown.isCensoredInterval, true);
  assert.equal(ltLodKnown.isValidForCalculation, true);
  assert.equal(ltLodKnown.requiresManualVerification, false);
  assert.equal(evaluateSampleConformity('<LOD', '< LoD (assenza)', false, undefined, { lod: 10 }), 'conforme');

  const ltLodInline = parseAnalyticalReading('< LoD (10 UFC/L)');
  assert.equal(ltLodInline.interpretationStatus, 'CENSURATO_LOD_NOTO');
  assert.equal(ltLodInline.upperBound, 10);
  assert.equal(ltLodInline.isValidForCalculation, true);

  // 12. "<LOD" senza LoD noto -> Non determinabile quantitativamente
  const ltLodUnknown = parseAnalyticalReading('<LOD');
  assert.equal(ltLodUnknown.interpretationStatus, 'CENSURATO_LOD_IGNOTO');
  assert.equal(ltLodUnknown.upperBound, null);
  assert.equal(ltLodUnknown.isCensoredInterval, true);
  assert.equal(ltLodUnknown.isValidForCalculation, false);
  assert.equal(ltLodUnknown.requiresManualVerification, true);
  assert.equal(evaluateSampleConformity('<LOD', '≤ 100 UFC/L', false), 'verifica_manuale');

  // 13. "in analisi" -> In attesa
  const pending = parseAnalyticalReading('in analisi');
  assert.equal(pending.interpretationStatus, 'IN_ATTESA');
  assert.equal(pending.isValidForCalculation, false);
  assert.equal(evaluateSampleConformity('in analisi', '≤ 100 UFC/L', false), 'in_attesa');

  // 14. Campo vuoto -> Dato mancante
  const empty = parseAnalyticalReading('   ');
  assert.equal(empty.interpretationStatus, 'DATO_MANCANTE');
  assert.equal(empty.isValidForCalculation, false);
  assert.equal(evaluateSampleConformity('', '≤ 100 UFC/L', false), '');

  // 15. "ND" / "N.D." ambiguo -> Non interpretabile senza chiarimento
  for (const ambiguous of ['ND', 'N.D.', 'n.d.', 'nd']) {
    const parsed = parseAnalyticalReading(ambiguous);
    assert.equal(
      parsed.interpretationStatus,
      'NON_INTERPRETABILE',
      `Expected NON_INTERPRETABILE for "${ambiguous}"`
    );
    assert.equal(parsed.isValidForCalculation, false);
    assert.equal(parsed.requiresManualVerification, true);
    assert.equal(evaluateSampleConformity(ambiguous, '≤ 100 UFC/L', false), 'verifica_manuale');
  }
});

test('2.5 Parser esteso: virgole decimali, separatori migliaia, spazi, unità, notazione scientifica, intervalli e input malformati', () => {
  // Virgola decimale (Piombo e microbiologia)
  const leadComma = parseAnalyticalReading('12,5 µg/L', { expectedUnit: 'µg/L' });
  assert.equal(leadComma.interpretationStatus, 'VALORE_ESATTO');
  assert.equal(leadComma.numericValue, 12.5);
  assert.equal(leadComma.unit, 'µg/L');
  assert.equal(leadComma.requiresManualVerification, false);

  // Separatori delle migliaia (punto italiano, spazio, virgola anglosassone)
  assert.equal(parseAnalyticalReading('1.500 UFC/L').numericValue, 1500);
  assert.equal(parseAnalyticalReading('10.000 UFC/L').numericValue, 10000);
  assert.equal(parseAnalyticalReading('100.001 UFC/L').numericValue, 100001);
  assert.equal(parseAnalyticalReading('1 200 UFC/L').numericValue, 1200);
  assert.equal(parseAnalyticalReading('1,500 UFC/L').numericValue, 1500);

  // Spazi multipli e sinonimi di unità (CFU/L compatibile con UFC/L, ug/l -> µg/L)
  const spaced = parseAnalyticalReading('   ≤    100    CFU/L   ', { expectedUnit: 'UFC/L' });
  assert.equal(spaced.interpretationStatus, 'MINORE_UGUALE_SOGLIA');
  assert.equal(spaced.upperBound, 100);
  assert.equal(spaced.unit, 'CFU/L');
  assert.equal(spaced.requiresManualVerification, false);
  assert.equal(spaced.rawValue, '   ≤    100    CFU/L   ');

  const asciiUg = parseAnalyticalReading('4,8 ug/l', { expectedUnit: 'µg/L' });
  assert.equal(asciiUg.numericValue, 4.8);
  assert.equal(asciiUg.unit, 'µg/L');

  // Unità incompatibile con quella attesa -> flag verifica manuale
  const wrongUnit = parseAnalyticalReading('50 UFC/100 mL', { expectedUnit: 'UFC/L' });
  assert.equal(wrongUnit.unit, 'UFC/100 mL');
  assert.equal(wrongUnit.requiresManualVerification, true);
  assert.equal(evaluateSampleConformity('50 UFC/100 mL', '≤ 100 UFC/L', false), 'verifica_manuale');

  const leadMgUnit = parseAnalyticalReading('0,01 mg/L', { expectedUnit: 'µg/L' });
  assert.equal(leadMgUnit.unit, 'mg/L');
  assert.equal(leadMgUnit.requiresManualVerification, true);
  assert.equal(evaluateSampleConformity('0,01 mg/L', '10 µg/L', true), 'verifica_manuale');

  // Notazione scientifica
  const sci = parseAnalyticalReading('1,5e3 UFC/L');
  assert.equal(sci.interpretationStatus, 'VALORE_ESATTO');
  assert.equal(sci.numericValue, 1500);

  // Intervallo esplicito
  const range = parseAnalyticalReading('200 - 500 UFC/L');
  assert.equal(range.interpretationStatus, 'INTERVALLO');
  assert.equal(range.lowerBound, 200);
  assert.equal(range.upperBound, 500);
  assert.equal(evaluateSampleConformity('200 - 500 UFC/L', '≤ 100 UFC/L', false), 'superamento');
  assert.equal(evaluateSampleConformity('50 - 150 UFC/L', '≤ 100 UFC/L', false), 'verifica_manuale');

  // Non determinato / non determinabile / annullato
  const nonDet = parseAnalyticalReading('non determinato');
  assert.equal(nonDet.interpretationStatus, 'NON_DETERMINATO');
  assert.equal(nonDet.requiresManualVerification, true);
  assert.equal(evaluateSampleConformity('non determinato', '≤ 100 UFC/L', false), 'verifica_manuale');

  const cancelled = parseAnalyticalReading('campione annullato');
  assert.equal(cancelled.interpretationStatus, 'NON_DETERMINATO');
  assert.equal(cancelled.isValidForCalculation, false);

  // Input malformati o contraddittori -> NON_INTERPRETABILE
  for (const bad of ['12..5 UFC/L', '< > 100', '-50 UFC/L', 'presente / non rilevato', 'valore xyz', '∞ UFC/L']) {
    const p = parseAnalyticalReading(bad);
    assert.equal(
      p.interpretationStatus,
      'NON_INTERPRETABILE',
      `Expected NON_INTERPRETABILE for "${bad}"`
    );
    assert.equal(p.requiresManualVerification, true);
    assert.equal(evaluateSampleConformity(bad, '≤ 100 UFC/L', false), 'verifica_manuale');
  }

  // Negazioni composte non devono mai scattare come positive
  for (const neg of ['assenza di Legionella', 'non rilevabile', 'non rilevata', 'non presente', 'negativo']) {
    const p = parseAnalyticalReading(neg);
    assert.equal(p.qualitativePolarity, 'NEGATIVO', `Expected NEGATIVO for "${neg}"`);
    assert.equal(p.isValidForCalculation, true);
    assert.equal(evaluateSampleConformity(neg, '≤ 100 UFC/L', false), 'conforme');
  }
});

// =============================================================================
// SEZIONE 3 — SEPARAZIONE LIVELLI A/B/C, STALE ESITO, PREVALENZA, PIOMBO
// =============================================================================

test('3.1 Separazione rigorosa Livello A / B / C: modificare soglie interne NON altera mai tabelle 6/7/8/11, reparti critici, prevalenza o Piombo', () => {
  const strictCustom = sanitizeAlertThresholds({
    acsErogazioneMinC: 55,
    acsRicircoloMinC: 54,
    acsAccumuloMinC: 62,
    afsMaxC: 18,
    legionellaOrdinarioUfcL: 250,
    legionellaCriticoUfcL: 20
  });
  const looseCustom = sanitizeAlertThresholds({
    legionellaOrdinarioUfcL: 50000,
    legionellaCriticoUfcL: 5000
  });

  // getDefaultLegionellaLimit è invariante rispetto alle soglie interne
  for (const th of [DEFAULT_ALERT_THRESHOLDS, strictCustom, looseCustom]) {
    assert.equal(getDefaultLegionellaLimit('TABELLA_6', 'NO', th), '≤ 100 UFC/L');
    assert.equal(getDefaultLegionellaLimit('TABELLA_7', 'NO', th), '≤ 1.000 UFC/L');
    assert.equal(getDefaultLegionellaLimit('TABELLA_8', 'NO', th), '≤ 100 UFC/L');
    assert.equal(getDefaultLegionellaLimit('TABELLA_11', 'NO', th), '≤ 100 UFC/L');
    assert.equal(getDefaultLegionellaLimit('TABELLA_11', 'SI', th), '< LoD (assenza; < 100 UFC/L)');
  }

  // evaluateSampleConformity è invariante rispetto alle soglie interne
  assert.equal(evaluateSampleConformity('600 UFC/L', '≤ 100 UFC/L', false, strictCustom), 'superamento');
  assert.equal(evaluateSampleConformity('600 UFC/L', '≤ 100 UFC/L', false, looseCustom), 'superamento');
  assert.equal(evaluateSampleConformity('80 UFC/L', '≤ 100 UFC/L', false, strictCustom), 'conforme');
  assert.equal(evaluateSampleConformity('80 UFC/L', '≤ 100 UFC/L', false, looseCustom), 'conforme');

  // evaluateAnalyticalResultsForSurvey: stessa fascia/severità/prevalenza sotto tutte le soglie interne,
  // ma avvisiSogliaInterna si attiva SOLO sotto strictCustom (soglia interna 250 UFC/L)
  const rows = [makeLegRow('1', '600 UFC/L'), makeLegRow('2', '< 100 UFC/L')];
  const surveyBase = createInitialChecklistData();
  surveyBase.structure.tipologia = 'recettivo';
  surveyBase.structure.tabellaRiferimento = 'TABELLA_6';
  surveyBase.structure.legionellaCasiSegnalati = 'NO';
  surveyBase.legionellaRows = rows;

  const evalDefault = evaluateAnalyticalResultsForSurvey(surveyBase, DEFAULT_ALERT_THRESHOLDS);
  const evalStrict = evaluateAnalyticalResultsForSurvey(surveyBase, strictCustom);
  const evalLoose = evaluateAnalyticalResultsForSurvey(surveyBase, looseCustom);

  assert.equal(evalDefault.valutazionePrincipale.fasciaConcentrazione, 'TRA_101_1000');
  assert.equal(evalStrict.valutazionePrincipale.fasciaConcentrazione, evalDefault.valutazionePrincipale.fasciaConcentrazione);
  assert.equal(evalLoose.valutazionePrincipale.fasciaConcentrazione, evalDefault.valutazionePrincipale.fasciaConcentrazione);
  assert.equal(evalStrict.valutazionePrincipale.severitaEsito, evalDefault.valutazionePrincipale.severitaEsito);
  assert.equal(evalLoose.valutazionePrincipale.severitaEsito, evalDefault.valutazionePrincipale.severitaEsito);
  assert.equal(evalDefault.avvisiSogliaInterna.length, 0);
  assert.equal(evalStrict.avvisiSogliaInterna.length, 1);
  assert.equal(evalStrict.avvisiSogliaInterna[0].valoreOriginale, '600 UFC/L');
  assert.equal(evalLoose.avvisiSogliaInterna.length, 0);

  // calculateLotPrevalence: conteggio e percentuale normativi identici; avvisiSogliaInterna separato
  const prevDefault = calculateLotPrevalence(rows, 'TABELLA_6', 'CLASSE_C', DEFAULT_ALERT_THRESHOLDS, { presenzaCasi: 'NO' });
  const prevStrict = calculateLotPrevalence(rows, 'TABELLA_6', 'CLASSE_C', strictCustom, { presenzaCasi: 'NO' });
  const prevLoose = calculateLotPrevalence(rows, 'TABELLA_6', 'CLASSE_C', looseCustom, { presenzaCasi: 'NO' });
  assert.equal(prevStrict.positiviConta, prevDefault.positiviConta);
  assert.equal(prevLoose.positiviConta, prevDefault.positiviConta);
  assert.equal(prevStrict.percentualePositivi, prevDefault.percentualePositivi);
  assert.equal(prevStrict.avvisiSogliaInterna?.length, 1);
  assert.equal(prevLoose.avvisiSogliaInterna?.length, 0);

  // evaluateLegionellaInternalAlerts: genera avvisi di livello C con valore originale preservato
  const internalAlerts = evaluateLegionellaInternalAlerts(rows, 'TABELLA_6', 'NO', strictCustom);
  assert.equal(internalAlerts.length, 1);
  assert.equal(internalAlerts[0].valoreOriginale, '600 UFC/L');
  assert.match(internalAlerts[0].notaSeparazione, /Livello C/i);
});

test('3.2 Eliminazione fallback su esitoConformita stantio e transizioni di stato sullo stesso campione', () => {
  // 1. Transizione superamento -> conforme
  assert.equal(evaluateSampleConformity('1500 UFC/L', '≤ 100 UFC/L', false), 'superamento');
  assert.equal(evaluateSampleConformity('< 100 UFC/L', '≤ 100 UFC/L', false), 'conforme');

  // 2. Transizione conforme -> superamento
  assert.equal(evaluateSampleConformity('non rilevato', '≤ 100 UFC/L', false), 'conforme');
  assert.equal(evaluateSampleConformity('1500 UFC/L', '≤ 100 UFC/L', false), 'superamento');

  // 3. Campo valoreRilevato vuoto con esitoConformita stantio ('conforme' o 'superamento')
  const staleCompliantRow = makeLegRow('s-stale-ok', '', { esitoConformita: 'conforme' });
  const staleExceedRow = makeLegRow('s-stale-ko', '', { esitoConformita: 'superamento' });

  const parsedOk = parseLegionellaSampleReading(staleCompliantRow);
  const parsedKo = parseLegionellaSampleReading(staleExceedRow);
  assert.equal(parsedOk.interpretationStatus, 'DATO_MANCANTE');
  assert.equal(parsedOk.status, 'EMPTY');
  assert.equal(parsedOk.isValidForCalculation, false);
  assert.equal(parsedKo.interpretationStatus, 'DATO_MANCANTE');
  assert.equal(parsedKo.status, 'EMPTY');
  assert.equal(parsedKo.isValidForCalculation, false);

  // Né prevalence né Tabella 6 possono trattare queste righe vuote come conformi o positive
  const prevStale = calculateLotPrevalence([staleCompliantRow, staleExceedRow], 'TABELLA_6', 'CLASSE_C', DEFAULT_ALERT_THRESHOLDS, {
    presenzaCasi: 'NO'
  });
  assert.equal(prevStale.totaleCampioni, 0);
  assert.equal(prevStale.positiviConta, 0);
  assert.equal(prevStale.numeroCampioniEsclusi, 2);
  assert.doesNotMatch(prevStale.giudizioPrevalenza, /^CONFORME/i);

  const t6Stale = evaluateTable6({ rows: [staleCompliantRow, staleExceedRow], presenzaCasi: 'NO' });
  assert.equal(t6Stale.severitaEsito, 'IN_ATTESA');
  assert.notEqual(t6Stale.severitaEsito, 'CONFORME');

  // Anche con valore "non presente" e esitoConformita stantio "superamento", vince sempre il valore originale
  const fixedRow = makeLegRow('s-fixed', 'non presente', { esitoConformita: 'superamento' });
  const t6Fixed = evaluateTable6({ rows: [fixedRow], presenzaCasi: 'NO' });
  assert.equal(t6Fixed.severitaEsito, 'CONFORME');
  assert.equal(t6Fixed.numeroCampioniPositivi, 0);

  // recalculateSurveyForAlertThresholds riallinea l'esito derivato eliminando lo stantio
  const survey = createDemoChecklistData();
  survey.legionellaRows = [staleExceedRow, fixedRow];
  const { updatedData } = recalculateSurveyForAlertThresholds(survey, DEFAULT_ALERT_THRESHOLDS);
  assert.equal(updatedData.legionellaRows[0].esitoConformita, '');
  assert.equal(updatedData.legionellaRows[1].esitoConformita, 'conforme');

  // Piombo con valore vuoto ma esitoConformita stantio "superamento" -> NON conta come superamento!
  const emptyLeadStale = makeLeadRow('pb-stale', '', { esitoConformita: 'superamento' });
  const leadEval = calculateLeadAssessment([emptyLeadStale], { referenceDate: '2026-05-01' });
  assert.equal(leadEval.campioniValidi, 0);
  assert.equal(leadEval.campioniSuperamento, 0);
  assert.notEqual(leadEval.esitoGlobale, 'SUPERAMENTO');
  assert.notEqual(leadEval.esitoGlobale, 'CONFORME');

  // ISTISAN non conta superamenti da righe con valore vuoto ma esito stantio
  const cleanSurvey = createDemoChecklistData();
  cleanSurvey.legionellaRows = [staleExceedRow];
  cleanSurvey.leadRows = [emptyLeadStale];
  const istisan = calculateIstisanRisk(cleanSurvey);
  const chem = istisan.pericoli.find((p) => p.id === 'chimico');
  assert.ok(!chem?.criticalPoints.some((pt) => pt.includes('Superamento valore parametrico Piombo')));

  // Word model deriva l'esito dal valore originale e non mostra mai esito stantio
  survey.legionellaRows = [staleExceedRow, fixedRow];
  survey.leadRows = [emptyLeadStale];
  const wordModel = buildWordReportModel(survey);
  assert.equal(wordModel.cap7.risultati[0].rapportoProva, 'In attesa di referto');
  assert.equal(wordModel.cap7.risultati[1].rapportoProva, 'Conforme');
  assert.equal(wordModel.cap7.risultati[2].rapportoProva, 'In attesa di referto');
});

test('3.3 Prevalenza: esclude pendenti/vuoti/annullati/non determinati/non interpretabili, 0 validi mai conforme, qualitativo non convertito in numero', () => {
  const mixedLot: LegionellaSamplingRow[] = [
    makeLegRow('1', '2000 UFC/L'), // valido positivo (>100)
    makeLegRow('2', '< 100 UFC/L'), // valido negativo (denominatore)
    makeLegRow('3', 'non rilevato'), // valido negativo (denominatore)
    makeLegRow('4', '0 UFC/L'), // valido negativo (denominatore)
    makeLegRow('5', 'in analisi'), // escluso: pendente
    makeLegRow('6', ''), // escluso: vuoto
    makeLegRow('7', 'non determinato'), // escluso: non determinato
    makeLegRow('8', 'ND'), // escluso: ambiguo/non interpretabile
    makeLegRow('9', 'campione annullato') // escluso: annullato
  ];

  // Denominatore valido = 4 (righe 1..4), positivi = 1 -> 25%
  const prev = calculateLotPrevalence(mixedLot, 'TABELLA_6', 'CLASSE_C', DEFAULT_ALERT_THRESHOLDS, {
    presenzaCasi: 'NO'
  });
  assert.equal(prev.totaleCampioni, 4);
  assert.equal(prev.positiviConta, 1);
  assert.equal(prev.percentualePositivi, 25);
  assert.equal(prev.numeroCampioniEsclusi, 5);
  assert.equal(prev.analyticalEvaluation?.numeroCampioniInAttesa, 2); // 'in analisi' + ''
  assert.equal(prev.analyticalEvaluation?.numeroCampioniNonInterpretabili, 3); // 'non determinato' + 'ND' + 'campione annullato'
  assert.equal(prev.valutazioneProvvisoria, true);
  assert.equal(prev.richiedeValutazioneManuale, true);

  // Lotto con 0 campioni validi (solo pendenti/ND/vuoti) -> MAI giudizio favorevole/conforme
  const zeroValidLot: LegionellaSamplingRow[] = [
    makeLegRow('z1', 'in analisi'),
    makeLegRow('z2', 'ND'),
    makeLegRow('z3', '')
  ];
  const prevZero = calculateLotPrevalence(zeroValidLot, 'TABELLA_6', 'CLASSE_C', DEFAULT_ALERT_THRESHOLDS, {
    presenzaCasi: 'NO'
  });
  assert.equal(prevZero.totaleCampioni, 0);
  assert.equal(prevZero.percentualePositivi, 0);
  assert.equal(prevZero.numeroCampioniEsclusi, 3);
  assert.equal(prevZero.richiedeValutazioneManuale, true);
  assert.doesNotMatch(prevZero.giudizioPrevalenza, /^CONFORME/i);

  // Positivo qualitativo ("presente") NON viene convertito in un valore numerico arbitrario
  const qualRow = makeLegRow('q1', 'presente');
  const parsedQual = parseLegionellaSampleReading(qualRow);
  assert.equal(parsedQual.interpretationStatus, 'POSITIVO_QUALITATIVO');
  assert.equal(parsedQual.numericValue, null);
  assert.equal(parsedQual.effectiveForBandUfcL, null);

  // Con 1 qualitativo positivo ("presente") e 1 negativo: NON inventa una concentrazione numerica -> richiede valutazione manuale
  const t6Qual = evaluateTable6({
    rows: [qualRow, makeLegRow('q2', 'non presente')],
    presenzaCasi: 'NO'
  });
  assert.equal(t6Qual.richiedeValutazioneManuale, true);
  assert.notEqual(t6Qual.severitaEsito, 'CONFORME');
});

test('3.4 Piombo: verifica temporale D.Lgs. 18/2023 Allegato I Parte B + D.Lgs. 102/2025 (10 µg/L fino al 12/01/2036, 5 µg/L dal 12/01/2036)', () => {
  // Verifica costanti normative
  assert.equal(LEAD_NORMATIVE_CRITERIA.TRANSITIONAL_UNTIL_2036.valoreParametricoUgL, 10);
  assert.equal(LEAD_NORMATIVE_CRITERIA.DEFINITIVE_FROM_2036.valoreParametricoUgL, 5);
  assert.equal(LEAD_NORMATIVE_CRITERIA.DEFINITIVE_FROM_2036.dataFineTransitorioIso, '2036-01-12');

  // 1. Prima del 12/01/2036: criterio transitorio 10 µg/L, 7 µg/L conforme con avvertenza futura 2036
  const crit2026 = resolveLeadNormativeCriterion('2026-05-01');
  assert.equal(crit2026.valoreParametricoUgL, 10);
  assert.equal(crit2026.regimeTransitorioAttivo, true);
  assert.equal(crit2026.dataRiferimentoVerificata, true);

  const eval2026 = calculateLeadAssessment([makeLeadRow('pb1', '7,0 µg/L')], { referenceDate: '2026-05-01' });
  assert.equal(eval2026.esitoGlobale, 'CONFORME');
  assert.equal(eval2026.criterioNormativo.valoreParametricoUgL, 10);
  assert.equal(eval2026.campioniSuperamento, 0);
  assert.equal(eval2026.campioniConformi, 1);
  assert.match(eval2026.criterioNormativo.fonte, /D\.Lgs\. 18\/2023/i);
  assert.ok(eval2026.avvertenze.some((w) => w.includes('5 µg/L') && w.includes('12/01/2036')));

  // 2. Dal 12/01/2036 in poi: criterio definitivo 5 µg/L anche se la riga riporta limite obsoleto 10 µg/L
  const crit2036 = resolveLeadNormativeCriterion('2036-01-12');
  assert.equal(crit2036.valoreParametricoUgL, 5);
  assert.equal(crit2036.regimeTransitorioAttivo, false);

  const eval2036 = calculateLeadAssessment(
    [makeLeadRow('pb2', '7,0 µg/L', { limiteUgL: '10 µg/L' })],
    { referenceDate: '2036-01-12' }
  );
  assert.equal(eval2036.esitoGlobale, 'SUPERAMENTO');
  assert.equal(eval2036.criterioNormativo.valoreParametricoUgL, 5);
  assert.equal(eval2036.campioniSuperamento, 1);
  assert.ok(eval2036.avvertenze.some((w) => /limite memorizzato superiore|valore parametrico vigente/i.test(w)));

  // 3. Data di riferimento mancante o non valida con valore nella fascia intermedia (5 < x ≤ 10):
  // NON può concludere CONFORME senza conoscere l'applicabilità temporale -> VERIFICA_MANUALE
  const critNoDate = resolveLeadNormativeCriterion('');
  assert.equal(critNoDate.dataRiferimentoVerificata, false);

  const evalNoDate = calculateLeadAssessment([makeLeadRow('pb3', '7,0 µg/L')]);
  assert.equal(evalNoDate.esitoGlobale, 'VERIFICA_MANUALE');
  assert.equal(evalNoDate.richiedeVerificaManuale, true);
  assert.ok(evalNoDate.avvertenze.length >= 1);

  // 4. Valore > 10 µg/L senza data è comunque SUPERAMENTO con richiesta verifica data
  const evalHighNoDate = calculateLeadAssessment([makeLeadRow('pb4', '14,2 µg/L')]);
  assert.equal(evalHighNoDate.esitoGlobale, 'SUPERAMENTO');
  assert.equal(evalHighNoDate.richiedeVerificaManuale, true);

  // 5. Campione Piombo non interpretabile ("ND") -> VERIFICA_MANUALE (mai CONFORME)
  const evalNdLead = calculateLeadAssessment([makeLeadRow('pb5', 'ND')], { referenceDate: '2026-05-01' });
  assert.equal(evalNdLead.esitoGlobale, 'VERIFICA_MANUALE');
  assert.equal(evalNdLead.campioniNonInterpretabili, 1);
  assert.equal(evalNdLead.richiedeVerificaManuale, true);

  // 6. Campione Piombo in attesa ("in analisi") -> IN_ATTESA (mai CONFORME)
  const evalPendingLead = calculateLeadAssessment([makeLeadRow('pb6', 'in analisi')], { referenceDate: '2026-05-01' });
  assert.equal(evalPendingLead.esitoGlobale, 'IN_ATTESA');
  assert.equal(evalPendingLead.campioniInAttesa, 1);
});

// =============================================================================
// SEZIONE 4 — GESTIONE RIGOROSA DELLO STATO NON_VERIFICATO SU TUTTE LE TABELLE
// =============================================================================

test('4.3 Tabella 6 (Idrico-sanitari ricettive/comunità): SI, NO, NON_VERIFICATO, vuoti, positivi/negativi + NON_VERIFICATO, non interpretabili, condizioni multiple', () => {
  // SI + 500 UFC/L -> AZIONE_RICHIESTA
  const t6Si = evaluateTable6({ rows: [makeLegRow('1', '500 UFC/L')], presenzaCasi: 'SI' });
  assert.equal(t6Si.severitaEsito, 'AZIONE_RICHIESTA');
  assert.equal(t6Si.valutazioneProvvisoria, false);
  assert.equal(t6Si.statoValutazione, 'DEFINITIVA');

  // NO + <100 UFC/L -> CONFORME definitivo
  const t6No = evaluateTable6({ rows: [makeLegRow('1', '< 100 UFC/L')], presenzaCasi: 'NO' });
  assert.equal(t6No.severitaEsito, 'CONFORME');
  assert.equal(t6No.valutazioneProvvisoria, false);
  assert.equal(t6No.statoValutazione, 'DEFINITIVA');

  // NON_VERIFICATO + negativi -> PROVVISORIA / VALUTAZIONE_MANUALE (MAI CONFORME definitivo!)
  const t6UnverNeg = evaluateTable6({ rows: [makeLegRow('1', '< 100 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t6UnverNeg.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(t6UnverNeg.valutazioneProvvisoria, true);
  assert.equal(t6UnverNeg.statoValutazione, 'PROVVISORIA');
  assert.equal(t6UnverNeg.richiedeValutazioneManuale, true);
  assert.ok(t6UnverNeg.datiMancanti.some((d) => /casi/i.test(d)));

  // NON_VERIFICATO + positivo alto (>10.000) -> criticità MAI abbassata (resta CRITICO) ma provvisoria!
  const t6UnverCrit = evaluateTable6({ rows: [makeLegRow('1', '15.000 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t6UnverCrit.severitaEsito, 'CRITICO');
  assert.equal(t6UnverCrit.valutazioneProvvisoria, true);
  assert.equal(t6UnverCrit.richiedeValutazioneManuale, true);

  // NON_VERIFICATO + fascia 101-1.000 -> criticità cautelativa (AZIONE_RICHIESTA), non assenza casi
  const t6UnverMid = evaluateTable6({ rows: [makeLegRow('1', '500 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t6UnverMid.severitaEsito, 'AZIONE_RICHIESTA');
  assert.equal(t6UnverMid.valutazioneProvvisoria, true);

  // Vuoti / in attesa -> mai CONFORME
  const t6Empty = evaluateTable6({ rows: [makeLegRow('1', '')], presenzaCasi: 'NO' });
  assert.equal(t6Empty.severitaEsito, 'IN_ATTESA');

  // Non interpretabili ("ND") -> VALUTAZIONE_MANUALE
  const t6Nd = evaluateTable6({ rows: [makeLegRow('1', 'ND')], presenzaCasi: 'NO' });
  assert.equal(t6Nd.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(t6Nd.richiedeValutazioneManuale, true);
  assert.equal(t6Nd.numeroCampioniNonInterpretabili, 1);

  // Condizioni multiple simultanee: positivo + NON_VERIFICATO + pendente + non interpretabile
  const t6Multi = evaluateTable6({
    rows: [
      makeLegRow('m1', '15.000 UFC/L'),
      makeLegRow('m2', 'in analisi'),
      makeLegRow('m3', 'ND'),
      makeLegRow('m4', 'non presente')
    ],
    presenzaCasi: 'NON_VERIFICATO'
  });
  assert.equal(t6Multi.severitaEsito, 'CRITICO');
  assert.equal(t6Multi.valutazioneProvvisoria, true);
  assert.equal(t6Multi.richiedeValutazioneManuale, true);
  assert.equal(t6Multi.numeroCampioniValidi, 2);
  assert.equal(t6Multi.numeroCampioniInAttesa, 1);
  assert.equal(t6Multi.numeroCampioniNonInterpretabili, 1);
  assert.ok(t6Multi.datiMancanti.length >= 2);
});

test('4.3 Tabella 7 (Torri evaporative): SI, NO, NON_VERIFICATO, positivi + NON_VERIFICATO, vuoti e non interpretabili', () => {
  // NO + ≤ 1.000 -> CONFORME
  const t7No = evaluateTable7({ rows: [makeLegRow('1', '500 UFC/L')], presenzaCasi: 'NO' });
  assert.equal(t7No.severitaEsito, 'CONFORME');
  assert.equal(t7No.valutazioneProvvisoria, false);

  // SI + ≤ 1.000 -> non semplicemente conforme: verifica clinica / attenzione
  const t7Si = evaluateTable7({ rows: [makeLegRow('1', '500 UFC/L')], presenzaCasi: 'SI' });
  assert.notEqual(t7Si.severitaEsito, 'CONFORME');

  // NON_VERIFICATO + ≤ 1.000 -> VALUTAZIONE_MANUALE provvisoria (MAI CONFORME definitivo)
  const t7UnverNeg = evaluateTable7({ rows: [makeLegRow('1', '500 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t7UnverNeg.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(t7UnverNeg.valutazioneProvvisoria, true);
  assert.equal(t7UnverNeg.richiedeValutazioneManuale, true);
  assert.ok(t7UnverNeg.datiMancanti.length >= 1);

  // NON_VERIFICATO + > 100.000 -> resta CRITICO (criticità mai abbassata!)
  const t7UnverCrit = evaluateTable7({ rows: [makeLegRow('1', '120.000 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t7UnverCrit.severitaEsito, 'CRITICO');
  assert.equal(t7UnverCrit.valutazioneProvvisoria, true);

  // Vuoti e ND
  assert.equal(evaluateTable7({ rows: [], presenzaCasi: 'NO' }).severitaEsito, 'IN_ATTESA');
  const t7Nd = evaluateTable7({ rows: [makeLegRow('1', 'ND')], presenzaCasi: 'NO' });
  assert.equal(t7Nd.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(t7Nd.richiedeValutazioneManuale, true);
});

test('4.3 Tabella 8 (Vasche idromassaggio): SI, NO, NON_VERIFICATO, positivi + NON_VERIFICATO, vuoti e non interpretabili', () => {
  const t8No = evaluateTable8({ rows: [makeLegRow('1', '80 UFC/L')], presenzaCasi: 'NO' });
  assert.equal(t8No.severitaEsito, 'CONFORME');
  assert.equal(t8No.valutazioneProvvisoria, false);

  const t8Si = evaluateTable8({ rows: [makeLegRow('1', '80 UFC/L')], presenzaCasi: 'SI' });
  assert.notEqual(t8Si.severitaEsito, 'CONFORME');

  // NON_VERIFICATO + negativi -> provvisoria VALUTAZIONE_MANUALE
  const t8UnverNeg = evaluateTable8({ rows: [makeLegRow('1', '< 100 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t8UnverNeg.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(t8UnverNeg.valutazioneProvvisoria, true);
  assert.equal(t8UnverNeg.richiedeValutazioneManuale, true);

  // NON_VERIFICATO + > 1.000 -> resta CRITICO con sospensione immediata
  const t8UnverCrit = evaluateTable8({ rows: [makeLegRow('1', '2.500 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t8UnverCrit.severitaEsito, 'CRITICO');
  assert.equal(t8UnverCrit.valutazioneProvvisoria, true);
  assert.equal(t8UnverCrit.vascaDettaglio?.sospensioneUtilizzoGestioneQualificata.richiestaSospensioneImmediata, true);

  // Vuoti e ND
  assert.equal(evaluateTable8({ rows: [makeLegRow('1', '')], presenzaCasi: 'NO' }).severitaEsito, 'IN_ATTESA');
  assert.equal(evaluateTable8({ rows: [makeLegRow('1', 'ND')], presenzaCasi: 'NO' }).severitaEsito, 'VALUTAZIONE_MANUALE');
});

test('4.3 Tabella 11 (Strutture sanitarie): SI, NO, NON_VERIFICATO, positivi + NON_VERIFICATO, vuoti, ND e condizioni multiple', () => {
  const t11No = evaluateTable11({ rows: [makeLegRow('1', 'non rilevato')], presenzaCasi: 'NO' });
  assert.equal(t11No.severitaEsito, 'CONFORME');
  assert.equal(t11No.valutazioneProvvisoria, false);

  const t11Si = evaluateTable11({ rows: [makeLegRow('1', '500 UFC/L')], presenzaCasi: 'SI' });
  assert.equal(t11Si.severitaEsito, 'CRITICO');

  // NON_VERIFICATO + negativi -> provvisoria VALUTAZIONE_MANUALE (MAI CONFORME definitivo)
  const t11UnverNeg = evaluateTable11({ rows: [makeLegRow('1', '< 100 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t11UnverNeg.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(t11UnverNeg.valutazioneProvvisoria, true);
  assert.equal(t11UnverNeg.richiedeValutazioneManuale, true);
  assert.ok(t11UnverNeg.datiMancanti.some((d) => /casi/i.test(d)));

  // NON_VERIFICATO + positivi 101-1.000 -> NON scende a semplice "assenza casi", resta almeno AZIONE_RICHIESTA e provvisoria
  const t11UnverMid = evaluateTable11({
    rows: [makeLegRow('1', '500 UFC/L'), makeLegRow('2', '< 100'), makeLegRow('3', '< 100'), makeLegRow('4', '< 100')],
    presenzaCasi: 'NON_VERIFICATO'
  });
  assert.ok(t11UnverMid.severitaEsito === 'AZIONE_RICHIESTA' || t11UnverMid.severitaEsito === 'CRITICO');
  assert.equal(t11UnverMid.valutazioneProvvisoria, true);
  assert.equal(t11UnverMid.richiedeValutazioneManuale, true);

  // NON_VERIFICATO + > 10.000 -> resta CRITICO
  const t11UnverCrit = evaluateTable11({ rows: [makeLegRow('1', '12.000 UFC/L')], presenzaCasi: 'NON_VERIFICATO' });
  assert.equal(t11UnverCrit.severitaEsito, 'CRITICO');
  assert.equal(t11UnverCrit.valutazioneProvvisoria, true);

  // Condizioni multiple: negativo + pendente + ND con presenzaCasi NO -> MAI CONFORME definitivo!
  const t11MixedNeg = evaluateTable11({
    rows: [makeLegRow('1', 'non presente'), makeLegRow('2', 'in analisi'), makeLegRow('3', 'ND')],
    presenzaCasi: 'NO'
  });
  assert.equal(t11MixedNeg.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(t11MixedNeg.valutazioneProvvisoria, true);
  assert.equal(t11MixedNeg.richiedeValutazioneManuale, true);
});

test('4.3 Reparti Critici & Parto in Acqua (< LoD): SI, NO, NON_VERIFICATO, rilevato + NON_VERIFICATO, <LOD senza LoD, ND', () => {
  // NO + < 10 UFC/L (LoD 10) -> CONFORME
  const cwNo = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('1', '< 10 UFC/L')],
    metodoLoDUfcL: 10,
    presenzaCasi: 'NO'
  });
  assert.equal(cwNo.severitaEsito, 'CONFORME');
  assert.equal(cwNo.valutazioneProvvisoria, false);

  // NON_VERIFICATO + < 10 UFC/L -> VALUTAZIONE_MANUALE provvisoria
  const cwUnverNeg = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('1', '< 10 UFC/L')],
    metodoLoDUfcL: 10,
    presenzaCasi: 'NON_VERIFICATO'
  });
  assert.equal(cwUnverNeg.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(cwUnverNeg.valutazioneProvvisoria, true);

  // NON_VERIFICATO + rilevata 15 UFC/L -> resta CRITICO
  const cwUnverPos = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('1', '15 UFC/L')],
    metodoLoDUfcL: 10,
    presenzaCasi: 'NON_VERIFICATO'
  });
  assert.equal(cwUnverPos.severitaEsito, 'CRITICO');
  assert.equal(cwUnverPos.valutazioneProvvisoria, true);

  // SI + < 10 UFC/L -> non conforme definitivo
  const cwSiNeg = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('1', '< 10 UFC/L')],
    metodoLoDUfcL: 10,
    presenzaCasi: 'SI'
  });
  assert.notEqual(cwSiNeg.severitaEsito, 'CONFORME');

  // "<LOD" senza LoD noto -> LOD_NON_DETERMINATO / VALUTAZIONE_MANUALE
  const cwUnknownLod = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('1', '<LOD')],
    presenzaCasi: 'NO'
  });
  assert.equal(cwUnknownLod.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(cwUnknownLod.richiedeValutazioneManuale, true);

  // "ND" -> VALUTAZIONE_MANUALE
  const cwNd = evaluateCriticalWardAndWaterBirth({
    rows: [makeLegRow('1', 'ND')],
    metodoLoDUfcL: 10,
    presenzaCasi: 'NO'
  });
  assert.equal(cwNd.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.equal(cwNd.richiedeValutazioneManuale, true);
});

test('4.3 evaluateAnalyticalResultsForSurvey: non trasforma mai assenza info casi in NO e propaga valutazioneProvvisoria/datiMancanti/avvisiSogliaInterna', () => {
  const survey = createInitialChecklistData();
  survey.structure.tipologia = 'recettivo';
  survey.structure.tabellaRiferimento = 'TABELLA_6';
  survey.structure.legionellaCasiSegnalati = ''; // NON VERIFICATO!
  survey.legionellaRows = [makeLegRow('s1', 'non presente')];

  const evalRes = evaluateAnalyticalResultsForSurvey(survey);
  assert.equal(evalRes.valutazioneProvvisoria, true);
  assert.equal(evalRes.valutazionePrincipale.presenzaCasi, 'NON_VERIFICATO');
  assert.equal(evalRes.valutazionePrincipale.severitaEsito, 'VALUTAZIONE_MANUALE');
  assert.ok(evalRes.datiMancanti.some((d) => /casi/i.test(d)));

  // Quando l'utente conferma espressamente NO, diventa CONFORME definitivo
  survey.structure.legionellaCasiSegnalati = 'NO';
  const evalConfirmed = evaluateAnalyticalResultsForSurvey(survey);
  assert.equal(evalConfirmed.valutazioneProvvisoria, false);
  assert.equal(evalConfirmed.valutazionePrincipale.severitaEsito, 'CONFORME');

  // Diagnostica segnala ESITO-ANALITICO-VERIFICA-MANUALE su campione ND
  survey.legionellaRows = [makeLegRow('s-nd', 'ND')];
  const diag = validateSurveyState(survey);
  assert.ok(diag.some((d) => d.code === 'ESITO-ANALITICO-VERIFICA-MANUALE'));
});

test('4.4 Export coerenti (Word DVR, HTML standalone e sync Sez. 8.8): nessuna fiducia in esitoConformita stantio, stato provvisorio e criterio temporale Piombo 2036', () => {
  const survey = createDemoChecklistData();
  survey.general.dataSopralluogo = '2036-06-15'; // Post 12/01/2036 -> Piombo limite 5 µg/L
  survey.structure.tabellaRiferimento = 'TABELLA_6';
  survey.structure.legionellaCasiSegnalati = ''; // NON_VERIFICATO -> valutazione provvisoria
  survey.legionellaRows = [
    makeLegRow('exp1', '1500 UFC/L', { esitoConformita: 'conforme' }), // stantio sbagliato!
    makeLegRow('exp2', 'non presente', { esitoConformita: 'superamento' }), // stantio sbagliato!
    makeLegRow('exp3', 'ND', { esitoConformita: 'conforme' }) // ambiguo -> verifica manuale
  ];
  survey.leadRows = [
    makeLeadRow('pb-exp1', '7,0 µg/L', { limiteUgL: '10 µg/L', esitoConformita: 'conforme' }) // 7 > 5 -> superamento dal 2036!
  ];

  // 1. Word DVR model: deriva esiti freschi, riporta stato provvisorio e limite Piombo 5 µg/L
  const wordModel = buildWordReportModel(survey);
  assert.match(wordModel.cap7.risultati[0].rapportoProva, /NON CONFORME|Superamento/i);
  assert.equal(wordModel.cap7.risultati[1].rapportoProva, 'Conforme');
  assert.match(wordModel.cap7.risultati[2].rapportoProva, /Verifica manuale/i);
  assert.match(wordModel.cap7.risultati[3].risultatoUnita, /superamento/i);
  assert.match(wordModel.cap7.interpretazioneEsito, /VALUTAZIONE PROVVISORIA/i);
  assert.match(wordModel.cap7.interpretazioneEsito, /5 µg\/L/i);

  // 2. HTML standalone export: non usa mai esitoConformita stantio e riporta badge derivati + provvisorio + Piombo 2036
  const af = calculatePlantRisk('FR_AF', survey.frAnswers, true);
  const ac = calculatePlantRisk('FR_AC', survey.frAnswers, true);
  const tc = calculatePlantRisk('FR_TC', survey.frAnswers, survey.coolingTowers.presente);
  const ia = calculatePlantRisk('FR_IA', survey.frAnswers, survey.aeraulic.presente);
  const other = calculatePlantRisk('FR_ALTRI', survey.frAnswers, 'assente');
  const html = generateStandaloneHtml(survey, af, ac, tc, ia, other, validateSurveyState(survey));
  assert.match(html, /SUPERAMENTO/);
  assert.match(html, /VERIFICA MANUALE/);
  assert.match(html, /Valutazione provvisoria/i);
  assert.match(html, /≤ 5 µg\/L/);

  // 3. syncRecommendedPointsToSection88 usa il limite Piombo temporale (5 µg/L dal 12/01/2036)
  survey.coldWater.presenzaTubazioniPiombo = 'sospetta';
  survey.leadRows = [];
  const plan = calculateSamplingPointsPlan(survey);
  const synced = syncRecommendedPointsToSection88(survey, plan, 'append_missing', 'all_active');
  assert.ok(synced.addedLeadCount > 0);
  assert.equal(synced.updatedLeadRows[0].limiteUgL, '5 µg/L');
});


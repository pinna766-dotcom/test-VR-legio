import {
  AlertThresholdsPreferences,
  CorrectiveActionCatalogItem,
  DiagnosticIssue,
  DisinfectionKinetics,
  FourState,
  FrItemState,
  IstisanHazardVector,
  IstisanRiskAssessment,
  IstisanRiskLevel,
  LeadSamplingAssessment,
  LeadSamplingRow,
  LegionellaSamplingRow,
  LotPrevalenceAssessment,
  MaterialBiocideCompatibilityItem,
  PlantPresenceFourState,
  RecommendedSamplingPoint,
  RiskEvaluation,
  RiskLevel,
  SamplingCalculationLine,
  SamplingCalculatorConfig,
  SamplingGlobalSummary,
  SamplingPointsPlan,
  SamplingQuickSummaryItem,
  SamplingRegime,
  SelectedCorrectiveAction,
  ThreeStageRiskNode,
  TmvAuditData,
  TmvChecklistItemState,
  TmvDeviceEvaluation,
  TmvDeviceRow,
  TmvMaintenanceEvaluation,
  TmvRiskLevel,
  UncompiledFieldItem,
  VracuChecklistData,
  VracuTemplateType
} from './vracu.types';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';

function clampThresholdNum(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 10) / 10));
}

export function sanitizeAlertThresholds(
  raw?: Partial<AlertThresholdsPreferences> | null
): AlertThresholdsPreferences {
  const src = raw || {};
  const acsErogazioneMinC = clampThresholdNum(
    src.acsErogazioneMinC,
    DEFAULT_ALERT_THRESHOLDS.acsErogazioneMinC,
    25,
    85
  );
  const acsRicircoloMinC = clampThresholdNum(
    src.acsRicircoloMinC,
    DEFAULT_ALERT_THRESHOLDS.acsRicircoloMinC,
    25,
    85
  );
  const acsAccumuloMinC = clampThresholdNum(
    src.acsAccumuloMinC,
    DEFAULT_ALERT_THRESHOLDS.acsAccumuloMinC,
    35,
    95
  );
  const afsMaxC = clampThresholdNum(
    src.afsMaxC,
    DEFAULT_ALERT_THRESHOLDS.afsMaxC,
    5,
    40
  );
  const ordRaw = typeof src.legionellaOrdinarioUfcL === 'number'
    ? src.legionellaOrdinarioUfcL
    : Number(src.legionellaOrdinarioUfcL);
  const critRaw = typeof src.legionellaCriticoUfcL === 'number'
    ? src.legionellaCriticoUfcL
    : Number(src.legionellaCriticoUfcL);

  const legionellaOrdinarioUfcL =
    Number.isFinite(ordRaw) && ordRaw >= 1
      ? Math.min(1000000, Math.round(ordRaw))
      : DEFAULT_ALERT_THRESHOLDS.legionellaOrdinarioUfcL;
  const legionellaCriticoUfcL =
    Number.isFinite(critRaw) && critRaw >= 1
      ? Math.min(1000000, Math.round(critRaw))
      : DEFAULT_ALERT_THRESHOLDS.legionellaCriticoUfcL;

  return {
    acsErogazioneMinC,
    acsRicircoloMinC,
    acsAccumuloMinC,
    afsMaxC,
    legionellaOrdinarioUfcL,
    legionellaCriticoUfcL,
    ...(typeof src.updatedAt === 'string' && src.updatedAt ? { updatedAt: src.updatedAt } : {})
  };
}

export function areAlertThresholdsDefault(
  thresholds?: Partial<AlertThresholdsPreferences> | null
): boolean {
  const t = sanitizeAlertThresholds(thresholds);
  return (
    t.acsErogazioneMinC === DEFAULT_ALERT_THRESHOLDS.acsErogazioneMinC &&
    t.acsRicircoloMinC === DEFAULT_ALERT_THRESHOLDS.acsRicircoloMinC &&
    t.acsAccumuloMinC === DEFAULT_ALERT_THRESHOLDS.acsAccumuloMinC &&
    t.afsMaxC === DEFAULT_ALERT_THRESHOLDS.afsMaxC &&
    t.legionellaOrdinarioUfcL === DEFAULT_ALERT_THRESHOLDS.legionellaOrdinarioUfcL &&
    t.legionellaCriticoUfcL === DEFAULT_ALERT_THRESHOLDS.legionellaCriticoUfcL
  );
}

export function formatLegionellaLimitLabel(ufcL: number): string {
  const safe = Number.isFinite(ufcL) && ufcL >= 1 ? Math.round(ufcL) : DEFAULT_ALERT_THRESHOLDS.legionellaOrdinarioUfcL;
  return `< ${safe} UFC/L`;
}

export function isUnverifiedState(val: unknown): boolean {
  return (
    val === undefined ||
    val === null ||
    val === '' ||
    val === 'NON_VERIFICATO' ||
    val === 'non_verificato' ||
    val === 'NON_DICHIARATO' ||
    val === 'DA_VERIFICARE'
  );
}

export function isNaState(val: unknown): boolean {
  return val === 'NA' || val === 'na' || val === 'N.A.' || val === 'NON_PREVISTO';
}

export function normalizeLeadPipeState(
  val: unknown
): 'accertata' | 'sospetta' | 'esclusa' | 'NA' | 'NON_VERIFICATO' {
  if (val === 'accertata' || val === 'SI_ACCERTATA') return 'accertata';
  if (val === 'sospetta' || val === 'SOSPETTA') return 'sospetta';
  if (val === 'esclusa' || val === 'NO_ESCLUSA') return 'esclusa';
  if (val === 'NA' || val === 'na') return 'NA';
  return 'NON_VERIFICATO';
}

export function formatLeadPipeLabel(val: unknown, naMotivo?: string): string {
  const norm = normalizeLeadPipeState(val);
  if (norm === 'accertata') return 'Sì — Presenza accertata';
  if (norm === 'sospetta') return 'Sospetta (da accertare)';
  if (norm === 'esclusa') return 'No — Esclusa';
  if (norm === 'NA') return naMotivo?.trim() ? `N.A. (${naMotivo.trim()})` : 'N.A.';
  return 'Non verificato';
}

export function formatFourStateLabel(val: unknown, naMotivo?: string): string {
  if (val === 'SI' || val === 'presente') return 'Sì';
  if (val === 'NO' || val === 'assente' || val === 'nessuno') return 'No';
  if (isNaState(val)) {
    if (val === 'NON_PREVISTO') return 'N.A. (Non previsto)';
    return naMotivo?.trim() ? `N.A. (${naMotivo.trim()})` : 'N.A.';
  }
  return 'Non verificato';
}

export function calculatePlantRisk(
  plantId: 'FR_AF' | 'FR_AC' | 'FR_TC' | 'FR_IA' | 'FR_ALTRI',
  answers: Record<string, FrItemState>,
  plantPresence: boolean | string = true
): RiskEvaluation {
  const plantDef = VRACU_SCHEMA.section5.find((p) => p.id === plantId);
  if (!plantDef) {
    throw new Error(`Unknown plantId: ${plantId}`);
  }

  if (
    plantPresence === false ||
    plantPresence === 'NO' ||
    plantPresence === 'assente' ||
    plantPresence === 'NA' ||
    plantPresence === 'na'
  ) {
    return {
      siCount: 0,
      noCount: 0,
      naCount: plantDef.factors.length,
      unansweredCount: 0,
      totalItems: plantDef.factors.length,
      noCodes: [],
      level: 'NON_PRESENTE',
      levelLabel:
        plantPresence === 'NA' || plantPresence === 'na'
          ? 'Non applicabile (N.A.)'
          : 'Impianto non presente',
      badgeClass: 'bg-stone-100 text-stone-600 border border-stone-300'
    };
  }

  if (
    plantPresence === 'NON_VERIFICATO' ||
    plantPresence === 'non_verificato' ||
    plantPresence === ''
  ) {
    return {
      siCount: 0,
      noCount: 0,
      naCount: 0,
      unansweredCount: plantDef.factors.length,
      totalItems: plantDef.factors.length,
      noCodes: [],
      level: 'NON_VALUTABILE',
      levelLabel: 'Non verificato',
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300'
    };
  }

  let siCount = 0;
  let noCount = 0;
  let naCount = 0;
  let unansweredCount = 0;
  const noCodes: string[] = [];

  for (const factor of plantDef.factors) {
    const ans = answers[factor.code]?.risposta;
    if (ans === 'SI') {
      siCount++;
    } else if (ans === 'NO') {
      noCount++;
      noCodes.push(factor.code);
    } else if (ans === 'NA') {
      naCount++;
    } else {
      unansweredCount++;
    }
  }

  if (unansweredCount === plantDef.factors.length) {
    return {
      siCount,
      noCount,
      naCount,
      unansweredCount,
      totalItems: plantDef.factors.length,
      noCodes,
      level: 'NON_VALUTABILE',
      levelLabel: 'Non verificato',
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300'
    };
  }

  if (naCount === plantDef.factors.length && unansweredCount === 0) {
    return {
      siCount,
      noCount,
      naCount,
      unansweredCount,
      totalItems: plantDef.factors.length,
      noCodes,
      level: 'NON_PRESENTE',
      levelLabel:
        plantId === 'FR_ALTRI' ? 'Nessun altro impianto presente' : 'Non applicabile (N.A.)',
      badgeClass: 'bg-stone-100 text-stone-600 border border-stone-300'
    };
  }

  if (siCount === 0 && noCount === 0 && unansweredCount > 0) {
    return {
      siCount,
      noCount,
      naCount,
      unansweredCount,
      totalItems: plantDef.factors.length,
      noCodes,
      level: 'NON_VALUTABILE',
      levelLabel: 'Non verificato (parziale)',
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300'
    };
  }

  const isPartial = unansweredCount > 0;
  let level: RiskLevel = 'VERDE';
  let levelLabel = '1 / 3 verde';
  let badgeClass = 'bg-emerald-50 text-emerald-800 border border-emerald-300';

  if (plantId === 'FR_AF') {
    // Fino a 1 "NO" = 1 / 3 verde | da 2 a 4 "NO" = 2 / 3 giallo | 5 o più "NO" = 3 / 3 rosso
    if (noCount >= 5) {
      level = 'ROSSO';
      levelLabel = '3 / 3 rosso';
      badgeClass = 'bg-red-50 text-red-800 border border-red-400 font-semibold';
    } else if (noCount >= 2) {
      level = 'GIALLO';
      levelLabel = isPartial ? '2 / 3 giallo (parziale)' : '2 / 3 giallo';
      badgeClass = 'bg-amber-50 text-amber-800 border border-amber-400 font-semibold';
    } else {
      level = 'VERDE';
      levelLabel = isPartial ? '1 / 3 verde (parziale)' : '1 / 3 verde';
      badgeClass = 'bg-emerald-50 text-emerald-800 border border-emerald-300';
    }
  } else if (plantId === 'FR_AC') {
    // Fino a 1 "NO" = 1 / 3 verde | da 2 a 4 "NO" = 2 / 3 giallo | 5 o più "NO" = 3 / 3 rosso
    if (noCount >= 5) {
      level = 'ROSSO';
      levelLabel = '3 / 3 rosso';
      badgeClass = 'bg-red-50 text-red-800 border border-red-400 font-semibold';
    } else if (noCount >= 2) {
      level = 'GIALLO';
      levelLabel = isPartial ? '2 / 3 giallo (parziale)' : '2 / 3 giallo';
      badgeClass = 'bg-amber-50 text-amber-800 border border-amber-400 font-semibold';
    } else {
      level = 'VERDE';
      levelLabel = isPartial ? '1 / 3 verde (parziale)' : '1 / 3 verde';
      badgeClass = 'bg-emerald-50 text-emerald-800 border border-emerald-300';
    }
  } else if (plantId === 'FR_TC') {
    // Fino a 1 "NO" = 1 / 3 verde | 2 "NO" = 2 / 3 giallo | 3 "NO" = 3 / 3 rosso
    if (noCount === 3) {
      level = 'ROSSO';
      levelLabel = '3 / 3 rosso';
      badgeClass = 'bg-red-50 text-red-800 border border-red-400 font-semibold';
    } else if (noCount === 2) {
      level = 'GIALLO';
      levelLabel = isPartial ? '2 / 3 giallo (parziale)' : '2 / 3 giallo';
      badgeClass = 'bg-amber-50 text-amber-800 border border-amber-400 font-semibold';
    } else {
      level = 'VERDE';
      levelLabel = isPartial ? '1 / 3 verde (parziale)' : '1 / 3 verde';
      badgeClass = 'bg-emerald-50 text-emerald-800 border border-emerald-300';
    }
  } else if (plantId === 'FR_IA') {
    // Nessun "NO" = 1 / 3 verde | 1 "NO" = 2 / 3 giallo | 2 "NO" = 3 / 3 rosso
    if (noCount === 2) {
      level = 'ROSSO';
      levelLabel = '3 / 3 rosso';
      badgeClass = 'bg-red-50 text-red-800 border border-red-400 font-semibold';
    } else if (noCount === 1) {
      level = 'GIALLO';
      levelLabel = isPartial ? '2 / 3 giallo (parziale)' : '2 / 3 giallo';
      badgeClass = 'bg-amber-50 text-amber-800 border border-amber-400 font-semibold';
    } else {
      level = 'VERDE';
      levelLabel = isPartial ? '1 / 3 verde (parziale)' : '1 / 3 verde';
      badgeClass = 'bg-emerald-50 text-emerald-800 border border-emerald-300';
    }
  } else if (plantId === 'FR_ALTRI') {
    // Nessun "NO" = 1 / 3 verde | (Giallo non previsto) | 1 o più "NO" = 3 / 3 rosso
    if (noCount >= 1) {
      level = 'ROSSO';
      levelLabel = '3 / 3 rosso';
      badgeClass = 'bg-red-50 text-red-800 border border-red-400 font-semibold';
    } else {
      level = 'VERDE';
      levelLabel = isPartial ? '1 / 3 verde (parziale)' : '1 / 3 verde';
      badgeClass = 'bg-emerald-50 text-emerald-800 border border-emerald-300';
    }
  }

  return {
    siCount,
    noCount,
    naCount,
    unansweredCount,
    totalItems: plantDef.factors.length,
    noCodes,
    level,
    levelLabel,
    badgeClass
  };
}

export function calculateIstisanRisk(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): IstisanRiskAssessment {
  const t = sanitizeAlertThresholds(thresholds);
  // 1. Calculate Gravità / Vulnerabilità del contesto (G: 1 - 5)
  // Base gravity from structure tipologia e Classe di Priorità (Allegato VIII D.Lgs. 18/2023 - D.Lgs. 102/2025):
  let baseG = 3;
  if (data.structure.classePriorita === 'CLASSE_A' || data.structure.tipologia === 'nosocomiale') {
    baseG = 5;
  } else if (data.structure.classePriorita === 'CLASSE_B' || data.structure.tipologia === 'recettivo' || data.structure.tipologia === 'termale') {
    baseG = 4;
  } else if (data.structure.classePriorita === 'CLASSE_C') {
    baseG = 3;
  } else if (data.structure.classePriorita === 'CLASSE_D') {
    baseG = 2;
  } else if (data.structure.tipologia === 'industriale') {
    baseG = data.coolingTowers.presente === 'SI' ? 3 : 2;
  } else if (data.structure.tipologia === 'collettivo') {
    baseG = (data.structure.localiPrioritari === 'SI' || data.structure.localiSanitariInImmobile === 'SI') ? 4 : 3;
  }

  // Adjustments for vulnerable population and critical wards:
  if (data.structure.utenzaFragile === 'SI' || data.structure.repartiCriticiPartoAcqua === 'SI') {
    baseG = 5;
  } else if (data.structure.localiPrioritari === 'SI' && baseG < 4) {
    baseG = 4;
  }

  // Lead (Piombo - Pb) risk integration (D.Lgs. 18/2023 e D.Lgs. 102/2025):
  const cwLead = normalizeLeadPipeState(data.coldWater.presenzaTubazioniPiombo);
  const hwLead = normalizeLeadPipeState(data.hotWater.presenzaTubazioniPiombo);
  const leadPipesPresent = cwLead === 'accertata' || hwLead === 'accertata';
  const leadPipesSuspected = cwLead === 'sospetta' || hwLead === 'sospetta';
  const leadSamplingExceeded = (data.leadRows || []).some(
    (r) =>
      r.esitoConformita === 'superamento' ||
      evaluateSampleConformity(r.valoreRilevatoUgL || '', r.limiteUgL || '10 µg/L', true) === 'superamento'
  );

  if (leadSamplingExceeded) {
    baseG = 5;
  } else if (leadPipesPresent && baseG < 4) {
    baseG = 4;
  }

  // If there are recorded legionellosis cases (F6 === 'NO') -> high severity
  if (data.sez7Answers['F6']?.risposta === 'NO') {
    baseG = 5;
  }

  // Correlazione preventiva check-list TMV (fail-safe o miscelata critica su utenza fragile -> G=5)
  const tmvEval = evaluateTmvMaintenance(data, t);
  if (
    tmvEval.bumpGravityToFive &&
    (data.structure.utenzaFragile === 'SI' ||
      data.structure.tipologia === 'nosocomiale' ||
      data.structure.classePriorita === 'CLASSE_A')
  ) {
    baseG = 5;
  }

  const gravitaCalcolata = Math.min(5, Math.max(1, baseG));

  // 2. Calculate Probabilità di accadimento dell'evento pericoloso (P: 1 - 5)
  let probPoints = 0;
  const criticalPointsBio: string[] = [];
  const criticalPointsChim: string[] = [];
  const criticalPointsFis: string[] = [];
  const criticalPointsGest: string[] = [];

  // Scorporo impianti tecnici: nel calcolo PSA Potabilità D.Lgs. 18/2023 - 102/2025 consideriamo solo AF e AC
  let totalFrNoPotabile = 0;
  for (const plant of VRACU_SCHEMA.section5) {
    if (plant.id === 'FR_AF' || plant.id === 'FR_AC') {
      for (const factor of plant.factors) {
        if (data.frAnswers[factor.code]?.risposta === 'NO') {
          totalFrNoPotabile++;
        }
      }
    }
  }

  probPoints += totalFrNoPotabile * 0.55;

  // Temperature analysis (Sez. 5 + Sez. 8.1 + Sez. 8.6):
  const tempAcsOutOfRange = data.frAnswers['FR.AC.6']?.risposta === 'NO' || data.frAnswers['FR.AC.7']?.risposta === 'NO';
  const tempAfsOutOfRange = data.frAnswers['FR.AF.5']?.risposta === 'NO' || data.frAnswers['FR.AF.6']?.risposta === 'NO';
  const sez8TempOutOfRange = (data.temperatureRows || []).some((r) => {
    const tAcs = parseFloat((r.tempAcs || '').replace(',', '.'));
    const tAfs = parseFloat((r.tempAfs || '').replace(',', '.'));
    return (!Number.isNaN(tAcs) && tAcs < t.acsErogazioneMinC) || (!Number.isNaN(tAfs) && tAfs > t.afsMaxC);
  });
  const sez8RicircoloCritico = !data.ricircoloNonPresente && (data.ricircoloRows || []).some((r) => {
    const tRit = parseFloat((r.tempRitorno || '').replace(',', '.'));
    if (!Number.isNaN(tRit)) {
      return tRit < t.acsRicircoloMinC;
    }
    return r.esito === 'CRITICO_LT_50';
  });

  if (tempAcsOutOfRange || tempAfsOutOfRange || sez8TempOutOfRange || sez8RicircoloCritico) {
    probPoints += 1.2;
    criticalPointsBio.push(
      `Temperature erogazione/accumulo/ricircolo in intervallo critico (soglie allerta: ACS < ${t.acsErogazioneMinC} °C, Ricircolo < ${t.acsRicircoloMinC} °C o AFS > ${t.afsMaxC} °C)`
    );
  }

  // Analytical Legionella exceedances (Sez. 8.8):
  const defaultOrdLimit = formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);
  const legionellaRows = (data.legionellaRows || []).filter((r) => r.puntoPrelievo && r.puntoPrelievo.trim() !== '');
  const legionellaExceededCount = legionellaRows.filter((r) => {
    const esito =
      evaluateSampleConformity(r.valoreRilevato || '', r.limiteRiferimento || defaultOrdLimit, false, t) ||
      r.esitoConformita;
    return esito === 'superamento';
  }).length;
  if (legionellaExceededCount > 0) {
    const lotAssessment = calculateLotPrevalence(
      legionellaRows,
      data.structure.tabellaRiferimento || 'TABELLA_6',
      data.structure.classePriorita,
      t
    );
    probPoints += lotAssessment.sogliaSuperata ? 2.4 : 1.4;
    criticalPointsBio.push(
      lotAssessment.sogliaSuperata
        ? `SUPERAMENTO soglia prevalenza lotto Legionella (${legionellaExceededCount}/${legionellaRows.length} punti positivi, ${lotAssessment.percentualePositivi.toFixed(1)}%)`
        : `Positività analitica Legionella spp. su ${legionellaExceededCount} punto/i di prelievo`
    );
  }

  // Stagnation & Dead legs:
  const deadLegsPresent = data.frAnswers['FR.AF.2']?.risposta === 'NO' || data.frAnswers['FR.AC.3']?.risposta === 'NO' ||
    data.ramiMortiRows.some((r) => r.condizione === 'ramo_morto' && r.ubicazione.trim() !== '');
  if (deadLegsPresent) {
    probPoints += 1.0;
    criticalPointsBio.push('Presenza di rami morti o linee a flusso rallentato non eliminate');
    criticalPointsFis.push('Tratti di conduttura con ristagno e assenza di ricircolo attivo');
  }

  // Serbatoi e accumuli:
  if (data.frAnswers['FR.AF.1']?.risposta === 'NO' || data.sez7Answers['A9']?.risposta === 'NO' || data.sez7Answers['A10']?.risposta === 'NO') {
    probPoints += 0.8;
    criticalPointsFis.push('Stoccaggio AFS con depositi visibili o pulizia periodica non documentata');
  }
  if (data.frAnswers['FR.AC.1']?.risposta === 'NO' || data.frAnswers['FR.AC.2']?.risposta === 'NO' || data.sez7Answers['B12']?.risposta === 'NO') {
    probPoints += 0.8;
    criticalPointsFis.push('Accumuli ACS con spurgo di fondo o disinfezione semestrale assenti');
  }

  // Disinfezione e trattamento (Sez. 2, Sez. 7, Sez. 8.4):
  if (data.structure.sistemaDisinfezione === 'NO' && totalFrNoPotabile >= 2) {
    probPoints += 0.7;
    criticalPointsGest.push('Assenza di sistema di disinfezione o barriera di controllo alternativa in continuo');
  }
  if (
    data.disinfectionKinetics?.includiNelReport &&
    data.disinfectionKinetics?.condizioneInefficaciaRilevata
  ) {
    probPoints += 0.9;
    criticalPointsBio.push('Cinetica di disinfezione c × t o pH non efficace rispetto al biofilm');
  }
  if (data.sez7Answers['C1']?.risposta === 'NO' || data.sez7Answers['C2']?.risposta === 'NO') {
    probPoints += 0.6;
    criticalPointsGest.push('Filtri con sedimenti o cartucce prive di sostituzione programmata');
  }

  // Materiali condutture, usura chimica e Piombo (D.Lgs. 18/2023 e D.Lgs. 102/2025):
  if (leadSamplingExceeded) {
    probPoints += 2.0;
    criticalPointsChim.push('SUPERAMENTO limite Piombo (Pb) a primo getto (> 10 µg/L): non conformità grave ai sensi del D.Lgs. 18/2023 e D.Lgs. 102/2025 (limite 10 µg/L, 5 µg/L dal 2036)');
  } else if (leadPipesPresent) {
    probPoints += 1.2;
    criticalPointsChim.push('Presenza accertata di condutture/raccordi in piombo (Pb): rischio cronico di cessione metallica');
  } else if (leadPipesSuspected || data.coldWater.epocaCostruzioneEdificio === 'ante_1970') {
    probPoints += 0.6;
    criticalPointsChim.push('Edificio storico (ante-1970) con possibile presenza di giunzioni o montanti in piombo: necessario monitoraggio a primo getto');
  }

  // ReMaF requirements (D.M. 174/2004 e biocidi PT4/PT5):
  if (data.structure.remfa?.conformitaDm174 === 'NO') {
    probPoints += 0.8;
    criticalPointsChim.push('Materiali a contatto non conformi al D.M. 174/2004 (rischio cessione)');
  }
  if (data.structure.remfa?.archiviazione5Anni === 'NO') {
    probPoints += 0.5;
    criticalPointsGest.push('Mancata conservazione digitale quinquennale (5 anni) delle dichiarazioni di conformità e fatture ReMaF');
  }

  const zincPipes = data.coldWater.materialeCondutture.acciaioZincato || data.hotWater.materialeCondutture.acciaioZincato;
  if (zincPipes && data.sez7Answers['D9']?.risposta === 'NO') {
    probPoints += 0.9;
    criticalPointsChim.push('Condutture in acciaio zincato con segni visibili di corrosione o possibile cessione metalli');
  }
  if (data.sez7Answers['A11']?.risposta === 'NO') {
    probPoints += 0.6;
    criticalPointsChim.push('Disconnettore di rete idrica municipale assente al punto di consegna (DM 25/2012 / UNI EN 1717)');
  }
  if (data.sez7Answers['C10']?.risposta === 'NO') {
    probPoints += 0.5;
    criticalPointsChim.push('Utilizzo di formulati non idonei o polifosfati non conformi alle acque potabili');
  }

  // Correlazione Check-list Manutenzione Valvole Termostatiche (TMV) e Miscelatori (Sez. 8-ter):
  if (tmvEval.deltaProbPoints > 0) {
    probPoints += tmvEval.deltaProbPoints;
    criticalPointsBio.push(...tmvEval.bioImpacts);
    criticalPointsFis.push(...tmvEval.fisImpacts);
    criticalPointsGest.push(...tmvEval.gestImpacts);
  }

  // Gestione documentale, GIDI e formazione (D.Lgs. 18/2023 - D.Lgs. 102/2025):
  const isTmvUnverified =
    !data.tmvAudit ||
    (isUnverifiedState(data.tmvAudit.presente) &&
      tmvEval.noCount === 0 &&
      tmvEval.siCount === 0 &&
      tmvEval.deviceCount === 0);

  const isSurveyCompletelyUnverified =
    !data.structure.tipologia &&
    !data.structure.classePriorita &&
    !VRACU_SCHEMA.section5.some((p) =>
      p.factors.some((f) => !isUnverifiedState(data.frAnswers[f.code]?.risposta))
    ) &&
    !VRACU_SCHEMA.section7.some((item) => !isUnverifiedState(data.sez7Answers[item.cod]?.risposta)) &&
    legionellaRows.length === 0 &&
    (data.leadRows || []).filter((r) => r.puntoPrelievo?.trim()).length === 0 &&
    isTmvUnverified;

  if (!isSurveyCompletelyUnverified && (!data.general.gidi?.denominazioneReferente || data.general.gidi.denominazioneReferente.trim() === '')) {
    probPoints += 0.5;
    criticalPointsGest.push('Gestore della Distribuzione Idrica Interna (GIDI) non formalmente nominato o registrato');
  }

  // Gestione documentale e formazione (D.Lgs. 18/2023):
  if (data.structure.registroIgiene === 'NO' || data.sez7Answers['F2']?.risposta === 'NO') {
    probPoints += 0.8;
    criticalPointsGest.push('Registro d\'igiene e manutenzione assente o non tracciabile');
  }
  if (data.structure.pianoGestione === 'NO' || data.sez7Answers['F1']?.risposta === 'NO') {
    probPoints += 0.8;
    criticalPointsGest.push('Piano di sicurezza dell\'acqua (PSA / autocontrollo) non implementato');
  }
  if (data.sez7Answers['F5']?.risposta === 'NO') {
    probPoints += 0.4;
    criticalPointsGest.push('Personale tecnico privo di formazione documentata sulla prevenzione del rischio idrico');
  }

  // Convert points to 1 - 5 probability scale:
  let calcP = 1;
  if (probPoints <= 1.0) {
    calcP = 1;
  } else if (probPoints <= 2.6) {
    calcP = 2;
  } else if (probPoints <= 4.5) {
    calcP = 3;
  } else if (probPoints <= 6.8) {
    calcP = 4;
  } else {
    calcP = 5;
  }

  const probabilitaCalcolata = calcP;

  // Handle overrides if specified by technician:
  const override = data.istisanOverride;
  const hasOverride = !!(override?.attivaOverride && (override.probabilita || override.gravita));
  const probabilitaEffettiva = hasOverride && override?.probabilita ? override.probabilita : probabilitaCalcolata;
  const gravitaEffettiva = hasOverride && override?.gravita ? override.gravita : gravitaCalcolata;
  const motivoOverride = override?.motivo || '';

  const punteggioRischio = probabilitaEffettiva * gravitaEffettiva;

  let livelloRischio: IstisanRiskLevel = 'BASSO';
  let livelloLabel = 'Rischio Basso (1 - 6)';
  let badgeClass = 'bg-emerald-50 text-emerald-800 border border-emerald-400 font-semibold';
  let giudizioSintetico = '';
  const azioniPrescritte: string[] = [];

  if (punteggioRischio >= 13) {
    livelloRischio = 'ALTO';
    livelloLabel = `Rischio Alto / Critico (${punteggioRischio}/25)`;
    badgeClass = 'bg-red-50 text-red-800 border-2 border-red-500 font-bold';
    giudizioSintetico = 'Rischio inaccettabile ai sensi dei Rapporti ISTISAN 22/32 e del D.Lgs. 18/2023. Sono presenti vulnerabilità critiche della popolazione esposta e/o anomalie impiantistiche gravi che richiedono misure correttive straordinarie immediate.';
    azioniPrescritte.push('Adozione immediata di misure di mitigazione straordinarie: sanificazione termica o shock chimico dell\'impianto secondo protocollo ISS.');
    azioniPrescritte.push('Installazione di filtri antibatterici terminali assoluti (0,2 µm) sui punti di erogazione a maggior rischio (docce, degenze, reparti critici).');
    azioniPrescritte.push('Revisione urgente del Piano di Sicurezza dell\'Acqua (PSA) con notifica delle non conformità alle autorità sanitarie e al gestore idrico.');
    azioniPrescritte.push('Bonifica tempestiva dei rami morti censiti e rimozione dei tratti ciechi.');
    azioniPrescritte.push('Campionamenti microbiologici straordinari immediati (Legionella spp. e Pseudomonas aeruginosa) con monitoraggio analitico serrato.');
  } else if (punteggioRischio >= 7) {
    livelloRischio = 'MEDIO';
    livelloLabel = `Rischio Medio / Moderato (${punteggioRischio}/25)`;
    badgeClass = 'bg-amber-50 text-amber-800 border-2 border-amber-500 font-bold';
    giudizioSintetico = 'Rischio moderato/controllato ai sensi dei Rapporti ISTISAN 22/32 e del D.Lgs. 18/2023. La struttura richiede azioni correttive programmate a medio termine e il rafforzamento delle misure preventive ordinarie.';
    azioniPrescritte.push('Programmazione della bonifica o sezionamento a monte dei rami morti e flussaggio settimanale registrato (15-20 min).');
    azioniPrescritte.push(`Verifica e ritaratura del bilanciamento della rete di ricircolo ACS per garantire costantemente ≥ ${t.acsRicircoloMinC} °C a tutte le colonne.`);
    azioniPrescritte.push('Pulizia, decalcificazione e sanificazione trimestrale dei terminali (rompigetto e soffioni doccia).');
    azioniPrescritte.push('Aggiornamento e tenuta rigorosa del Registro d\'Igiene e Manutenzione dell\'edificio con registrazione mensile delle temperature.');
    azioniPrescritte.push('Campionamenti periodici di sorveglianza per Legionella spp. con frequenza semestrale.');
  } else {
    livelloRischio = 'BASSO';
    if (isSurveyCompletelyUnverified && !hasOverride) {
      livelloLabel = `Stima Preliminare (${punteggioRischio}/25 · Dati da verificare)`;
      badgeClass = 'bg-slate-100 text-slate-800 border-2 border-slate-400 font-bold';
      giudizioSintetico = 'Valutazione preliminare non ancora consolidata: i parametri di struttura, i fattori di rischio (FR) e i rilievi in sito risultano ancora nello stato "Non verificato". Completare la raccolta dati prima di emettere il giudizio definitivo.';
    } else {
      livelloLabel = `Rischio Basso / Accettabile (${punteggioRischio}/25)`;
      badgeClass = 'bg-emerald-50 text-emerald-800 border-2 border-emerald-500 font-bold';
      giudizioSintetico = 'Rischio accettabile e sotto controllo ai sensi dei Rapporti ISTISAN 22/32 e del D.Lgs. 18/2023. L\'impianto presenta condizioni igienico-sanitarie buone e una gestione documentale idonea.';
    }
    azioniPrescritte.push('Mantenimento del Piano di Autocontrollo e applicazione costante delle procedure di sorveglianza ordinaria.');
    azioniPrescritte.push('Monitoraggio mensile delle temperature (mandata, ricircolo, stoccaggio ed erogazione).');
    azioniPrescritte.push('Pulizia e manutenzione ordinaria semestrale di accumuli, filtri e catini del sale.');
    azioniPrescritte.push('Flussaggio sistematico settimanale dei rubinetti e delle docce a scarso utilizzo.');
    azioniPrescritte.push('Campionamento microbiologico di verifica annuale ai sensi del D.Lgs. 18/2023.');
  }

  // Build the 4 hazard vectors
  const calcHazardScore = (critPointsCount: number, baseWeight: number): { score: number; level: IstisanRiskLevel } => {
    const raw = Math.min(5, Math.max(1, Math.round(baseWeight + (critPointsCount * 0.9))));
    const level: IstisanRiskLevel = raw >= 4 ? 'ALTO' : raw >= 3 ? 'MEDIO' : 'BASSO';
    return { score: raw, level };
  };

  const bioH = calcHazardScore(
    criticalPointsBio.length,
    legionellaExceededCount > 0 ? 4 : totalFrNoPotabile >= 4 ? 3 : 1
  );
  const chimH = calcHazardScore(
    criticalPointsChim.length,
    leadSamplingExceeded ? 3 : leadPipesPresent ? 2 : 1
  );
  const fisH = calcHazardScore(criticalPointsFis.length, deadLegsPresent ? 2 : 1);
  const gestH = calcHazardScore(criticalPointsGest.length, data.structure.registroIgiene === 'NO' ? 2 : 1);

  const hasAnyPotabileVerified = VRACU_SCHEMA.section5
    .filter((p) => p.id === 'FR_AF' || p.id === 'FR_AC')
    .some((p) => p.factors.some((f) => {
      const r = data.frAnswers[f.code]?.risposta;
      return r === 'SI' || r === 'NO' || r === 'NA';
    }));
  const isLeadVerified = cwLead !== 'NON_VERIFICATO' || hwLead !== 'NON_VERIFICATO';
  const isGestVerified = !isUnverifiedState(data.structure.pianoGestione) || !isUnverifiedState(data.structure.registroIgiene);

  const pericoli: IstisanHazardVector[] = [
    {
      id: 'microbiologico',
      title: 'Pericolo Microbiologico (Legionella spp., Pseudomonas, Biofilm)',
      description: 'Proliferazione batterica favorita da temperature critiche (25-45 °C), mancati flussaggi o assenza di biocida.',
      score: bioH.score,
      level: bioH.level,
      criticalPoints:
        criticalPointsBio.length > 0
          ? criticalPointsBio
          : hasAnyPotabileVerified
          ? ['Nessuna criticità microbiologica primaria accertata sui fattori verificati']
          : ['Dati microbiologici e termici non ancora verificati in sopralluogo']
    },
    {
      id: 'chimico',
      title: 'Pericolo Chimico e Cessione Materiali (D.Lgs. 18/2023 All. I Parte B)',
      description: 'Rischio cessione metalli pesanti (Pb, Ni, Cu), corrosione condutture o sottoprodotti di disinfezione.',
      score: chimH.score,
      level: chimH.level,
      criticalPoints:
        criticalPointsChim.length > 0
          ? criticalPointsChim
          : isLeadVerified
          ? ['Nessuna criticità chimica o presenza piombo rilevata sulle voci verificate']
          : ['Presenza piombo e requisiti materiali ReMaF non ancora verificati']
    },
    {
      id: 'fisico',
      title: 'Pericolo Fisico e Stagnazione Idrica (ISTISAN § 4.3)',
      description: 'Ristagno prolungato, rami morti, sedimenti e torbidità nei serbatoi di accumulo o cali di portata.',
      score: fisH.score,
      level: fisH.level,
      criticalPoints:
        criticalPointsFis.length > 0
          ? criticalPointsFis
          : hasAnyPotabileVerified
          ? ['Nessun ristagno o ramo morto rilevato sulle voci verificate']
          : ['Condizioni di ristagno e accumuli idrici non ancora verificati']
    },
    {
      id: 'gestionale',
      title: 'Pericolo Gestionale e Manutenzione (D.Lgs. 18/2023 Art. 9)',
      description: 'Lacune nel registro igiene, piano di autocontrollo assente, mancata formazione o controlli sporadici.',
      score: gestH.score,
      level: gestH.level,
      criticalPoints:
        criticalPointsGest.length > 0
          ? criticalPointsGest
          : isGestVerified
          ? ['Documentazione gestionale verificata senza criticità rilevate']
          : ['Piano di autocontrollo, registro igiene e GIDI non ancora verificati']
    }
  ];

  return {
    probabilitaCalcolata,
    gravitaCalcolata,
    probabilitaEffettiva,
    gravitaEffettiva,
    hasOverride,
    motivoOverride,
    punteggioRischio,
    livelloRischio,
    livelloLabel,
    badgeClass,
    azioniPrescritte,
    giudizioSintetico,
    pericoli,
    isPreliminare: isSurveyCompletelyUnverified && !hasOverride,
    tmvEvaluation: tmvEval
  };
}

export function getDefaultLegionellaLimit(
  tabellaRiferimento: string,
  repartiCritici?: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): string {
  const t = sanitizeAlertThresholds(thresholds);
  if (
    repartiCritici === 'SI' ||
    tabellaRiferimento === 'LIMITE_100_UFCL' ||
    tabellaRiferimento === 'LIMITE_100_UFC' ||
    tabellaRiferimento === 'TABELLA_8'
  ) {
    return formatLegionellaLimitLabel(t.legionellaCriticoUfcL);
  }
  return formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);
}

function parseThresholdFromLimitString(limiteStr: string | undefined, fallback: number, isLead?: boolean): number {
  if (!limiteStr) return fallback;
  if (isLead) {
    const lMatch = limiteStr.match(/(\d+[.,]?\d*)/);
    return lMatch ? parseFloat(lMatch[1].replace(',', '.')) : fallback;
  }
  const normalizedMatch = limiteStr.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
  if (!normalizedMatch) return fallback;
  const rawToken = normalizedMatch[1];
  const cleaned = /^\d{1,3}(?:\.\d{3})+$/.test(rawToken)
    ? rawToken.replace(/\./g, '')
    : rawToken.replace(',', '.');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function evaluateSampleConformity(
  valore: string,
  limiteStr?: string,
  isLead?: boolean,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): 'conforme' | 'superamento' | 'in_attesa' | '' {
  if (!valore || !valore.trim()) {
    return '';
  }
  const t = sanitizeAlertThresholds(thresholds);
  const v = valore.toLowerCase().trim();
  if (
    v === 'in attesa' ||
    v === 'in analisi' ||
    v === 'in corso' ||
    v === 'ndr' ||
    v === '—' ||
    v === '-' ||
    v.includes('non determinabil') ||
    v.includes('in attesa')
  ) {
    return 'in_attesa';
  }

  if (
    v.includes('assente') ||
    v.includes('non rilevato') ||
    v.includes('non rilevabile') ||
    v.includes('negativo') ||
    /\bn\.?\s*d\.?\b/.test(v) ||
    v.includes('< lod') ||
    v.includes('<lod') ||
    v === '0' ||
    v === '0,0' ||
    v === '0.0'
  ) {
    return 'conforme';
  }

  if (
    v.includes('superamento') ||
    v.includes('non conforme') ||
    v.includes('positiv') ||
    v.includes('presente')
  ) {
    return 'superamento';
  }

  if (v.startsWith('<')) {
    const numPart = v.replace('<', '').trim();
    const match = numPart.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
    if (match) {
      const token = match[1];
      const cleanedVal = /^\d{1,3}(?:\.\d{3})+$/.test(token)
        ? token.replace(/\./g, '')
        : token.replace(',', '.');
      const valNum = parseFloat(cleanedVal);
      const fallback = isLead ? 10 : t.legionellaOrdinarioUfcL;
      const threshold = parseThresholdFromLimitString(limiteStr, fallback, isLead);
      return valNum <= threshold ? 'conforme' : 'superamento';
    }
    return 'conforme';
  }

  const numMatch = v.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
  if (!numMatch) {
    return '';
  }

  const numToken = numMatch[1];
  const numCleaned = /^\d{1,3}(?:\.\d{3})+$/.test(numToken)
    ? numToken.replace(/\./g, '')
    : numToken.replace(',', '.');
  const num = parseFloat(numCleaned);

  if (isLead) {
    const leadThreshold = parseThresholdFromLimitString(limiteStr, 10, true);
    return num > leadThreshold ? 'superamento' : 'conforme';
  }

  const legThreshold = parseThresholdFromLimitString(limiteStr, t.legionellaOrdinarioUfcL, false);
  return num >= legThreshold ? 'superamento' : 'conforme';
}

export function calculateLeadAssessment(rows: LeadSamplingRow[]): LeadSamplingAssessment {
  const activeRows = (rows || []).filter((r) => r.puntoPrelievo && r.puntoPrelievo.trim() !== '');
  if (activeRows.length === 0) {
    return {
      totaleCampioni: 0,
      campioniConformi: 0,
      campioniSuperamento: 0,
      esitoGlobale: 'NESSUN_CAMPIONE',
      dettagliCritici: []
    };
  }

  let conformi = 0;
  let superamenti = 0;
  const dettagli: string[] = [];

  for (const r of activeRows) {
    const esito = r.esitoConformita || evaluateSampleConformity(r.valoreRilevatoUgL || '', r.limiteUgL || '10 µg/L', true);
    if (esito === 'superamento') {
      superamenti++;
      dettagli.push(`${r.puntoPrelievo}: ${r.valoreRilevatoUgL || 'valore non specificato'} µg/L (limite ${r.limiteUgL || '10 µg/L'})`);
    } else if (esito === 'conforme') {
      conformi++;
    }
  }

  return {
    totaleCampioni: activeRows.length,
    campioniConformi: conformi,
    campioniSuperamento: superamenti,
    esitoGlobale: superamenti > 0 ? 'SUPERAMENTO' : conformi > 0 ? 'CONFORME' : 'NESSUN_CAMPIONE',
    dettagliCritici: dettagli
  };
}

export function calculateLotPrevalence(
  rows: LegionellaSamplingRow[],
  tabellaRiferimento: string,
  classePriorita?: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): LotPrevalenceAssessment {
  const t = sanitizeAlertThresholds(thresholds);
  const validRows = (rows || []).filter((r) => r.puntoPrelievo && r.puntoPrelievo.trim() !== '');
  const totali = validRows.length;

  const isZeroTolerance =
    tabellaRiferimento === 'LIMITE_100_UFCL' ||
    tabellaRiferimento === 'LIMITE_100_UFC' ||
    classePriorita === 'CLASSE_A';

  let soglia = 20;
  if (isZeroTolerance) {
    soglia = 1; // Any positive sample triggers action
  } else if (tabellaRiferimento === 'TABELLA_11') {
    soglia = 30;
  } else {
    soglia = 20;
  }

  if (totali === 0) {
    return {
      totaleCampioni: 0,
      positiviConta: 0,
      percentualePositivi: 0,
      sogliaAttivazione: soglia,
      sogliaSuperata: false,
      tabellaApplicata: tabellaRiferimento,
      giudizioPrevalenza: 'Nessun campione registrato',
      azioniRichieste: []
    };
  }

  const fallbackLimitStr = formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);
  let positivi = 0;
  for (const r of validRows) {
    const computedEsito = evaluateSampleConformity(
      r.valoreRilevato || '',
      r.limiteRiferimento || fallbackLimitStr,
      false,
      t
    );
    const esito = computedEsito || r.esitoConformita;
    if (esito === 'superamento') {
      positivi++;
    }
  }

  const perc = totali > 0 ? Math.round((positivi / totali) * 1000) / 10 : 0;
  const superata = isZeroTolerance ? positivi > 0 : perc >= soglia;
  const azioni: string[] = [];

  if (superata) {
    if (tabellaRiferimento === 'TABELLA_11' || isZeroTolerance) {
      azioni.push('SUPERAMENTO SOGLIA PREVALENZA TABELLA 11 / CLASSE A (≥ 30% o qualsiasi positività in area critica): Attivazione immediata delle misure di bonifica straordinaria e shock termico/chimico.');
      azioni.push('Installazione immediata di filtri antibatterici assoluti (0,2 µm) su tutte le docce e rubinetti di degenza.');
      azioni.push('Revisione urgente del Piano di Sicurezza delle Acque (PSA) e comunicazione formale al Dipartimento di Prevenzione ATS/ASL.');
      azioni.push('Ricampionamento di controllo a 48 ore post-bonifica su tutti i punti del lotto.');
    } else {
      azioni.push(`SUPERAMENTO SOGLIA PREVALENZA TABELLA 6 (≥ 20% campioni positivi): Presenza di contaminazione diffusa del lotto.`);
      azioni.push('Sanificazione immediata del circuito mediante shock termico o disinfezione chimica e bonifica terminali.');
      azioni.push(`Verifica della corretta temperatura di accumulo (≥ ${t.acsAccumuloMinC} °C) e ritorno ricircolo (≥ ${t.acsRicircoloMinC} °C).`);
      azioni.push('Ripetizione del campionamento su almeno il doppio dei punti entro 30 giorni.');
    }
  } else if (positivi > 0) {
    azioni.push(`Contaminazione localizzata (< ${soglia}% dei punti): bonifica e decalcificazione dei terminali risultati positivi, flussaggi prolungati e ricampionamento mirato.`);
  } else {
    azioni.push('Lotto microbiologicamente conforme: mantenere le procedure ordinarie del Piano di Autocontrollo e monitoraggio temperature.');
  }

  return {
    totaleCampioni: totali,
    positiviConta: positivi,
    percentualePositivi: perc,
    sogliaAttivazione: soglia,
    sogliaSuperata: superata,
    tabellaApplicata: tabellaRiferimento,
    giudizioPrevalenza: superata
      ? isZeroTolerance
        ? `CRITICITÀ ELEVATA: ${positivi} campione/i positivo/i in area prioritaria (tolleranza zero, ${perc}%)`
        : `CRITICITÀ ELEVATA: Prevalenza del lotto ${perc}% (≥ soglia ${soglia}%)`
      : positivi > 0
      ? `MONITORAGGIO: Prevalenza del lotto ${perc}% (< soglia ${soglia}%)`
      : 'CONFORME: Nessun campione positivo (0% prevalenza)',
    azioniRichieste: azioni
  };
}

export function calculateDisinfectionKinetics(
  input: Partial<DisinfectionKinetics>
): DisinfectionKinetics {
  const agente = input.agenteDisinfettante !== undefined ? input.agenteDisinfettante : 'ipoclorito_sodio';
  const c = input.concentrazioneResiduo ?? (agente === '' ? 0 : 0.2);
  const t = input.tempoContattoMinuti ?? (agente === '' ? 0 : 30);
  const ph = input.phRilevato ?? 7.4;
  const temp = input.temperaturaAcqua ?? 20;
  const ct = Math.round(c * t * 100) / 100;

  if (!agente) {
    return {
      agenteDisinfettante: '',
      concentrazioneResiduo: c,
      tempoContattoMinuti: t,
      phRilevato: ph,
      temperaturaAcqua: temp,
      prodottoCt: 0,
      frazioneAcidoIpoclorosoPercentuale: 0,
      condizioneInefficaciaRilevata: false,
      motivazioneInefficacia: '',
      raccomandazioneAzione: 'Nessun agente disinfettante selezionato o rilievo non ancora compilato.',
      includiNelReport: input.includiNelReport ?? false
    };
  }

  // Fraction of active hypochlorous acid (HClO) = 1 / (1 + 10^(pH - pKa))
  let percAttiva = 100;
  if (agente === 'ipoclorito_sodio' || agente === 'cloro_gas') {
    const pKa = 7.53;
    percAttiva = Math.round((1 / (1 + Math.pow(10, ph - pKa))) * 1000) / 10;
  } else if (agente === 'biossido_cloro') {
    percAttiva = 95.0;
  } else if (agente === 'perossido_argento') {
    percAttiva = 90.0;
  }

  let inefficace = false;
  let motivazione = '';

  if (agente === 'ipoclorito_sodio' || agente === 'cloro_gas') {
    if (ph > 7.5 && temp > 30) {
      inefficace = true;
      motivazione = `CRITICITÀ DUPLICE: pH (${ph} > 7.5) riduce la frazione biocida attiva (HClO) al ${percAttiva}%, e la temperatura elevata (${temp} °C > 30 °C) accelera la degradazione rapida del cloro libero residuo, rendendo il trattamento inefficace contro il biofilm di Legionella.`;
    } else if (ph > 7.5) {
      inefficace = true;
      motivazione = `pH alcalino (${ph} > 7.5): oltre il 50% del cloro si dissocia nello ione ipoclorito (ClO-), avente potere biocida fino a 80-100 volte inferiore all'acido ipocloroso indissociato (HClO = ${percAttiva}%). Raccomandata correzione con riduttore di pH o passaggio a biossido di cloro.`;
    } else if (temp > 30) {
      inefficace = true;
      motivazione = `Temperatura dell'acqua elevata (${temp} °C > 30 °C): il cloro libero evapora e decade rapidamente nelle tubazioni, lasciando i terminali distali privi di copertura residua sufficiente.`;
    } else if (ct < 5) {
      inefficace = true;
      motivazione = `Prodotto c x t insufficiente (${ct} mg*min/L < 5 mg*min/L per cloro attivo): tempo di contatto o dosaggio non adeguati per la penetrazione nel biofilm.`;
    }
  } else if (agente === 'biossido_cloro') {
    if (temp > 60) {
      inefficace = true;
      motivazione = `Temperatura ACS molto elevata (${temp} °C > 60 °C): degassamento del biossido di cloro disciolto con riduzione drastica della persistenza.`;
    } else if (c < 0.1) {
      inefficace = true;
      motivazione = 'Residuo di biossido di cloro < 0.1 mg/L ai terminali distali: concentrazione inferiore alla soglia minima di efficacia anti-Legionella.';
    }
  } else if (agente === 'perossido_argento') {
    if (c > 0 && c < 10) {
      inefficace = true;
      motivazione = `Residuo di perossido d'idrogeno/argento (${c} mg/L) inferiore al range minimo efficace (10 - 25 mg/L in continuo).`;
    } else if (ct <= 0) {
      inefficace = true;
      motivazione = 'Concentrazione o tempo di contatto nulli per il trattamento perossido/argento.';
    }
  }

  let raccomandazione = '';
  if (inefficace) {
    if ((agente === 'ipoclorito_sodio' || agente === 'cloro_gas') && ph > 7.5) {
      raccomandazione = 'Installare dosatore automatico di acido correttore di pH (target 6.8 - 7.2) oppure sostituire la stazione di dosaggio con biossido di cloro in situ (indipendente dal pH).';
    } else {
      raccomandazione = 'Aumentare il tempo di contatto t (volume serbatoio di miscelazione) o ritarare la pompa dosatrice per garantire c x t conforme.';
    }
  } else {
    raccomandazione = `Parametri di disinfezione idonei: c x t = ${ct} mg*min/L con frazione attiva ${percAttiva}%. Mantenere la verifica settimanale.`;
  }

  return {
    agenteDisinfettante: agente,
    concentrazioneResiduo: c,
    tempoContattoMinuti: t,
    phRilevato: ph,
    temperaturaAcqua: temp,
    prodottoCt: ct,
    frazioneAcidoIpoclorosoPercentuale: percAttiva,
    condizioneInefficaciaRilevata: inefficace,
    motivazioneInefficacia: motivazione,
    raccomandazioneAzione: raccomandazione,
    includiNelReport: input.includiNelReport ?? true
  };
}

export function evaluateMaterialBiocideCompatibility(
  materials: string[],
  biocideType: string
): MaterialBiocideCompatibilityItem[] {
  const result: MaterialBiocideCompatibilityItem[] = [];
  const biocide = (biocideType || '').toLowerCase();
  const isChlorine = biocide.includes('cloro') || biocide.includes('ipoclorito');
  const isClO2 = biocide.includes('biossido');

  for (const m of materials) {
    const mat = (m || '').toLowerCase();
    if (mat.includes('zincato') || mat.includes('acciaio zincato')) {
      if (isChlorine) {
        result.push({
          materiale: 'Acciaio zincato',
          biocida: biocideType || 'Ipoclorito di sodio / Derivati del cloro',
          compatibilita: 'INCOMPATIBILE',
          criticitaRilevata: 'Grave corrosione perforante della zincatura e rilascio massivo di zinco e ferro nell\'acqua potabile. Formazione rapida di ruggine e fessurazioni.',
          raccomandazione: 'VIETATO l\'uso continuo di derivati del cloro su acciaio zincato. Sostituzione delle tubazioni o passaggio a perossido d\'idrogeno/argento a dosaggio controllato.'
        });
      } else if (isClO2) {
        result.push({
          materiale: 'Acciaio zincato',
          biocida: biocideType || 'Biossido di cloro',
          compatibilita: 'CRITICA',
          criticitaRilevata: 'Attacco corrosivo dello strato di zinco se la concentrazione supera 0.3 mg/L o con acque a bassa durezza (< 15 °f).',
          raccomandazione: 'Monitorare rigorosamente il residuo ≤ 0.20 mg/L e verificare periodicamente lo spessore tubazioni.'
        });
      } else {
        result.push({
          materiale: 'Acciaio zincato',
          biocida: biocideType || 'Trattamento termico / Altro',
          compatibilita: 'COMPATIBILE_CON_LIMITI',
          criticitaRilevata: 'Vulnerabilità termica: a T > 60 °C inversione di polarità della coppia zinco-ferro con incremento corrosione.',
          raccomandazione: 'Limitare shock termici oltre 65 °C e verificare sedimenti nei filtri.'
        });
      }
    } else if (mat.includes('rame')) {
      if (isClO2) {
        result.push({
          materiale: 'Rame',
          biocida: biocideType || 'Biossido di cloro',
          compatibilita: 'COMPATIBILE_CON_LIMITI',
          criticitaRilevata: 'Buona resistenza generale; a pH acido (< 7.0) e concentrazioni elevate (> 0.4 mg/L) rischio di pitting o rilascio di ioni rame.',
          raccomandazione: 'Mantenere pH tra 7.2 e 7.8 e dosaggio proporzionale 0.2 - 0.3 mg/L.'
        });
      } else if (isChlorine) {
        result.push({
          materiale: 'Rame',
          biocida: biocideType || 'Ipoclorito di sodio',
          compatibilita: 'COMPATIBILE_CON_LIMITI',
          criticitaRilevata: 'Rischio corrosione puntiforme (pitting) in presenza di cloruri elevati e acque dolci o addolcite < 15 °f.',
          raccomandazione: 'Assicurare durezza residua ≥ 15 °f a valle addolcitore per favorire film protettivo di carbonato di calcio.'
        });
      } else {
        result.push({
          materiale: 'Rame',
          biocida: biocideType || 'Perossido / Sanificazione termica',
          compatibilita: 'COMPATIBILE',
          criticitaRilevata: 'Ottima compatibilità chimica e batteriostatica naturale delle superfici in rame.',
          raccomandazione: 'Nessuna incompatibilità riscontrata con le normali concentrazioni d\'esercizio.'
        });
      }
    } else if (mat.includes('multistrato') || mat.includes('pe') || mat.includes('ppr') || mat.includes('polietilene') || mat.includes('polipropilene')) {
      if (isClO2) {
        result.push({
          materiale: 'Multistrato / Polimeri (PE-X / PP-R)',
          biocida: biocideType || 'Biossido di cloro',
          compatibilita: 'COMPATIBILE_CON_LIMITI',
          criticitaRilevata: 'A temperature > 60 °C e sovradisdosaggi (> 0.5 mg/L), possibile infragilimento o ossidazione superficiale del polimero interno (PE-X).',
          raccomandazione: 'Certificare idoneità delle tubazioni ai sensi del D.M. 174/2004 e linee guida ReMaF per contatto prolungato con ClO2.'
        });
      } else {
        result.push({
          materiale: 'Multistrato / PE-X / PP-R',
          biocida: biocideType || 'Disinfezione chimica / fisica',
          compatibilita: 'COMPATIBILE',
          criticitaRilevata: 'Nessun fenomeno corrosivo galvano-metallico; assenza di ruggine.',
          raccomandazione: 'Verificare solo la tenuta termica continua max 70 °C su raccordi plastici.'
        });
      }
    } else if (mat.includes('piombo')) {
      result.push({
        materiale: 'Piombo (o leghe con piombo)',
        biocida: biocideType || 'Qualsiasi biocida ossidante',
        compatibilita: 'INCOMPATIBILE',
        criticitaRilevata: 'CRITICITÀ TOSSICOLOGICA: i disinfettanti ossidanti (cloro, biossido) aggrediscono i depositi di piombo favorendo la lisciviazione e superamento del limite di 10 µg/L (5 µg/L).',
        raccomandazione: 'SOSTITUZIONE OBBLIGATORIA delle condutture in piombo ai sensi del D.Lgs. 18/2023 e D.Lgs. 102/2025.'
      });
    }
  }

  if (result.length === 0) {
    result.push({
      materiale: 'Materiali standard (Rame, Multistrato)',
      biocida: biocideType || 'Biocida non specificato',
      compatibilita: 'COMPATIBILE',
      criticitaRilevata: 'Nessuna incompatibilità materiale-biocida rilevata nei circuiti ispezionati.',
      raccomandazione: 'Mantenere i dosaggi nei range prescritti dal fabbricante del biocida e monitorare i filtri.'
    });
  }

  return result;
}

export function getThreeStageRiskLevel(score: number): 'BASSO' | 'MEDIO' | 'ALTO' {
  if (score >= 13) return 'ALTO';
  if (score >= 7) return 'MEDIO';
  return 'BASSO';
}

export function recalculateThreeStageNode(node: ThreeStageRiskNode): ThreeStageRiskNode {
  const p0 = Math.min(5, Math.max(1, Math.round(Number(node.probabilitaIniziale) || 1)));
  const g0 = Math.min(5, Math.max(1, Math.round(Number(node.gravitaIniziale) || 1)));
  const cRaw = Math.round(Number(node.efficaciaControlloC) || 1);
  const c = cRaw === 3 ? 3 : cRaw === 2 ? 2 : 1;

  // Stadio 1: R0 = P0 x G0
  const rischioIniziale = p0 * g0;
  const livelloIniziale = getThreeStageRiskLevel(rischioIniziale);

  // Stadio 2: G0 bloccata across all 3 stages; C in {1, 2, 3} abbatte P di 0, 1 o 2
  const deltaP = c === 3 ? 2 : c === 2 ? 1 : 0;
  const pRes = Math.max(1, p0 - deltaP);
  const rischioResiduo = pRes * g0;
  const livelloResiduo = getThreeStageRiskLevel(rischioResiduo);

  // Stadio 3: R_post = P_post x G0 con P_post = max(1, P_res - 1)
  const pPost = Math.max(1, pRes - 1);
  const rischioPostIntervento = pPost * g0;
  const livelloPostIntervento = getThreeStageRiskLevel(rischioPostIntervento);

  return {
    ...node,
    probabilitaIniziale: p0,
    gravitaIniziale: g0,
    rischioIniziale,
    livelloIniziale,
    efficaciaControlloC: c,
    probabilitaResidua: pRes,
    rischioResiduo,
    livelloResiduo,
    probabilitaPostIntervento: pPost,
    rischioPostIntervento,
    livelloPostIntervento
  };
}

export function createDefaultThreeStageNodes(): ThreeStageRiskNode[] {
  const rawNodes: ThreeStageRiskNode[] = [
    {
      nodoId: 'nodo-1',
      nomeNodo: 'Punto di Consegna e Trattamento Acque (Filtrazione/Addolcimento)',
      descrizionePericolo: 'Penetrazione di sedimenti o fornitura idrica non potabile; cessione di metalli o mancata disinfezione sodica delle resine.',
      probabilitaIniziale: 2,
      gravitaIniziale: 3,
      rischioIniziale: 6,
      livelloIniziale: 'BASSO',
      misuraControllo: 'Filtro di sicurezza autopulente 50 µm con manometro differenziale; disinfezione automatica ad ogni rigenerazione addolcitore; campionamento semestrale.',
      efficaciaControlloC: 2,
      rischioResiduo: 3,
      livelloResiduo: 'BASSO',
      azioneMiglioramento: 'Installazione conta-litri volumetrico con allarme blocco rigenerazione.',
      rischioPostIntervento: 3,
      livelloPostIntervento: 'BASSO'
    },
    {
      nodoId: 'nodo-2',
      nomeNodo: 'Centrale Termica e Accumuli ACS (Bollitori/Scambiatori)',
      descrizionePericolo: 'Stratificazione termica con fondo accumulo < 60 °C, deposito di fango/calcare sul fondo e proliferazione massiva di Legionella.',
      probabilitaIniziale: 4,
      gravitaIniziale: 4,
      rischioIniziale: 16,
      livelloIniziale: 'ALTO',
      misuraControllo: 'Mantenimento temperatura fondo ≥ 60 °C; spurgo settimanale della valvola di fondo; disinfezione semestrale programmata con registrazione.',
      efficaciaControlloC: 3,
      rischioResiduo: 8,
      livelloResiduo: 'MEDIO',
      azioneMiglioramento: 'Installazione pompa di miscelazione fondo-mandata (destratificatore) per omogeneizzare la temperatura.',
      rischioPostIntervento: 4,
      livelloPostIntervento: 'BASSO'
    },
    {
      nodoId: 'nodo-3',
      nomeNodo: 'Rete di Ricircolo ACS e Montanti di Piano',
      descrizionePericolo: 'Sbilanciamento idraulico delle colonne con ritorno < 50 °C; ristagno prolungato nelle diramazioni orizzontali.',
      probabilitaIniziale: 3,
      gravitaIniziale: 4,
      rischioIniziale: 12,
      livelloIniziale: 'MEDIO',
      misuraControllo: 'Pompa di ricircolo in marcia continua 24/7; valvole di bilanciamento termostatico alla base di ciascuna colonna; rilievo mensile temperature di ritorno.',
      efficaciaControlloC: 2,
      rischioResiduo: 8,
      livelloResiduo: 'MEDIO',
      azioneMiglioramento: 'Taratura dinamica delle valvole di ritorno e isolamento termico dei tratti di colonna esposti nei cavedi.',
      rischioPostIntervento: 4,
      livelloPostIntervento: 'BASSO'
    },
    {
      nodoId: 'nodo-4',
      nomeNodo: 'Rami Morti e Tubazioni a Scarso Utilizzo',
      descrizionePericolo: 'Ristagno idrico completo (> 7 giorni) in tratti ciechi dismessi o erogatori non flussati con sviluppo di biofilm maturo e rilascio a valle.',
      probabilitaIniziale: 4,
      gravitaIniziale: 4,
      rischioIniziale: 16,
      livelloIniziale: 'ALTO',
      misuraControllo: 'Procedura documentata di flussaggio settimanale 15-20 min per tutti i terminali poco usati.',
      efficaciaControlloC: 2,
      rischioResiduo: 12,
      livelloResiduo: 'MEDIO',
      azioneMiglioramento: 'Taglio fisico e sezionamento a filo colonna di tutti i rami morti individuati.',
      rischioPostIntervento: 8,
      livelloPostIntervento: 'MEDIO'
    },
    {
      nodoId: 'nodo-5',
      nomeNodo: 'Terminali di Erogazione (Docce, Rubinetti, Soffioni)',
      descrizionePericolo: 'Generazione di aerosol inalabile contaminato da Legionella; incrostazioni calcaree sui rompigetto favorenti la carica batterica; cessione piombo.',
      probabilitaIniziale: 3,
      gravitaIniziale: 4,
      rischioIniziale: 12,
      livelloIniziale: 'MEDIO',
      misuraControllo: 'Pulizia e decalcificazione trimestrale di rompigetto e doccette con acido citrico/disinfettante; sostituzione semestrale guarnizioni.',
      efficaciaControlloC: 2,
      rischioResiduo: 8,
      livelloResiduo: 'MEDIO',
      azioneMiglioramento: 'Installazione filtri terminali assoluti 0,2 µm nei reparti degenza ad alto rischio o utenza fragile.',
      rischioPostIntervento: 4,
      livelloPostIntervento: 'BASSO'
    },
    {
      nodoId: 'nodo-6',
      nomeNodo: 'Impianti Speciali (UTA / Torri Evaporative / Idromassaggi)',
      descrizionePericolo: 'Aerosolizzazione massiva su ampie volumetrie d\'aria (torri) o inalazione diretta in ambienti confinati (vasche/UTA).',
      probabilitaIniziale: 2,
      gravitaIniziale: 5,
      rischioIniziale: 10,
      livelloIniziale: 'MEDIO',
      misuraControllo: 'Trattamento biocida continuo in linea; sanificazione semestrale registrata; iscrizione a catasto comunale/regionale.',
      efficaciaControlloC: 2,
      rischioResiduo: 5,
      livelloResiduo: 'BASSO',
      azioneMiglioramento: 'Installazione sensore di conducibilità e spurgo automatico in continuo per evitare sovrasaturazione sali.',
      rischioPostIntervento: 5,
      livelloPostIntervento: 'BASSO'
    }
  ];

  return rawNodes.map(recalculateThreeStageNode);
}

export function checkAccessibilityDependencyWarnings(
  sez7Answers: Record<string, { risposta: string }>
): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = [];

  // B4 governor: È possibile misurare la temperatura sul fondo dell'accumulo?
  // Se B4 = NO, B5 (temperatura stoccaggio fondo >= 60 °C) non può essere dichiarata conforme (SI)
  const b4 = sez7Answers['B4']?.risposta;
  const b5 = sez7Answers['B5']?.risposta;
  if (b4 === 'NO' && b5 === 'SI') {
    issues.push({
      severity: 'ERROR',
      section: 'Sezione 7',
      sectionId: 'sec-7',
      targetId: 'sez7-B5',
      code: 'B5',
      message: 'Incongruenza B4/B5: il fondo accumulo non è misurabile (B4 = NO), quindi B5 non può essere dichiarato conforme (SI). Va marcato come "non verificata" / non applicabile.',
      hint: 'Modifica la voce B5 oppure rendi misurabile il fondo accumulo (B4).'
    });
  }

  // A9: se A9 = NO (serbatoi AFS privi di coperture integre o con depositi visibili), A10 pulizia va verificata attentamente
  const a9 = sez7Answers['A9']?.risposta;
  const a10 = sez7Answers['A10']?.risposta;
  if (a9 === 'NO' && a10 === 'SI') {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 7',
      sectionId: 'sec-7',
      targetId: 'sez7-A10',
      code: 'A9-A10',
      message: 'Verifica A9/A10: Riscontrate anomalie o depositi nei serbatoi AFS (A9 = NO) nonostante pulizia annuale dichiarata (A10 = SI). Annotare lo stato di fatto.',
      hint: 'Descrivi in rilievo lo stato dei depositi e la data dell\'ultima pulizia.'
    });
  }

  return issues;
}

export function syncPlantPresence(
  data: VracuChecklistData,
  plant: 'torri' | 'aeraulici' | 'riuniti' | 'piscine' | 'vasche' | 'irrigazione' | 'fontane',
  status: boolean | FourState | PlantPresenceFourState
): VracuChecklistData {
  const updated: VracuChecklistData = {
    ...data,
    coolingTowers: { ...data.coolingTowers },
    aeraulic: { ...data.aeraulic },
    otherPlantsPresence: { ...data.otherPlantsPresence },
    frAnswers: { ...data.frAnswers },
    sez9Components: { ...data.sez9Components }
  };

  const normalizedState: 'SI' | 'NO' | 'NA' | 'NON_VERIFICATO' =
    status === true || status === 'SI' || status === 'presente'
      ? 'SI'
      : status === false || status === 'NO' || status === 'assente'
      ? 'NO'
      : status === 'NA' || status === 'na'
      ? 'NA'
      : 'NON_VERIFICATO';

  const autoNoteNo = 'Impianto non presente presso la struttura (dichiarato assente in sopralluogo)';
  const autoNoteNa =
    data.naMotivi?.[`plant_${plant}`]?.trim() ||
    'Impianto non applicabile alla struttura in esame (N.A.)';

  const applyFactorState = (codes: string[], compId?: string, absentCompText?: string) => {
    for (const code of codes) {
      if (normalizedState === 'NO') {
        updated.frAnswers[code] = { risposta: 'NA', note: autoNoteNo };
      } else if (normalizedState === 'NA') {
        updated.frAnswers[code] = { risposta: 'NA', note: autoNoteNa };
      } else if (normalizedState === 'NON_VERIFICATO') {
        updated.frAnswers[code] = { risposta: 'NON_VERIFICATO', note: '' };
      } else if (updated.frAnswers[code]?.risposta === 'NA') {
        updated.frAnswers[code] = { risposta: 'NON_VERIFICATO', note: '' };
      }
    }

    if (compId && updated.sez9Components[compId]) {
      if (normalizedState === 'NO' || normalizedState === 'NA') {
        updated.sez9Components[compId] = {
          esito: 'non_presente',
          statoDiFatto:
            normalizedState === 'NA'
              ? autoNoteNa
              : absentCompText || 'Impianto non presente nella struttura.'
        };
      } else if (normalizedState === 'NON_VERIFICATO') {
        updated.sez9Components[compId] = {
          esito: 'non_verificato',
          statoDiFatto: ''
        };
      } else if (updated.sez9Components[compId].esito === 'non_presente') {
        updated.sez9Components[compId] = {
          esito: 'non_verificato',
          statoDiFatto: ''
        };
      }
    }
  };

  if (plant === 'torri') {
    updated.coolingTowers.presente = normalizedState;
    applyFactorState(
      ['FR.TC.1', 'FR.TC.2', 'FR.TC.3'],
      'torri_evaporative',
      'Torri evaporative o condensatori evaporativi assenti nel complesso immobiliare.'
    );
  } else if (plant === 'aeraulici') {
    updated.aeraulic.presente = normalizedState;
    applyFactorState(
      ['FR.IA.1', 'FR.IA.2'],
      'uta_umidificazione',
      'Impianto aeraulico con umidificazione ad acqua assente.'
    );
  } else {
    const otherState =
      normalizedState === 'SI'
        ? 'presente'
        : normalizedState === 'NO'
        ? 'assente'
        : normalizedState === 'NA'
        ? 'na'
        : 'non_verificato';

    if (plant === 'riuniti') {
      updated.otherPlantsPresence.riuniti = otherState;
      applyFactorState(['FR.RO']);
    } else if (plant === 'piscine') {
      updated.otherPlantsPresence.piscine = otherState;
      applyFactorState(['FR.PI']);
    } else if (plant === 'vasche') {
      updated.otherPlantsPresence.vasche = otherState;
      applyFactorState(['FR.VI']);
    } else if (plant === 'irrigazione') {
      updated.otherPlantsPresence.irrigazione = otherState;
      applyFactorState(['FR.IR']);
    } else if (plant === 'fontane') {
      updated.otherPlantsPresence.fontane = otherState;
      applyFactorState(['FR.FO']);
    }
  }

  return updated;
}

export function validateSurveyState(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): DiagnosticIssue[] {
  const t = sanitizeAlertThresholds(thresholds);
  const issues: DiagnosticIssue[] = [];

  // 1. Ogni riga FR (Sezione 5) ha una risposta selezionata (SI, NO o N.A.)?
  for (const plant of VRACU_SCHEMA.section5) {
    const isTorriAbsent =
      plant.id === 'FR_TC' &&
      (data.coolingTowers.presente === 'NO' || data.coolingTowers.presente === 'NA');
    const isAerauliciAbsent =
      plant.id === 'FR_IA' &&
      (data.aeraulic.presente === 'NO' || data.aeraulic.presente === 'NA');

    for (const factor of plant.factors) {
      const isRoAbsent =
        factor.code === 'FR.RO' &&
        (data.otherPlantsPresence.riuniti === 'assente' || data.otherPlantsPresence.riuniti === 'na');
      const isPiAbsent =
        factor.code === 'FR.PI' &&
        (data.otherPlantsPresence.piscine === 'assente' || data.otherPlantsPresence.piscine === 'na');
      const isViAbsent =
        factor.code === 'FR.VI' &&
        (data.otherPlantsPresence.vasche === 'assente' || data.otherPlantsPresence.vasche === 'na');
      const isIrAbsent =
        factor.code === 'FR.IR' &&
        (data.otherPlantsPresence.irrigazione === 'assente' || data.otherPlantsPresence.irrigazione === 'na');
      const isFoAbsent =
        factor.code === 'FR.FO' &&
        (data.otherPlantsPresence.fontane === 'assente' || data.otherPlantsPresence.fontane === 'na');
      const isItemAbsent =
        isTorriAbsent || isAerauliciAbsent || isRoAbsent || isPiAbsent || isViAbsent || isIrAbsent || isFoAbsent;

      const state = data.frAnswers[factor.code];
      const ans = state?.risposta;
      if (isUnverifiedState(ans) && !isItemAbsent) {
        issues.push({
          severity: 'ERROR',
          section: 'Sezione 5',
          sectionId: 'sec-5',
          targetId: `fr-${factor.code}`,
          code: factor.code,
          message: `${factor.code}: Voce ancora in stato "Non verificato". Accertare e selezionare Sì, No oppure N.A.`,
          hint: factor.label
        });
      }
    }
  }

  // 2. Ogni «NO» e ogni «N.A.» in Sezione 5 ha una nota compilata?
  for (const plant of VRACU_SCHEMA.section5) {
    const isTorriAbsent =
      plant.id === 'FR_TC' &&
      (data.coolingTowers.presente === 'NO' || data.coolingTowers.presente === 'NA');
    const isAerauliciAbsent =
      plant.id === 'FR_IA' &&
      (data.aeraulic.presente === 'NO' || data.aeraulic.presente === 'NA');

    for (const factor of plant.factors) {
      const isRoAbsent =
        factor.code === 'FR.RO' &&
        (data.otherPlantsPresence.riuniti === 'assente' || data.otherPlantsPresence.riuniti === 'na');
      const isPiAbsent =
        factor.code === 'FR.PI' &&
        (data.otherPlantsPresence.piscine === 'assente' || data.otherPlantsPresence.piscine === 'na');
      const isViAbsent =
        factor.code === 'FR.VI' &&
        (data.otherPlantsPresence.vasche === 'assente' || data.otherPlantsPresence.vasche === 'na');
      const isIrAbsent =
        factor.code === 'FR.IR' &&
        (data.otherPlantsPresence.irrigazione === 'assente' || data.otherPlantsPresence.irrigazione === 'na');
      const isFoAbsent =
        factor.code === 'FR.FO' &&
        (data.otherPlantsPresence.fontane === 'assente' || data.otherPlantsPresence.fontane === 'na');
      const isItemAbsent =
        isTorriAbsent || isAerauliciAbsent || isRoAbsent || isPiAbsent || isViAbsent || isIrAbsent || isFoAbsent;

      const state = data.frAnswers[factor.code];
      // Armonizzazione N.A. cumulativa: se l'intero impianto è escluso come "Non Presente" / "N.A.", non richiedere nota analitica duplicata
      if (isItemAbsent && state?.risposta === 'NA') {
        continue;
      }

      if (state && (state.risposta === 'NO' || state.risposta === 'NA')) {
        if (!state.note || state.note.trim() === '') {
          issues.push({
            severity: 'ERROR',
            section: 'Sezione 5',
            sectionId: 'sec-5',
            targetId: `fr-${factor.code}`,
            code: factor.code,
            message: `${factor.code}: È obbligatorio motivare ogni «${state.risposta}» nella colonna Note / Rilievo.`,
            hint: 'Inserisci la motivazione tecnica o la condizione specifica di inapplicabilità.'
          });
        }
      }
    }
  }

  // 2b. Verifica motivazione per ogni voce di Sez. 1, 2, 3 o Presenza Impianti impostata a N.A.
  const naFieldChecks: { key: string; value: unknown; section: string; sectionId: string; label: string }[] = [
    { key: 'fotoEseguita', value: data.general.fotoEseguita, section: 'Sezione 1', sectionId: 'sec-1', label: 'Documentazione fotografica' },
    { key: 'repartiCriticiPartoAcqua', value: data.structure.repartiCriticiPartoAcqua, section: 'Sezione 2', sectionId: 'sec-2', label: 'Reparti critici / parto in acqua' },
    { key: 'localiSanitariInImmobile', value: data.structure.localiSanitariInImmobile, section: 'Sezione 2', sectionId: 'sec-2', label: 'Locali sanitari in immobile' },
    { key: 'valutazioneEffettuata', value: data.structure.valutazioneEffettuata, section: 'Sezione 2', sectionId: 'sec-2', label: 'Valutazione rischio già effettuata' },
    { key: 'pianoGestione', value: data.structure.pianoGestione, section: 'Sezione 2', sectionId: 'sec-2', label: 'Piano di gestione implementato' },
    { key: 'campionamentiEffettuati', value: data.structure.campionamentiEffettuati, section: 'Sezione 2', sectionId: 'sec-2', label: 'Campionamenti già effettuati' },
    { key: 'registroIgiene', value: data.structure.registroIgiene, section: 'Sezione 2', sectionId: 'sec-2', label: 'Registro d\'igiene' },
    { key: 'localiPrioritari', value: data.structure.localiPrioritari, section: 'Sezione 2', sectionId: 'sec-2', label: 'Locali prioritari' },
    { key: 'utenzaFragile', value: data.structure.utenzaFragile, section: 'Sezione 2', sectionId: 'sec-2', label: 'Utenza fragile' },
    { key: 'sistemaDisinfezione', value: data.structure.sistemaDisinfezione, section: 'Sezione 2', sectionId: 'sec-2', label: 'Sistema di disinfezione' },
    { key: 'conformitaDm174', value: data.structure.remfa?.conformitaDm174, section: 'Sezione 2', sectionId: 'sec-2', label: 'Conformità ReMaF D.M. 174/2004' },
    { key: 'archiviazione5Anni', value: data.structure.remfa?.archiviazione5Anni, section: 'Sezione 2', sectionId: 'sec-2', label: 'Archiviazione 5 anni ReMaF' },
    { key: 'cw_piombo', value: data.coldWater.presenzaTubazioniPiombo, section: 'Sezione 3', sectionId: 'sec-3', label: 'Tubazioni piombo AFS' },
    { key: 'cw_serbatoiRaccolta', value: data.coldWater.serbatoiRaccolta, section: 'Sezione 3', sectionId: 'sec-3', label: 'Serbatoi di raccolta AFS' },
    { key: 'cw_modifiche12Mesi', value: data.coldWater.modifiche12Mesi, section: 'Sezione 3', sectionId: 'sec-3', label: 'Modifiche AFS ultimi 12 mesi' },
    { key: 'hw_piombo', value: data.hotWater.presenzaTubazioniPiombo, section: 'Sezione 3', sectionId: 'sec-3', label: 'Tubazioni piombo ACS' },
    { key: 'hw_bollitoriAccumuloPresenti', value: data.hotWater.bollitoriAccumuloPresenti, section: 'Sezione 3', sectionId: 'sec-3', label: 'Bollitori / accumuli ACS' },
    { key: 'hw_reteRicircoloPresente', value: data.hotWater.reteRicircoloPresente, section: 'Sezione 3', sectionId: 'sec-3', label: 'Rete ricircolo ACS' },
    { key: 'hw_modifiche12Mesi', value: data.hotWater.modifiche12Mesi, section: 'Sezione 3', sectionId: 'sec-3', label: 'Modifiche ACS ultimi 12 mesi' },
    { key: 'ct_presente', value: data.coolingTowers.presente, section: 'Sezione 3', sectionId: 'sec-3', label: 'Torri evaporative' },
    { key: 'uta_presente', value: data.aeraulic.presente, section: 'Sezione 3', sectionId: 'sec-3', label: 'Impianti aeraulici (UTA)' }
  ];

  for (const chk of naFieldChecks) {
    if (chk.value === 'NA') {
      const motivo = data.naMotivi?.[chk.key]?.trim();
      if (!motivo) {
        issues.push({
          severity: 'WARNING',
          section: chk.section,
          sectionId: chk.sectionId,
          code: 'N.A.',
          message: `${chk.label}: Impostato su "N.A." senza motivazione. Specificare il motivo dell'inapplicabilità.`,
          hint: 'Ogni voce N.A. deve riportare una motivazione sintetica verificabile in relazione.'
        });
      }
    }
  }

  for (const item of VRACU_SCHEMA.section7) {
    const st = data.sez7Answers[item.cod];
    if (st?.risposta === 'NA' && (!st.rilievoStatoDiFatto || !st.rilievoStatoDiFatto.trim())) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 7',
        sectionId: 'sec-7',
        targetId: `sez7-${item.cod}`,
        code: item.cod,
        message: `${item.cod}: Voce ispettiva impostata su "N.A." senza motivazione in "Rilievo / Stato di fatto".`,
        hint: 'Indica la ragione per cui la verifica non è applicabile.'
      });
    }
  }

  // Verifica nomina Gestore della Distribuzione Idrica Interna (GIDI - D.Lgs. 18/2023 e D.Lgs. 102/2025)
  if (!data.general.gidi?.denominazioneReferente || data.general.gidi.denominazioneReferente.trim() === '') {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 1',
      sectionId: 'sec-1',
      targetId: 'sec-1-gidi',
      code: 'GIDI',
      message: 'Gestore della Distribuzione Idrica Interna (GIDI) non indicato. Il D.Lgs. 18/2023 e il D.Lgs. 102/2025 impongono l\'identificazione formale del soggetto responsabile.',
      hint: 'Compila il nominativo e i dati di recapito del GIDI designato per la struttura.'
    });
  }

  // 3. Esiste un fattore FR a «NO» senza il relativo "Stato di fatto" compilato nel componente corrispondente in Sezione 9?
  for (const comp of VRACU_SCHEMA.section9) {
    const compState = data.sez9Components[comp.id];
    const hasUnaddressedNo = comp.frCodes.some((frCode) => data.frAnswers[frCode]?.risposta === 'NO');

    if (hasUnaddressedNo) {
      if (!compState?.statoDiFatto || compState.statoDiFatto.trim().length < 5) {
        issues.push({
          severity: 'ERROR',
          section: 'Sezione 9',
          sectionId: 'sec-9',
          targetId: `sez9-${comp.id}`,
          code: comp.id,
          message: `Incongruenza di vigilanza: il componente "${comp.title}" ha fattori di rischio a «NO» (${comp.frCodes.join(', ')}) ma il relativo campo "Stato di fatto" in Sezione 9 è vuoto o incompleto.`,
          hint: 'Descrivi dettagliatamente lo stato di fatto del componente per colmare la distanza dallo stato corretto.'
        });
      }
    }
  }

  // 4. Esiste una voce in Sezione 7 con metodo «Misura» barrata senza il corrispondente valore numerico inserito in Sezione 8?
  // Check A8: Portata (richiede misura in 8.2)
  if (data.sez7Answers['A8']?.risposta === 'SI' || data.sez7Answers['A8']?.risposta === 'NO') {
    const hasPortata = data.portataRows.some(
      (r) => (r.portataSingola && r.portataSingola.trim() !== '') || (r.portataContemporanea && r.portataContemporanea.trim() !== '')
    );
    if (!hasPortata) {
      issues.push({
        severity: 'ERROR',
        section: 'Sezione 7 / 8',
        sectionId: 'sec-8',
        targetId: 'sec-8-portata',
        code: 'A8',
        message: 'A8 (Portata ai terminali): metodo Misura selezionato, ma la tabella 8.2 (Portata ai terminali) non contiene alcun valore numerico.',
        hint: 'Inserisci almeno un rilievo di portata in litri/minuto nella Sezione 8.2.'
      });
    }
  }

  // Check B5/B6/B8: Temperature (richiedono misure in 8.1 o 8.6 o 8.7)
  const b568Active = ['B5', 'B6', 'B8'].some(
    (code) => data.sez7Answers[code]?.risposta === 'SI' || data.sez7Answers[code]?.risposta === 'NO'
  );
  if (b568Active) {
    const hasTemp = data.temperatureRows.some(
      (r) => (r.tempAcs && r.tempAcs.trim() !== '') || (r.tempAfs && r.tempAfs.trim() !== '')
    );
    if (!hasTemp) {
      issues.push({
        severity: 'ERROR',
        section: 'Sezione 7 / 8',
        sectionId: 'sec-8',
        targetId: 'sec-8-temperature',
        code: 'B5-B6-B8',
        message: 'Temperature ACS (B5, B6 o B8 barrati con metodo Misura): la tabella 8.1 non riporta alcuna temperatura misurata.',
        hint: 'Compila le temperature in Sezione 8.1 (almeno accumulo, erogatori e colonne di ricircolo).'
      });
    }
  }

  // Check C6 (Durezza valle addolcitore): richiede valore in 8.3 o 8.7
  if (data.sez7Answers['C6']?.risposta === 'SI' || data.sez7Answers['C6']?.risposta === 'NO') {
    const durezza83 = data.filtriRows.some((r) => r.durezzaValle && r.durezzaValle.trim() !== '');
    const durezza87 = !data.altreMisureNonPresente && data.altreMisureRows.find((r) => r.grandezza.includes('Durezza a valle'))?.valoreRilevato;
    if (!durezza83 && (!durezza87 || durezza87.trim() === '')) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 7 / 8',
        sectionId: 'sec-8',
        targetId: 'sec-8-filtri',
        code: 'C6',
        message: 'C6 (Durezza residua addolcitore): metodo Misura selezionato, ma nessun valore in °f riportato in tab. 8.3' + (data.altreMisureNonPresente ? ' (Sez. 8.7 indicata come non presente).' : ' o 8.7.'),
        hint: 'Annota il valore di durezza residua a valle dell\'addolcitore.'
      });
    }
  }

  // Check C9 (Disinfettante residuo): richiede valore in 8.4 o 8.7
  if (data.sez7Answers['C9']?.risposta === 'SI' || data.sez7Answers['C9']?.risposta === 'NO') {
    const residuo84 = data.disinfettanteRows.some((r) => r.disinfettanteResiduo && r.disinfettanteResiduo.trim() !== '');
    const residuo87 = !data.altreMisureNonPresente && data.altreMisureRows.find((r) => r.grandezza.includes('Residuo di disinfettante'))?.valoreRilevato;
    if (!residuo84 && (!residuo87 || residuo87.trim() === '')) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 7 / 8',
        sectionId: 'sec-8',
        targetId: 'sec-8-disinfettante',
        code: 'C9',
        message: 'C9 (Disinfettante residuo ai distali): metodo Misura selezionato, ma nessun valore in mg/L inserito in 8.4' + (data.altreMisureNonPresente ? ' (Sez. 8.7 indicata come non presente).' : ' o 8.7.'),
        hint: 'Misura e registra il disinfettante residuo.'
      });
    }
  }

  // 5. Le temperature in Sezione 8.1 riportano il tempo di scorrimento e i punti di prelievo in Sezione 8.8 sono identificati in modo univoco?
  const rowsWithTempWithoutFlowTime = data.temperatureRows.filter(
    (r) => (r.tempAcs || r.tempAfs) && (!r.tempoScorrimento || r.tempoScorrimento.trim() === '')
  );
  if (rowsWithTempWithoutFlowTime.length > 0) {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 8.1',
      sectionId: 'sec-8',
      targetId: 'sec-8-temperature',
      code: '8.1-scorrimento',
      message: `${rowsWithTempWithoutFlowTime.length} riga/he di temperature in 8.1 non riportano il tempo di scorrimento a regime.`,
      hint: 'Il tempo di scorrimento (es. "30s", "1 min") è fondamentale per attestare la misura a regime.'
    });
  }

  // Unique IDs for 8.8
  const samplePoints = data.legionellaRows.map((r) => r.puntoPrelievo.trim()).filter((p) => p !== '');
  const duplicates = samplePoints.filter((item, index) => samplePoints.indexOf(item) !== index);
  if (duplicates.length > 0) {
    issues.push({
      severity: 'ERROR',
      section: 'Sezione 8.8',
      sectionId: 'sec-8',
      targetId: 'sec-8-legionella',
      code: '8.8-univoco',
      message: `Punti di prelievo Legionella duplicati o non univoci: ${duplicates.join(', ')}.`,
      hint: 'Identificare ogni punto in modo univoco (es. Edificio A - Piano 1 - Bagno 102 - Rubinetto lavabo).'
    });
  }

  // Check accessibility dependencies
  const accIssues = checkAccessibilityDependencyWarnings(data.sez7Answers);
  issues.push(...accIssues);

  // 6. Check custom alert threshold exceedances for Section 8.1, 8.6 and 8.8
  for (const row of data.temperatureRows || []) {
    const puntoLabel = (row.puntoControllo || '').trim() || 'Punto senza nome';
    const valAcs = parseFloat((row.tempAcs || '').replace(',', '.'));
    if (!Number.isNaN(valAcs) && valAcs < t.acsErogazioneMinC) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 8.1',
        sectionId: 'sec-8',
        targetId: 'sec-8-temperature',
        code: 'SOGLIA-ACS',
        message: `Allerta temperatura ACS in 8.1 (${puntoLabel}): rilevati ${row.tempAcs} °C sotto la soglia impostata (${t.acsErogazioneMinC} °C).`,
        hint: 'Verificare bilanciamento ricircolo o soglie personalizzate nelle Impostazioni.'
      });
    }
    const valAfs = parseFloat((row.tempAfs || '').replace(',', '.'));
    if (!Number.isNaN(valAfs) && valAfs > t.afsMaxC) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 8.1',
        sectionId: 'sec-8',
        targetId: 'sec-8-temperature',
        code: 'SOGLIA-AFS',
        message: `Allerta temperatura AFS in 8.1 (${puntoLabel}): rilevati ${row.tempAfs} °C oltre la soglia massima (${t.afsMaxC} °C).`,
        hint: 'Verificare coibentazione o interferenze termiche lungo la rete fredda.'
      });
    }
  }

  if (!data.ricircoloNonPresente) {
    for (const row of data.ricircoloRows || []) {
      const colLabel = (row.colonnaMontante || '').trim() || 'Colonna ricircolo';
      const valRit = parseFloat((row.tempRitorno || '').replace(',', '.'));
      if (!Number.isNaN(valRit) && valRit < t.acsRicircoloMinC) {
        issues.push({
          severity: 'WARNING',
          section: 'Sezione 8.6',
          sectionId: 'sec-8',
          targetId: 'sec-8-ricircolo',
          code: 'SOGLIA-RICIRCOLO',
          message: `Allerta ritorno ricircolo in 8.6 (${colLabel}): ${row.tempRitorno} °C inferiore alla soglia (${t.acsRicircoloMinC} °C).`,
          hint: 'Ritarare valvola di bilanciamento o verificare pompa di ricircolo.'
        });
      }
    }
  }

  const defaultOrdLegLimit = formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);
  for (const row of data.legionellaRows || []) {
    if (!row.puntoPrelievo?.trim() && !row.valoreRilevato?.trim()) continue;
    const lim = row.limiteRiferimento || defaultOrdLegLimit;
    const esito = evaluateSampleConformity(row.valoreRilevato || '', lim, false, t) || row.esitoConformita;
    if (esito === 'superamento') {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 8.8',
        sectionId: 'sec-8',
        targetId: 'sec-8-legionella',
        code: 'SOGLIA-LEGIONELLA',
        message: `Superamento soglia Legionella in 8.8 (${row.puntoPrelievo || 'Punto prelievo'}): ${row.valoreRilevato || 'positivo'} rispetto al limite ${lim}.`,
        hint: 'Attivare misure correttive e bonifica secondo Tabella di riferimento.'
      });
    }
  }

  // 7. Coerenza e verifica Check-list TMV e Miscelatori (Sez. 8-ter vs Sez. 7 B10)
  const tmvAudit = data.tmvAudit;
  if (tmvAudit) {
    if (tmvAudit.presente === 'NA' && !tmvAudit.naMotivo?.trim() && !data.naMotivi?.['tmv_presente']?.trim()) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 8-ter (TMV)',
        sectionId: 'sec-tmv',
        targetId: 'sec-tmv',
        code: 'TMV-NA',
        message: 'Check-list TMV e miscelatori impostata su "N.A." senza motivazione di inapplicabilità.',
        hint: 'Specificare la motivazione tecnica dell\'esclusione delle valvole termostatiche.'
      });
    }

    if (tmvAudit.presente === 'SI') {
      const tmvEvalDiag = evaluateTmvMaintenance(data, t);
      for (const item of VRACU_SCHEMA.tmvChecklist) {
        const st = tmvAudit.checklist?.[item.id];
        if (st?.risposta === 'NO' && (!st.note || !st.note.trim())) {
          issues.push({
            severity: 'WARNING',
            section: 'Sezione 8-ter (TMV)',
            sectionId: 'sec-tmv',
            targetId: `tmv-item-${item.id}`,
            code: item.code,
            message: `${item.code} (${item.title}): non conformità segnalata senza descrizione della criticità nelle note.`,
            hint: 'Annotare l\'ubicazione o l\'anomalia rilevata sul miscelatore/TMV per documentare la matrice di rischio.'
          });
        }
      }

      const b10Ans = data.sez7Answers?.['B10']?.risposta;
      if (b10Ans === 'SI' && (tmvEvalDiag.noCount > 0 || tmvEvalDiag.criticalDevices > 0)) {
        issues.push({
          severity: 'WARNING',
          section: 'Sezione 7 / 8-ter (TMV)',
          sectionId: 'sec-tmv',
          targetId: 'sec-tmv',
          code: 'B10-TMV',
          message: `Discordanza B10 vs Check-list TMV: in Sez. 7 la voce B10 (miscelatori termostatici) risulta "Sì", ma in Sez. 8-ter emergono ${tmvEvalDiag.noCount} non conformità checklist e ${tmvEvalDiag.criticalDevices} dispositivi critici.`,
          hint: 'Allineare la risposta B10 in Sez. 7 a "No" oppure risolvere le non conformità TMV registrate.'
        });
      }
    }
  }

  return issues;
}

export function createInitialChecklistData(): VracuChecklistData {
  const frAnswers: Record<string, FrItemState> = {};
  for (const plant of VRACU_SCHEMA.section5) {
    for (const factor of plant.factors) {
      frAnswers[factor.code] = {
        risposta: 'NON_VERIFICATO',
        note: '',
        subValue: ''
      };
    }
  }

  const sez7Answers: Record<string, { risposta: 'SI' | 'NO' | 'NA' | 'NON_VERIFICATO' | ''; rilievoStatoDiFatto: string }> = {};
  for (const item of VRACU_SCHEMA.section7) {
    sez7Answers[item.cod] = {
      risposta: 'NON_VERIFICATO',
      rilievoStatoDiFatto: ''
    };
  }

  const sez9Components: Record<string, { esito: '' | 'rilevato' | 'rilevato_parte' | 'non_rilevabile' | 'non_presente' | 'non_verificato'; statoDiFatto: string }> = {};
  for (const comp of VRACU_SCHEMA.section9) {
    sez9Components[comp.id] = {
      esito: 'non_verificato',
      statoDiFatto: ''
    };
  }

  const data: VracuChecklistData = {
    general: {
      denominazione: '',
      indirizzoCompleto: '',
      committente: '',
      referente: '',
      tecnico: '',
      dataSopralluogo: new Date().toISOString().split('T')[0],
      oraInizio: '',
      oraFine: '',
      condizioni: {
        impiantoEsercizio: false,
        impiantoFermo: false,
        strutturaOccupata: false,
        strutturaChiusa: false,
        temperaturaEsterna: ''
      },
      fotoEseguita: 'NON_VERIFICATO',
      fotoScatti: '',
      circuitoValutazione: '',
      circuitoSpecificare: '',
      altriCircuiti: '',
      documentazioneConsegnata: {
        schemiIdraulici: false,
        registriManutenzione: false,
        rapportiProvaPrecedenti: false,
        precedenteDVR: false,
        manualiUsoManutenzione: false,
        planimetrie: false
      },
      gidi: {
        denominazioneReferente: '',
        recapito: '',
        emailPec: '',
        cfPiva: '',
        ruoloNomina: '',
        attoNomina: ''
      }
    },
    structure: {
      tipologia: '',
      tipologiaAltro: '',
      classePriorita: '',
      tabellaRiferimento: 'TABELLA_6',
      repartiCriticiPartoAcqua: 'NON_VERIFICATO',
      remfa: {
        conformitaDm174: 'NON_VERIFICATO',
        tipoBiocida: '',
        archiviazione5Anni: 'NON_VERIFICATO',
        noteReMaF: ''
      },
      localiSanitariInImmobile: 'NON_VERIFICATO',
      localiSanitariQuali: '',
      confineFisicoRete: '',
      periodoEsercizio: 'NON_VERIFICATO',
      stagionaleDa: '',
      stagionaleA: '',
      valutazioneEffettuata: 'NON_VERIFICATO',
      dataUltimoDVRL: '',
      pianoGestione: 'NON_VERIFICATO',
      campionamentiEffettuati: 'NON_VERIFICATO',
      registroIgiene: 'NON_VERIFICATO',
      localiPrioritari: 'NON_VERIFICATO',
      localiPrioritariQuali: '',
      utenzaFragile: 'NON_VERIFICATO',
      utenzaFragileQuale: '',
      sistemaDisinfezione: 'NON_VERIFICATO',
      schedaSicurezzaDisponibile: 'NON_VERIFICATO',
      dosaggioDisinfezione: 'NON_VERIFICATO',
      controlloAutomaticoDisinfezione: 'NON_VERIFICATO'
    },
    coldWater: {
      fonte: '',
      epocaCostruzioneEdificio: 'NON_VERIFICATO',
      presenzaTubazioniPiombo: 'NON_VERIFICATO',
      descrizionePiombo: '',
      materialeCondutture: {
        acciaioZincato: false,
        rame: false,
        multistrato: false,
        pePpr: false,
        altro: false,
        altroSpecificare: ''
      },
      serbatoiRaccolta: 'NON_VERIFICATO',
      serbatoiRaccoltaAltroSpecificare: '',
      prefabbricatiIsolati: 'NON_VERIFICATO',
      collegamentoIdraulico: 'NON_VERIFICATO',
      numeroSerbatoi: '',
      capacitaTotale: '',
      capacitaParziali: '',
      puliziaAnnuale: 'NON_VERIFICATO',
      modifiche12Mesi: 'NON_VERIFICATO',
      modificheDescrizione: ''
    },
    hotWater: {
      fonte: '',
      epocaCostruzioneEdificio: 'NON_VERIFICATO',
      presenzaTubazioniPiombo: 'NON_VERIFICATO',
      descrizionePiombo: '',
      materialeCondutture: {
        acciaioZincato: false,
        rame: false,
        multistrato: false,
        pePpr: false,
        altro: false,
        altroSpecificare: ''
      },
      modalitaProduzione: 'NON_VERIFICATO',
      compartiGeneratori: [
        { id: 'gen-1', compartoEdificio: '', generatore: '', utenzeServite: '' }
      ],
      terminaliPriviACS: 'NON_VERIFICATO',
      terminaliPriviQualiQuanti: '',
      bollitoriAccumuloPresenti: 'NON_VERIFICATO',
      bollitoriIsolati: 'NON_VERIFICATO',
      collegamentoBollitori: 'NON_VERIFICATO',
      numeroBollitori: '',
      capacitaTotale: '',
      capacitaParziali: '',
      portataBollitori: '',
      reteRicircoloPresente: 'NON_VERIFICATO',
      ricircoloInFunzione: 'NON_VERIFICATO',
      disinfezioneSemestraleBollitori: 'NON_VERIFICATO',
      modifiche12Mesi: 'NON_VERIFICATO',
      modificheDescrizione: ''
    },
    coolingTowers: {
      presente: 'NON_VERIFICATO',
      numeroTorri: '',
      esercizio: 'NON_VERIFICATO',
      stagionaleDa: '',
      stagionaleA: '',
      catastoRegionale: 'NON_VERIFICATO'
    },
    aeraulic: {
      presente: 'NON_VERIFICATO',
      numeroUta: '',
      umidificazioneAcquaLiquida: 'NON_VERIFICATO',
      statoUmidificazione: 'NON_VERIFICATO'
    },
    descrizioneLiberaImpianto: '',
    frAnswers,
    otherPlantsPresence: {
      riuniti: 'non_verificato',
      piscine: 'non_verificato',
      vasche: 'non_verificato',
      irrigazione: 'non_verificato',
      fontane: 'non_verificato'
    },
    naMotivi: {},
    sez7Answers,
    temperatureRows: Array.from({ length: 14 }, (_, i) => ({
      id: `temp-${i + 1}`,
      puntoControllo: '',
      tempAcs: '',
      tempAfs: '',
      tempoScorrimento: '',
      oraRilievo: '',
      acsConforme: false,
      afsConforme: false
    })),
    portataRows: Array.from({ length: 8 }, (_, i) => ({
      id: `flow-${i + 1}`,
      terminale: '',
      linea: '',
      portataSingola: '',
      portataContemporanea: '',
      esito: ''
    })),
    filtriRows: Array.from({ length: 8 }, (_, i) => ({
      id: `filt-${i + 1}`,
      componenteUbicazione: '',
      tipo: '',
      statoElemento: '',
      deltaP: '',
      durezzaValle: '',
      manutenzioneDocumentata: 'NON_VERIFICATO',
      noteAddolcitore: ''
    })),
    disinfettanteRows: Array.from({ length: 6 }, (_, i) => ({
      id: `dis-${i + 1}`,
      puntoMisura: '',
      disinfettanteResiduo: '',
      ph: '',
      conducibilita: '',
      torbiditaAspetto: ''
    })),
    ramiMortiRows: Array.from({ length: 8 }, (_, i) => ({
      id: `dead-${i + 1}`,
      ubicazione: '',
      linea: '',
      condizione: '',
      intercettabileMonte: 'NON_VERIFICATO'
    })),
    ricircoloNonPresente: false,
    ricircoloRows: Array.from({ length: 8 }, (_, i) => ({
      id: `rec-${i + 1}`,
      colonnaMontante: '',
      tempMandata: '',
      tempRitorno: '',
      deltaMandataRitorno: '',
      esito: ''
    })),
    ricircoloFooter: {
      portataComplessiva: '',
      pompaRicircolo: '',
      orariTemporizzazione: '',
      valvoleBilanciamento: ''
    },
    altreMisureNonPresente: false,
    altreMisureRows: VRACU_SCHEMA.defaultAltreMisure.map((m) => ({ ...m })),
    legionellaHeader: {
      laboratorio: '',
      dataConsegna: '',
      rapportiAttesiEntro: ''
    },
    legionellaRows: Array.from({ length: 6 }, (_, i) => ({
      id: `leg-${i + 1}`,
      puntoPrelievo: '',
      circuito: '',
      tipologiaPrelievo: '',
      tempPrelievo: '',
      configurazione: '',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '',
      limiteRiferimento: '< 1000 UFC/L',
      esitoConformita: ''
    })),
    leadRows: Array.from({ length: 4 }, (_, i) => ({
      id: `lead-${i + 1}`,
      puntoPrelievo: '',
      circuito: 'AFS',
      tempoRistagnoOre: 'notturno (> 8h)',
      valoreRilevatoUgL: '',
      limiteUgL: '10 µg/L',
      esitoConformita: '',
      noteAzioni: ''
    })),
    sez9Components,
    annotazioniLibere: '',
    naCommitments: Array.from({ length: 5 }, (_, i) => ({
      id: `na-${i + 1}`,
      voceFr: '',
      condizioneRientro: ''
    })),
    firme: {
      tecnicoNome: '',
      tecnicoData: '',
      tecnicoFirmaDataUrl: '',
      referenteNome: '',
      referenteData: '',
      referenteFirmaDataUrl: ''
    },
    istisanOverride: {
      attivaOverride: false,
      probabilita: undefined,
      gravita: undefined,
      motivo: ''
    },
    disinfectionKinetics: calculateDisinfectionKinetics({
      agenteDisinfettante: 'ipoclorito_sodio',
      concentrazioneResiduo: 0.2,
      tempoContattoMinuti: 30,
      phRilevato: 7.4,
      temperaturaAcqua: 20,
      includiNelReport: true
    }),
    threeStageRiskNodes: createDefaultThreeStageNodes(),
    selectedCorrectiveActions: [],
    samplingCalculator: createDefaultSamplingCalculatorConfig(),
    tmvAudit: createDefaultTmvAuditData(),
    surveyId: `survey-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    photos: []
  };

  data.istisanAssessment = calculateIstisanRisk(data);
  return data;
}

export function applyStructuralTemplate(
  baseData: VracuChecklistData,
  templateType: VracuTemplateType
): VracuChecklistData {
  const updated: VracuChecklistData = JSON.parse(JSON.stringify(baseData));

  if (templateType === 'sanitaria_rsa') {
    updated.structure.tipologia = 'nosocomiale';
    updated.structure.classePriorita = 'CLASSE_A';
    updated.structure.tabellaRiferimento = 'TABELLA_11';
    updated.structure.repartiCriticiPartoAcqua = 'SI';
    updated.structure.remfa = {
      conformitaDm174: 'SI',
      tipoBiocida: 'PT5',
      archiviazione5Anni: 'SI',
      noteReMaF: 'Materiali certificati DM 174/2004 e documentazione conservata digitalmente'
    };
    updated.structure.periodoEsercizio = 'annuale';
    updated.structure.localiPrioritari = 'SI';
    updated.structure.localiPrioritariQuali = 'Reparti degenza, RSA, fisioterapia, ambulatori medici';
    updated.structure.utenzaFragile = 'SI';
    updated.structure.utenzaFragileQuale = 'Ospiti anziani, pazienti immunocompromessi e lungodegenti';
    updated.structure.sistemaDisinfezione = 'SI';
    updated.structure.dosaggioDisinfezione = 'automatico';
    updated.structure.schedaSicurezzaDisponibile = 'SI';
    updated.structure.controlloAutomaticoDisinfezione = 'SI';
    updated.structure.pianoGestione = 'SI';
    updated.structure.campionamentiEffettuati = 'SI';
    updated.structure.registroIgiene = 'SI';
    updated.coldWater.epocaCostruzioneEdificio = '1970_1999';
    updated.coldWater.presenzaTubazioniPiombo = 'esclusa';
    updated.hotWater.epocaCostruzioneEdificio = '1970_1999';
    updated.hotWater.presenzaTubazioniPiombo = 'esclusa';
    updated.hotWater.bollitoriAccumuloPresenti = 'SI';
    updated.hotWater.bollitoriIsolati = 'SI';
    updated.hotWater.reteRicircoloPresente = 'SI';
    updated.hotWater.ricircoloInFunzione = 'SI';
    updated.hotWater.disinfezioneSemestraleBollitori = 'SI';
    if (!updated.descrizioneLiberaImpianto) {
      updated.descrizioneLiberaImpianto = 'Struttura nosocomiale / RSA: allacciamento da rete idrica municipale. Centrale termica con bollitori ad accumulo coibentati, rete di ricircolo continuo con disinfezione chimica in linea. Locale prioritario Classe A soggetto a Tabella 11.';
    }
  } else if (templateType === 'recettivo_hotel') {
    updated.structure.tipologia = 'recettivo';
    updated.structure.classePriorita = 'CLASSE_B';
    updated.structure.tabellaRiferimento = 'TABELLA_6';
    updated.structure.repartiCriticiPartoAcqua = 'NO';
    updated.structure.remfa = {
      conformitaDm174: 'SI',
      tipoBiocida: 'PT5',
      archiviazione5Anni: 'SI',
      noteReMaF: 'Schede tecniche e dichiarazioni fornitore archiviate'
    };
    updated.structure.periodoEsercizio = 'stagionale';
    updated.structure.stagionaleDa = 'Aprile';
    updated.structure.stagionaleA = 'Ottobre';
    updated.structure.localiPrioritari = 'NO';
    updated.structure.utenzaFragile = 'NO';
    updated.structure.sistemaDisinfezione = 'SI';
    updated.structure.dosaggioDisinfezione = 'automatico';
    updated.coldWater.epocaCostruzioneEdificio = 'post_2000';
    updated.coldWater.presenzaTubazioniPiombo = 'esclusa';
    updated.hotWater.epocaCostruzioneEdificio = 'post_2000';
    updated.hotWater.presenzaTubazioniPiombo = 'esclusa';
    updated.hotWater.modalitaProduzione = 'bollitore_accumulo';
    updated.hotWater.bollitoriAccumuloPresenti = 'SI';
    updated.hotWater.bollitoriIsolati = 'SI';
    updated.hotWater.reteRicircoloPresente = 'SI';
    updated.hotWater.ricircoloInFunzione = 'SI';
    if (!updated.descrizioneLiberaImpianto) {
      updated.descrizioneLiberaImpianto = 'Struttura ricettiva alberghiera: rete ad anello con centrale termica a bollitori di accumulo ACS e anello di ricircolo continuo. Trattamento di addolcimento dell\'acqua sanitaria.';
    }
  } else if (templateType === 'terziario_uffici') {
    updated.structure.tipologia = 'collettivo';
    updated.structure.classePriorita = 'CLASSE_D';
    updated.structure.tabellaRiferimento = 'TABELLA_6';
    updated.structure.repartiCriticiPartoAcqua = 'NO';
    updated.structure.remfa = {
      conformitaDm174: 'SI',
      tipoBiocida: 'PT5',
      archiviazione5Anni: 'SI',
      noteReMaF: 'Registro conformità impianti disponibile'
    };
    updated.structure.periodoEsercizio = 'annuale';
    updated.structure.localiPrioritari = 'NO';
    updated.structure.utenzaFragile = 'NO';
    updated.coldWater.epocaCostruzioneEdificio = 'post_2000';
    updated.coldWater.presenzaTubazioniPiombo = 'esclusa';
    updated.hotWater.epocaCostruzioneEdificio = 'post_2000';
    updated.hotWater.presenzaTubazioniPiombo = 'esclusa';
    updated.aeraulic.presente = 'SI';
    updated.aeraulic.numeroUta = '2';
    updated.aeraulic.umidificazioneAcquaLiquida = 'NO';
    if (!updated.descrizioneLiberaImpianto) {
      updated.descrizioneLiberaImpianto = 'Edificio direzionale ad uso collettivo / uffici: rete idrica ad uso sanitario con blocchi bagni di piano; impianto aeraulico con unità trattamento aria (UTA) senza umidificazione ad acqua liquida.';
    }
  }

  // Recalculate ISTISAN assessment for the template
  updated.istisanAssessment = calculateIstisanRisk(updated);
  return updated;
}

export function createDemoChecklistData(): VracuChecklistData {
  const data = createInitialChecklistData();

  // General
  data.general = {
    denominazione: 'Residenza Sanitaria Assistenziale Santa Chiara',
    indirizzoCompleto: 'Via Roma 45, 20121 Milano (MI)',
    committente: 'Servizi Sanitari Integrati S.r.l.',
    referente: 'Ing. Marco Rossi - Resp. Tecnico (Tel. 02 55301234)',
    tecnico: 'Dott. Alessandro Bianchi - Valutatore Esperto Acque',
    dataSopralluogo: '2026-10-27',
    oraInizio: '09:00',
    oraFine: '14:30',
    condizioni: {
      impiantoEsercizio: true,
      impiantoFermo: false,
      strutturaOccupata: true,
      strutturaChiusa: false,
      temperaturaEsterna: '18.5'
    },
    fotoEseguita: 'SI',
    fotoScatti: '38',
    circuitoValutazione: 'acquedotto',
    circuitoSpecificare: 'Rete Idrica Comunale',
    altriCircuiti: 'Circuito antincendio ad anello separato; pozzo di prima falda ad uso esclusivo irrigazione aree verdi esterne.',
    documentazioneConsegnata: {
      schemiIdraulici: true,
      registriManutenzione: true,
      rapportiProvaPrecedenti: true,
      precedenteDVR: true,
      manualiUsoManutenzione: false,
      planimetrie: true
    },
    gidi: {
      denominazioneReferente: 'Ing. Marco Rossi',
      recapito: 'Tel. 02 55301234 - Cell. 348 1234567',
      emailPec: 'gidi.santachiara@pec.it',
      cfPiva: 'RSSMRC70A01F205Z / P.IVA 01234567890',
      ruoloNomina: 'delegato',
      ruoloNominaAltro: 'Responsabile Tecnico e Gestore della Distribuzione Idrica Interna (GIDI)',
      attoNomina: 'Delibera CDA n. 14 del 12/01/2024'
    }
  };

  // Structure
  data.structure = {
    tipologia: 'nosocomiale',
    tipologiaAltro: '',
    classePriorita: 'CLASSE_A',
    tabellaRiferimento: 'TABELLA_11',
    repartiCriticiPartoAcqua: 'SI',
    remfa: {
      conformitaDm174: 'SI',
      tipoBiocida: 'PT5',
      archiviazione5Anni: 'SI',
      noteReMaF: 'Dichiarazioni di conformità materiali conformi a DM 174/2004 archiviate digitalmente per 5 anni.'
    },
    localiSanitariInImmobile: 'SI',
    localiSanitariQuali: 'Ambulatorio odontoiatrico e fisioterapia al piano terra',
    confineFisicoRete: 'Valvola di intercettazione e disconnettore idraulico all\'ingresso del corridoio sud Piano Terra',
    periodoEsercizio: 'annuale',
    stagionaleDa: '',
    stagionaleA: '',
    valutazioneEffettuata: 'SI',
    dataUltimoDVRL: '2024-05-15',
    pianoGestione: 'SI',
    campionamentiEffettuati: 'SI',
    registroIgiene: 'SI',
    localiPrioritari: 'SI',
    localiPrioritariQuali: 'Reparto Degenza Protetta Piano 1 e Piano 2 (pazienti non autosufficienti)',
    utenzaFragile: 'SI',
    utenzaFragileQuale: 'Ospiti anziani over 75 con patologie respiratorie croniche',
    sistemaDisinfezione: 'SI',
    schedaSicurezzaDisponibile: 'SI',
    dosaggioDisinfezione: 'automatico',
    controlloAutomaticoDisinfezione: 'SI'
  };

  // Cold Water
  data.coldWater = {
    fonte: 'rete_municipale',
    epocaCostruzioneEdificio: '1970_1999',
    presenzaTubazioniPiombo: 'esclusa',
    descrizionePiombo: 'Tubazioni originali in acciaio zincato e rame, assenza di giunzioni o montanti in piombo accertata da planimetria e ispezione.',
    materialeCondutture: {
      acciaioZincato: true,
      rame: true,
      multistrato: false,
      pePpr: false,
      altro: false,
      altroSpecificare: ''
    },
    serbatoiRaccolta: 'SI_PREFABBRICATI',
    serbatoiRaccoltaAltroSpecificare: '',
    prefabbricatiIsolati: 'SI',
    collegamentoIdraulico: 'PARALLELO',
    numeroSerbatoi: '2',
    capacitaTotale: '10000',
    capacitaParziali: '5000 l cad.',
    puliziaAnnuale: 'SI',
    modifiche12Mesi: 'NO',
    modificheDescrizione: ''
  };

  // Hot Water
  data.hotWater = {
    fonte: 'rete_municipale',
    epocaCostruzioneEdificio: '1970_1999',
    presenzaTubazioniPiombo: 'esclusa',
    descrizionePiombo: 'Distribuzione ACS in rame e multistrato coibentato; assenza di componenti in piombo.',
    materialeCondutture: {
      acciaioZincato: false,
      rame: true,
      multistrato: true,
      pePpr: false,
      altro: false,
      altroSpecificare: ''
    },
    modalitaProduzione: 'bollitore_accumulo',
    compartiGeneratori: [
      { id: 'gen-1', compartoEdificio: 'Edificio Principale', generatore: '2 Bollitori termici da 1500 l ciascuno con serpentina da centrale termica', utenzeServite: 'Piani 1-2 Degenza e Cucine' },
      { id: 'gen-2', compartoEdificio: 'Padiglione Est', generatore: '1 Boiler accumulo da 800 l', utenzeServite: 'Uffici amministrativi e spogliatoi' }
    ],
    terminaliPriviACS: 'nessuno',
    terminaliPriviQualiQuanti: '',
    bollitoriAccumuloPresenti: 'SI',
    bollitoriIsolati: 'SI',
    collegamentoBollitori: 'PARALLELO',
    numeroBollitori: '3',
    capacitaTotale: '3800',
    capacitaParziali: '1500 l + 1500 l + 800 l',
    portataBollitori: '45 l/min',
    reteRicircoloPresente: 'SI',
    ricircoloInFunzione: 'SI',
    disinfezioneSemestraleBollitori: 'SI',
    modifiche12Mesi: 'SI',
    modificheDescrizione: 'Sostituzione pompa di ricircolo montante ovest e installazione valvola di taratura dinamica a maggio 2026.'
  };

  // Cooling towers & aeraulic
  data.coolingTowers = {
    presente: 'NO',
    numeroTorri: '',
    esercizio: '',
    stagionaleDa: '',
    stagionaleA: '',
    catastoRegionale: 'NON_PREVISTO'
  };

  data.aeraulic = {
    presente: 'SI',
    numeroUta: '3',
    umidificazioneAcquaLiquida: 'NO',
    statoUmidificazione: 'non_in_funzione'
  };

  data.descrizioneLiberaImpianto = 'La rete idrica è alimentata dall\'acquedotto municipale con consegna in vano tecnico interrato. È presente una stazione di dosaggio proporzionale di biossido di cloro (0.20 mg/L) a monte della distribuzione. La rete ACS è dotata di ricircolo continuo con 4 montanti. Al secondo piano è stato riscontrato un ramo dismesso lungo circa 4 metri derivante da un vecchio locale tisaneria disattivato.';

  // Section 5 Answers
  // FR.AF
  data.frAnswers['FR.AF.1'] = { risposta: 'SI', note: 'Svuotamento e pulizia annuale regolarmente attestati con verbale del 12/03/2026.' };
  data.frAnswers['FR.AF.2'] = { risposta: 'SI', note: 'Non sono stati riscontrati rami morti sulla rete fredda principale.' };
  data.frAnswers['FR.AF.3'] = { risposta: 'SI', note: 'Flussaggi settimanali programmati e registrati su tutti i terminali poco usati.' };
  data.frAnswers['FR.AF.4'] = { risposta: 'SI', note: 'Tutte le tubazioni passano in cavedio isolato.' };
  data.frAnswers['FR.AF.5'] = { risposta: 'SI', note: 'Tutte le temperature AFS registrate ai terminali sono inferiori a 18.5 °C (limite <= 20 °C).' };
  data.frAnswers['FR.AF.6'] = { risposta: 'SI', note: 'Temperatura stoccaggio serbatoi AFS pari a 17.2 °C.' };

  // FR.AC
  data.frAnswers['FR.AC.1'] = { risposta: 'SI', note: 'Spurgo mensile registrato sul registro d\'igiene.' };
  data.frAnswers['FR.AC.2'] = { risposta: 'SI', note: 'Disinfezione semestrale accumuli eseguita con perossido e risciacquo.' };
  data.frAnswers['FR.AC.3'] = { risposta: 'NO', note: 'Presenza di un ramo morto di 4 metri al Piano 2 ex tisaneria, chiuso solo con tappo terminale.' };
  data.frAnswers['FR.AC.4'] = { risposta: 'SI', note: 'Rete provvista di flussaggio periodico quindicinale anche per le stanze degenza non occupate.' };
  data.frAnswers['FR.AC.5'] = { risposta: 'SI', note: 'Condutture coibentate con elastomero espanso a cellule chiuse.' };
  data.frAnswers['FR.AC.6'] = { risposta: 'SI', note: 'Temperature erogazione ACS verificate tra 50.8 °C e 54.2 °C su tutti i punti campionati a regime.' };
  data.frAnswers['FR.AC.7'] = { risposta: 'SI', note: 'Temperatura fondo accumulo rilevata a 61.4 °C con sonda al pozzetto inferiore.' };

  // FR.TC (Torri non presenti)
  data.frAnswers['FR.TC.1'] = { risposta: 'NA', note: 'Torri evaporative assenti nella struttura.' };
  data.frAnswers['FR.TC.2'] = { risposta: 'NA', note: 'Torri evaporative assenti.' };
  data.frAnswers['FR.TC.3'] = { risposta: 'NA', note: 'Torri evaporative assenti.' };

  // FR.IA
  data.frAnswers['FR.IA.1'] = { risposta: 'NA', note: 'Umidificazione UTA ad acqua liquida assente (umidificazione a vapore).' };
  data.frAnswers['FR.IA.2'] = { risposta: 'SI', note: 'Piano di manutenzione filtri UTA e sanificazione canali biennale documentato.' };

  // Altri impianti
  data.otherPlantsPresence.riuniti = 'presente';
  data.frAnswers['FR.RO'] = { risposta: 'SI', note: 'Riunito odontoiatrico dotato di dispositivo di disinfezione continua con perossido e flussaggio giornaliero.' };

  data.otherPlantsPresence.piscine = 'assente';
  data.frAnswers['FR.PI'] = { risposta: 'NA', note: 'Piscine assenti nella struttura.' };

  data.otherPlantsPresence.vasche = 'assente';
  data.frAnswers['FR.VI'] = { risposta: 'NA', note: 'Idromassaggio assente.' };

  data.otherPlantsPresence.irrigazione = 'presente';
  data.frAnswers['FR.IR'] = { risposta: 'SI', note: 'Irrigazione programmata alle ore 03:00 notte da pozzo dedicato.' };

  data.otherPlantsPresence.fontane = 'assente';
  data.frAnswers['FR.FO'] = { risposta: 'NA', note: 'Fontane decorative assenti.' };

  // Section 7 key answers
  data.sez7Answers['A1'] = { risposta: 'SI', rilievoStatoDiFatto: 'Contatore in pozzetto esterno carrabile, perfettamente accessibile e leggibile.' };
  data.sez7Answers['A2'] = { risposta: 'SI', rilievoStatoDiFatto: 'Planimetria idraulica e schema a blocchi disponibili.' };
  data.sez7Answers['A8'] = { risposta: 'SI', rilievoStatoDiFatto: 'Portate terminali misurate comprese fra 5.8 e 6.5 l/min.' };
  data.sez7Answers['A9'] = { risposta: 'SI', rilievoStatoDiFatto: 'Serbatoi sigillati, boccaporti ermetici e filtri sfiato integri.' };
  data.sez7Answers['A10'] = { risposta: 'SI', rilievoStatoDiFatto: 'Certificato pulizia serbatoi datato 12/03/2026 conservato in atti.' };
  data.sez7Answers['A11'] = { risposta: 'SI', rilievoStatoDiFatto: 'Disconnettore tipo BA presente a valle contatore.' };

  data.sez7Answers['B1'] = { risposta: 'SI', rilievoStatoDiFatto: 'Bollitori termici con serpentine da scambiatore termico.' };
  data.sez7Answers['B2'] = { risposta: 'SI', rilievoStatoDiFatto: 'Valvola di fondo a sfera DN40 con scarico convogliato.' };
  data.sez7Answers['B4'] = { risposta: 'SI', rilievoStatoDiFatto: 'Pozzetto termometrico presente alla flangia inferiore.' };
  data.sez7Answers['B5'] = { risposta: 'SI', rilievoStatoDiFatto: 'T fondo accumulo = 61.4 °C (target >= 60 °C conforme).' };
  data.sez7Answers['B6'] = { risposta: 'SI', rilievoStatoDiFatto: 'T erogazione terminali distali >= 50.8 °C.' };
  data.sez7Answers['B7'] = { risposta: 'SI', rilievoStatoDiFatto: 'Rete ricircolo in marcia continua con 4 colonne bilanciate.' };
  data.sez7Answers['B8'] = { risposta: 'SI', rilievoStatoDiFatto: 'T ritorno colonne compresa tra 50.5 °C e 52.0 °C.' };
  data.sez7Answers['B11'] = { risposta: 'NO', rilievoStatoDiFatto: 'Rilevato stacco cieco non ricircolato di 4 m al Piano 2 ex tisaneria.' };

  data.sez7Answers['C1'] = { risposta: 'SI', rilievoStatoDiFatto: 'Filtro a cartuccia autopulente 50 micron pulito.' };
  data.sez7Answers['C4'] = { risposta: 'SI', rilievoStatoDiFatto: 'Addolcitore duplex in marcia regolare.' };
  data.sez7Answers['C6'] = { risposta: 'SI', rilievoStatoDiFatto: 'Durezza a valle = 16 °f.' };
  data.sez7Answers['C7'] = { risposta: 'SI', rilievoStatoDiFatto: 'Dosaggio biossido di cloro in funzione proporzionale.' };
  data.sez7Answers['C9'] = { risposta: 'SI', rilievoStatoDiFatto: 'Residuo biossido 0.18 mg/L ai terminali più lontani.' };

  data.sez7Answers['D1'] = { risposta: 'SI', rilievoStatoDiFatto: 'Rompigetto puliti con programma di pulizia trimestrale.' };
  data.sez7Answers['D2'] = { risposta: 'SI', rilievoStatoDiFatto: 'Docce degenti sanificate e prive di depositi calcarei.' };
  data.sez7Answers['D6'] = { risposta: 'SI', rilievoStatoDiFatto: 'Flussaggio documentato su apposito registro cartaceo del reparto.' };

  data.sez7Answers['E1'] = { risposta: 'SI', rilievoStatoDiFatto: 'Umidificazione a vapore secco assente contatto con acqua liquida.' };
  data.sez7Answers['E6'] = { risposta: 'SI', rilievoStatoDiFatto: 'Registro manutenzione UTA presente.' };

  data.sez7Answers['F1'] = { risposta: 'SI', rilievoStatoDiFatto: 'Manuale di autocontrollo legionellosi redatto e approvato.' };
  data.sez7Answers['F2'] = { risposta: 'SI', rilievoStatoDiFatto: 'Registro aggiornato mensilmente.' };
  data.sez7Answers['F4'] = { risposta: 'SI', rilievoStatoDiFatto: 'Monitoraggio temperature mensile registrato regolarmente.' };
  data.sez7Answers['F6'] = { risposta: 'SI', rilievoStatoDiFatto: 'Nessun caso di legionellosi segnalato né all\'ATS né in struttura.' };

  // Section 8 measurements
  data.temperatureRows[0] = {
    id: 'temp-1',
    puntoControllo: 'Centrale Termica - Bollitore 1 Fondo',
    tempAcs: '61.4',
    tempAfs: '',
    tempoScorrimento: 'immediata',
    oraRilievo: '09:40',
    acsConforme: true,
    afsConforme: true
  };
  data.temperatureRows[1] = {
    id: 'temp-2',
    puntoControllo: 'Piano 2 - Bagno Stanza 208 (Punto più distale)',
    tempAcs: '51.8',
    tempAfs: '17.4',
    tempoScorrimento: '45 secondi',
    oraRilievo: '10:15',
    acsConforme: true,
    afsConforme: true
  };
  data.temperatureRows[2] = {
    id: 'temp-3',
    puntoControllo: 'Piano 1 - Doccia Stanza 102 (Punto prossimale)',
    tempAcs: '53.6',
    tempAfs: '16.8',
    tempoScorrimento: '20 secondi',
    oraRilievo: '10:45',
    acsConforme: true,
    afsConforme: true
  };
  data.temperatureRows[3] = {
    id: 'temp-4',
    puntoControllo: 'Piano Terra - Base Colonna Ricircolo Sud',
    tempAcs: '51.2',
    tempAfs: '',
    tempoScorrimento: 'continuo',
    oraRilievo: '11:00',
    acsConforme: true,
    afsConforme: true
  };

  data.portataRows[0] = {
    id: 'flow-1',
    terminale: 'Bagno Stanza 208 Lavabo',
    linea: 'ACS',
    portataSingola: '6.2',
    portataContemporanea: '5.8',
    esito: 'rilevato'
  };
  data.portataRows[1] = {
    id: 'flow-2',
    terminale: 'Doccia Stanza 102',
    linea: 'ACS',
    portataSingola: '7.0',
    portataContemporanea: '6.4',
    esito: 'rilevato'
  };

  data.filtriRows[0] = {
    id: 'filt-1',
    componenteUbicazione: 'Ingresso vano idrico - Filtro generale',
    tipo: 'filtro',
    statoElemento: 'pulito',
    deltaP: '0.2',
    durezzaValle: '32',
    manutenzioneDocumentata: 'SI',
    noteAddolcitore: ''
  };
  data.filtriRows[1] = {
    id: 'filt-2',
    componenteUbicazione: 'Centrale Idrica - Addolcitore Resine',
    tipo: 'addolcitore',
    statoElemento: 'pulito',
    deltaP: '0.4',
    durezzaValle: '16',
    manutenzioneDocumentata: 'SI',
    noteAddolcitore: 'Catino sale pulito, autodisinfezione attiva, sale a 3/4 livello.'
  };

  data.disinfettanteRows[0] = {
    id: 'dis-1',
    puntoMisura: 'Stazione dosaggio centrale',
    disinfettanteResiduo: '0.24',
    ph: '7.35',
    conducibilita: '410',
    torbiditaAspetto: 'Limpida, inodore'
  };
  data.disinfettanteRows[1] = {
    id: 'dis-2',
    puntoMisura: 'Terminale distale Piano 2 Stanza 208',
    disinfettanteResiduo: '0.18',
    ph: '7.38',
    conducibilita: '415',
    torbiditaAspetto: 'Limpida, inodore'
  };

  data.ramiMortiRows[0] = {
    id: 'dead-1',
    ubicazione: 'Piano 2 - Corridoio Est, ex locale tisaneria',
    linea: 'ACS',
    condizione: 'ramo_morto',
    intercettabileMonte: 'NO'
  };

  data.ricircoloRows[0] = {
    id: 'rec-1',
    colonnaMontante: 'Colonna 1 (Nord)',
    tempMandata: '58.0',
    tempRitorno: '52.1',
    deltaMandataRitorno: '5.9',
    esito: 'CONFORME_GE_50'
  };
  data.ricircoloRows[1] = {
    id: 'rec-2',
    colonnaMontante: 'Colonna 2 (Sud)',
    tempMandata: '58.0',
    tempRitorno: '51.4',
    deltaMandataRitorno: '6.6',
    esito: 'CONFORME_GE_50'
  };

  data.ricircoloFooter = {
    portataComplessiva: '18.5',
    pompaRicircolo: 'continua',
    orariTemporizzazione: '',
    valvoleBilanciamento: 'presenti'
  };

  // Section 8.8 Legionella and Lead sampling demo data
  data.legionellaHeader = {
    laboratorio: 'LabControl S.r.l. - Laboratorio Accreditato Accredia n. 0451L',
    dataConsegna: '2026-10-27',
    rapportiAttesiEntro: '2026-11-06'
  };

  data.legionellaRows[0] = {
    id: 'leg-1',
    puntoPrelievo: 'Piano 1 - Bagno Degenza 102 - Soffione doccia',
    circuito: 'ACS',
    tipologiaPrelievo: 'dopo_scorrimento',
    tempPrelievo: '53.6',
    configurazione: 'con_terminale',
    parametroRicercato: 'legionella_pneumophila_sg1',
    valoreRilevato: '< 100 UFC/L',
    limiteRiferimento: '< 100 UFC/L (Nosocomiale Reparto Degenza)',
    esitoConformita: 'conforme'
  };
  data.legionellaRows[1] = {
    id: 'leg-2',
    puntoPrelievo: 'Piano 2 - Bagno Stanza 208 - Rubinetto lavabo',
    circuito: 'ACS',
    tipologiaPrelievo: 'primo_getto',
    tempPrelievo: '48.2',
    configurazione: 'con_terminale',
    parametroRicercato: 'legionella_pneumophila_sg2_14',
    valoreRilevato: '< 100 UFC/L',
    limiteRiferimento: '< 1000 UFC/L (Linee Guida 2015 Tab. 6/11)',
    esitoConformita: 'conforme'
  };
  data.legionellaRows[2] = {
    id: 'leg-3',
    puntoPrelievo: 'Piano Terra - Spogliatoio e Docce Personale - Terminale distale',
    circuito: 'ACS',
    tipologiaPrelievo: 'dopo_scorrimento',
    tempPrelievo: '51.5',
    configurazione: 'con_terminale',
    parametroRicercato: 'legionella_spp',
    valoreRilevato: '< 100 UFC/L',
    limiteRiferimento: '< 1000 UFC/L (Tabella 6)',
    esitoConformita: 'conforme'
  };

  data.leadRows = [
    {
      id: 'lead-1',
      puntoPrelievo: 'Centrale Idrica - Punto di consegna acquedotto (ingresso contatore)',
      circuito: 'AFS',
      tempoRistagnoOre: 'notturno (> 8h)',
      valoreRilevatoUgL: '2.1',
      limiteUgL: '10 µg/L',
      esitoConformita: 'conforme',
      noteAzioni: 'Conforme al limite di 10 µg/L stabilito dal D.Lgs. 18/2023.'
    },
    {
      id: 'lead-2',
      puntoPrelievo: 'Edificio Storico Piano 1 - Rubinetto tisaneria',
      circuito: 'AFS',
      tempoRistagnoOre: '6h',
      valoreRilevatoUgL: '4.8',
      limiteUgL: '10 µg/L',
      esitoConformita: 'conforme',
      noteAzioni: 'Campione prelevato a primo getto dopo ristagno; conforme.'
    }
  ];

  // Section 9
  data.sez9Components['portata'] = {
    esito: 'rilevato',
    statoDiFatto: 'Portate terminali comprese tra 5.8 e 6.5 l/min sia a singolo prelievo che in contemporaneità, garantendo attrito laminare idoneo contro il biofilm.'
  };
  data.sez9Components['clorocopertura'] = {
    esito: 'rilevato',
    statoDiFatto: 'Stazione di biossido di cloro in continuo funzionante con residuo misurabile a 0.18 mg/L ai terminali più remoti del secondo piano.'
  };
  data.sez9Components['filtri'] = {
    esito: 'rilevato',
    statoDiFatto: 'Filtro a cartuccia inox 50 micron con delta p di 0.2 bar; registri cartacei di manutenzione trimestrale presenti.'
  };
  data.sez9Components['flussaggi'] = {
    esito: 'rilevato',
    statoDiFatto: 'Procedura di flussaggio 20 minuti a settimana attiva per tutte le camere libere o terminali meno utilizzati del comparto.'
  };
  data.sez9Components['accumuli_acs'] = {
    esito: 'rilevato',
    statoDiFatto: 'Bollitori coibentati con valvola di fondo DN40 funzionante. Spurgo eseguito regolarmente con registro. T fondo 61.4 °C.'
  };
  data.sez9Components['ricircolo_acs'] = {
    esito: 'rilevato',
    statoDiFatto: 'Rete di ricircolo a 4 montanti bilanciati con valvole statiche e dinamiche; pompe gemellari con scambiatore automatico in continuo. Ritorno > 50 °C.'
  };
  data.sez9Components['scambiatori'] = {
    esito: 'rilevato',
    statoDiFatto: 'Serpentine estraibili con piano decalcificazione annuale effettuato a marzo 2026.'
  };
  data.sez9Components['addolcitori'] = {
    esito: 'rilevato',
    statoDiFatto: 'Addolcitore duplex a scambio ionico con disinfezione sodica attiva. Durezza in uscita regolata a 16 °f.'
  };
  data.sez9Components['terminali'] = {
    esito: 'rilevato',
    statoDiFatto: 'Rompigetto e soffioni doccia privi di calcare. Sostituzione semestrale guarnizioni programmata a calendario.'
  };
  data.sez9Components['temperature'] = {
    esito: 'rilevato',
    statoDiFatto: 'Temperature costantemente conformi: ACS mandata 58 °C, fondo accumulo 61.4 °C, erogatori >= 51.8 °C. AFS <= 17.4 °C.'
  };
  data.sez9Components['rami_morti'] = {
    esito: 'rilevato_parte',
    statoDiFatto: 'Rilevato ramo morto di 4 metri al Piano 2 (ex tisaneria) privo di valvola di sezionamento a monte della colonna. Prescritto taglio a filo montante entro 30 giorni.'
  };
  data.sez9Components['uta_umidificazione'] = {
    esito: 'rilevato',
    statoDiFatto: 'UTA prive di contatto con acqua atomizzata o spruzzata; sanificazione canali e batterie con filtri F7/F9 puliti.'
  };
  data.sez9Components['torri_evaporative'] = {
    esito: 'non_presente',
    statoDiFatto: 'Torri evaporative o condensatori evaporativi assenti.'
  };

  // Section 10
  data.annotazioniLibere = 'Sopralluogo condotto in presenza del responsabile tecnico. La struttura presenta un ottimo livello complessivo di gestione e presidio del rischio idrico. Unica criticità impiantistica rilevata: il ramo morto di 4 metri derivato dalla colonna montante al piano 2 (ex tisaneria), che va sezionato a monte per eliminare il volume d\'acqua stagnante.';
  data.naCommitments[0] = {
    id: 'na-1',
    voceFr: 'FR.IA.1 (Umidificazione UTA ad acqua liquida)',
    condizioneRientro: 'Qualora l\'ente gestore decida in futuro di installare sezioni di umidificazione adiabatica o bagnamento pacchi su una qualsiasi delle UTA della struttura.'
  };

  data.firme = {
    tecnicoNome: 'Dott. Alessandro Bianchi',
    tecnicoData: '2026-10-27',
    tecnicoFirmaDataUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="50"><path d="M10,35 Q40,5 90,25 T170,15" stroke="%230f172a" stroke-width="2" fill="none"/></svg>',
    referenteNome: 'Ing. Marco Rossi',
    referenteData: '2026-10-27',
    referenteFirmaDataUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="50"><path d="M10,25 Q60,40 110,15 T180,30" stroke="%230f172a" stroke-width="2" fill="none"/></svg>'
  };

  data.disinfectionKinetics = calculateDisinfectionKinetics({
    agenteDisinfettante: 'biossido_cloro',
    concentrazioneResiduo: 0.20,
    tempoContattoMinuti: 25,
    phRilevato: 7.35,
    temperaturaAcqua: 22,
    includiNelReport: true
  });
  data.threeStageRiskNodes = createDefaultThreeStageNodes();

  // Sez. 8-ter: Check-list manutenzione Valvole Termostatiche (TMV) e Miscelatori (conforme)
  const demoTmv = createDefaultTmvAuditData();
  demoTmv.presente = 'SI';
  for (const item of VRACU_SCHEMA.tmvChecklist) {
    demoTmv.checklist[item.id] = {
      id: item.id,
      risposta: 'SI',
      note: 'Verifica periodica e taratura semestrale documentate con esito regolare.',
      dataVerifica: '2026-10-27'
    };
  }
  demoTmv.devices = [
    {
      id: 'tmv-demo-1',
      ubicazione: 'Piano 1 - Blocco Docce Ala Est (TMV3 centralizzata)',
      tipologia: 'gruppo_termostatico_reparto',
      tempAcsMonteC: '56.4',
      tempAfsMonteC: '16.5',
      tempMiscelataC: '40.5',
      lunghezzaTrattoValleM: '1.1',
      valvoleRitegno: 'SI',
      puliziaFiltri: 'SI',
      testFailSafe: 'SI',
      dataUltimaManutenzione: '2026-09-15',
      note: 'Cartuccia decalcificata e valvole di ritegno testate.'
    },
    {
      id: 'tmv-demo-2',
      ubicazione: 'Piano Terra - Bagni Assistiti Degenza 04 (Sotto-lavabo)',
      tipologia: 'sotto_lavabo',
      tempAcsMonteC: '54.2',
      tempAfsMonteC: '17.1',
      tempMiscelataC: '39.8',
      lunghezzaTrattoValleM: '0.4',
      valvoleRitegno: 'SI',
      puliziaFiltri: 'SI',
      testFailSafe: 'SI',
      dataUltimaManutenzione: '2026-09-15',
      note: 'Installazione compatta sotto lavabo, tratto finale ridotto.'
    }
  ];
  demoTmv.noteGenerali = 'Tutte le valvole termostatiche risultano censite, tarate a 40 °C e sottoposte a test fail-safe semestrale.';
  data.tmvAudit = demoTmv;

  data.istisanAssessment = calculateIstisanRisk(data);
  data.selectedCorrectiveActions = buildRecommendedCorrectiveActions(data);
  data.samplingCalculator = {
    ...createDefaultSamplingCalculatorConfig(),
    postiLetto: 180,
    numeroUnitaCamere: 90,
    numeroPiani: 3,
    copriTutteColonne: true,
    includiPuntiCriticiRilievi: true,
    includiPiomboDls18: false
  };
  return data;
}

/**
 * Automatic calculation & cross-section synchronization hooks for Section 8:
 * - 8.1 & 8.6: Any ACS temperature < 50 °C automatically sets B6/B8 = NO in Sez. 7
 *   and FR.AC.6 = NO in Sez. 5, pre-filling the mandatory note with:
 *   "Rilevata T < 50 °C al punto [Nome Punto] ([val] °C dopo [X] s)"
 * - 8.1: Any AFS temperature > 20 °C automatically sets FR.AF.5 = NO in Sez. 5
 *   with out-of-threshold points listed in the note.
 * - 8.5: Any dead leg row with condition "ramo_morto" on line "ACS" automatically sets
 *   FR.AC.3 = NO in Sez. 5 and populates the note with location and upstream interceptability.
 */
export function applySection8AutoRules(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): {
  updatedData: VracuChecklistData;
  notifications: string[];
} {
  const t = sanitizeAlertThresholds(thresholds);
  const notifications: string[] = [];
  const nextFrAnswers = { ...data.frAnswers };
  const nextSez7Answers = { ...data.sez7Answers };
  const nextSez9Components = { ...data.sez9Components };

  const formatScorrimento = (raw?: string): string => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return 'n.d. s';
    if (/^\d+([.,]\d+)?$/.test(trimmed)) {
      return `${trimmed} s`;
    }
    return trimmed.replace(/\s*sec(ondi)?$/i, ' s');
  };

  // 1. Evaluate 8.1 temperatureRows against configured thresholds
  const b6CriticalNotes: string[] = [];
  const afsCriticalPoints: string[] = [];

  const updatedTempRows = (data.temperatureRows || []).map((row) => {
    const nextRow = { ...row };
    const puntoName = (row.puntoControllo || '').trim() || 'Punto non denominato';
    const scorr = formatScorrimento(row.tempoScorrimento);

    // Check ACS temperature
    const rawAcs = (row.tempAcs || '').trim().replace(',', '.');
    if (rawAcs !== '') {
      const valAcs = parseFloat(rawAcs);
      if (!isNaN(valAcs)) {
        nextRow.acsConforme = valAcs >= t.acsErogazioneMinC;
        if (valAcs < t.acsErogazioneMinC) {
          b6CriticalNotes.push(
            `Rilevata T < ${t.acsErogazioneMinC} °C al punto ${puntoName} (${row.tempAcs.trim()} °C dopo ${scorr})`
          );
        }
      }
    }

    // Check AFS temperature
    const rawAfs = (row.tempAfs || '').trim().replace(',', '.');
    if (rawAfs !== '') {
      const valAfs = parseFloat(rawAfs);
      if (!isNaN(valAfs)) {
        nextRow.afsConforme = valAfs <= t.afsMaxC;
        if (valAfs > t.afsMaxC) {
          afsCriticalPoints.push(
            `${puntoName} (${row.tempAfs.trim()} °C dopo ${scorr})`
          );
        }
      }
    }

    return nextRow;
  });

  // 2. Evaluate 8.6 ricircoloRows against configured recirculation threshold
  const b8CriticalNotes: string[] = [];
  const updatedRicircoloRows = (data.ricircoloRows || []).map((row) => {
    const nextRow = { ...row };
    const tMan = parseFloat((row.tempMandata || '').trim().replace(',', '.'));
    const tRit = parseFloat((row.tempRitorno || '').trim().replace(',', '.'));

    if (!isNaN(tMan) && !isNaN(tRit)) {
      nextRow.deltaMandataRitorno = (tMan - tRit).toFixed(1);
    }
    if (!isNaN(tRit) && (row.tempRitorno || '').trim() !== '') {
      nextRow.esito = tRit >= t.acsRicircoloMinC ? 'CONFORME_GE_50' : 'CRITICO_LT_50';
      if (!data.ricircoloNonPresente && tRit < t.acsRicircoloMinC) {
        const colName = (row.colonnaMontante || '').trim() || 'Colonna ricircolo';
        b8CriticalNotes.push(
          `Rilevata T < ${t.acsRicircoloMinC} °C al punto ${colName} (ritorno ${row.tempRitorno.trim()} °C dopo scorrimento a regime)`
        );
      }
    } else if (!data.ricircoloNonPresente && row.esito === 'CRITICO_LT_50') {
      const colName = (row.colonnaMontante || '').trim() || 'Colonna ricircolo';
      b8CriticalNotes.push(
        `Rilevata T < ${t.acsRicircoloMinC} °C al punto ${colName} (ritorno < ${t.acsRicircoloMinC} °C)`
      );
    }
    return nextRow;
  });

  // Apply B6 (Sez. 7) if 8.1 has ACS < threshold
  if (b6CriticalNotes.length > 0) {
    const b6NoteText = b6CriticalNotes.join('; ');
    if (
      nextSez7Answers['B6']?.risposta !== 'NO' ||
      nextSez7Answers['B6']?.rilievoStatoDiFatto !== b6NoteText
    ) {
      nextSez7Answers['B6'] = {
        risposta: 'NO',
        rilievoStatoDiFatto: b6NoteText
      };
      notifications.push(`B6 (Sez. 7) impostato a NO per T ACS < ${t.acsErogazioneMinC} °C in Sez. 8.1`);
    }
  }

  // Apply B8 (Sez. 7) if 8.6 has return ACS < threshold
  if (b8CriticalNotes.length > 0) {
    const b8NoteText = b8CriticalNotes.join('; ');
    if (
      nextSez7Answers['B8']?.risposta !== 'NO' ||
      nextSez7Answers['B8']?.rilievoStatoDiFatto !== b8NoteText
    ) {
      nextSez7Answers['B8'] = {
        risposta: 'NO',
        rilievoStatoDiFatto: b8NoteText
      };
      notifications.push(`B8 (Sez. 7) impostato a NO per T ritorno ricircolo < ${t.acsRicircoloMinC} °C in Sez. 8.6`);
    }
  }

  // Apply FR.AC.6 (Sez. 5) if either 8.1 or 8.6 has ACS below threshold
  const allAcsCriticalNotes = [...b6CriticalNotes, ...b8CriticalNotes];
  if (allAcsCriticalNotes.length > 0) {
    const combinedAcsNote = allAcsCriticalNotes.join('; ');
    if (
      nextFrAnswers['FR.AC.6']?.risposta !== 'NO' ||
      nextFrAnswers['FR.AC.6']?.note !== combinedAcsNote
    ) {
      nextFrAnswers['FR.AC.6'] = {
        ...(nextFrAnswers['FR.AC.6'] || { risposta: 'NO', note: '' }),
        risposta: 'NO',
        note: combinedAcsNote
      };
      notifications.push('FR.AC.6 (Sez. 5) impostato automaticamente a NO con nota precompilata');
    }
  }

  // Apply FR.AF.5 (Sez. 5) if 8.1 has AFS > threshold
  if (afsCriticalPoints.length > 0) {
    const afsNoteText =
      afsCriticalPoints.length === 1
        ? `Rilevata T > ${t.afsMaxC} °C al punto ${afsCriticalPoints[0]}`
        : `Rilevata T > ${t.afsMaxC} °C ai punti fuori soglia: ${afsCriticalPoints.join('; ')}`;
    if (
      nextFrAnswers['FR.AF.5']?.risposta !== 'NO' ||
      nextFrAnswers['FR.AF.5']?.note !== afsNoteText
    ) {
      nextFrAnswers['FR.AF.5'] = {
        ...(nextFrAnswers['FR.AF.5'] || { risposta: 'NO', note: '' }),
        risposta: 'NO',
        note: afsNoteText
      };
      notifications.push(`FR.AF.5 (Sez. 5) impostato automaticamente a NO con punti AFS > ${t.afsMaxC} °C`);
    }
  }

  // 3. Evaluate 8.5 ramiMortiRows (dead legs, low-use lines, seasonal lines across ACS & AFS)
  const acsDeadLegs: string[] = [];
  const afsDeadLegs: string[] = [];
  const acsLimitedUse: string[] = [];
  const afsLimitedUse: string[] = [];

  for (const row of data.ramiMortiRows || []) {
    if (!row.condizione) continue;

    const ubic = (row.ubicazione || '').trim() || 'Tratto non specificato';
    const intercLabel =
      row.intercettabileMonte === 'SI'
        ? 'intercettabile a monte: SI'
        : row.intercettabileMonte === 'NO'
        ? 'intercettabile a monte: NO'
        : row.intercettabileMonte === 'DA_VERIFICARE'
        ? 'intercettabile a monte: da verificare'
        : 'intercettabilità a monte non specificata';

    if (row.condizione === 'ramo_morto') {
      if (row.linea === 'ACS') {
        acsDeadLegs.push(`Ramo morto rilevato su linea ACS presso: ${ubic} (${intercLabel})`);
      } else if (row.linea === 'AFS') {
        afsDeadLegs.push(`Ramo morto rilevato su linea AFS presso: ${ubic} (${intercLabel})`);
      }
    } else if (row.condizione === 'limitato_utilizzo' || row.condizione === 'linea_stagionale') {
      const condText = row.condizione === 'limitato_utilizzo' ? 'limitato utilizzo' : 'linea stagionale';
      if (row.linea === 'ACS') {
        acsLimitedUse.push(`Tratto a ${condText} su linea ACS presso: ${ubic} (${intercLabel})`);
      } else if (row.linea === 'AFS') {
        afsLimitedUse.push(`Tratto a ${condText} su linea AFS presso: ${ubic} (${intercLabel})`);
      }
    }
  }

  // 3a. Synchronize Section 5 (FR.AC.3, FR.AF.2, FR.AC.4, FR.AF.3)
  if (acsDeadLegs.length > 0) {
    const acsDeadNote = acsDeadLegs.join('; ');
    if (
      nextFrAnswers['FR.AC.3']?.risposta !== 'NO' ||
      nextFrAnswers['FR.AC.3']?.note !== acsDeadNote
    ) {
      nextFrAnswers['FR.AC.3'] = {
        ...(nextFrAnswers['FR.AC.3'] || { risposta: 'NO', note: '' }),
        risposta: 'NO',
        note: acsDeadNote
      };
      notifications.push('FR.AC.3 (Sez. 5) impostato automaticamente a NO per ramo morto su linea ACS');
    }
  }

  if (afsDeadLegs.length > 0) {
    const afsDeadNote = afsDeadLegs.join('; ');
    if (
      nextFrAnswers['FR.AF.2']?.risposta !== 'NO' ||
      nextFrAnswers['FR.AF.2']?.note !== afsDeadNote
    ) {
      nextFrAnswers['FR.AF.2'] = {
        ...(nextFrAnswers['FR.AF.2'] || { risposta: 'NO', note: '' }),
        risposta: 'NO',
        note: afsDeadNote
      };
      notifications.push('FR.AF.2 (Sez. 5) impostato automaticamente a NO per ramo morto su linea AFS');
    }
  }

  if (acsLimitedUse.length > 0) {
    const acsLimNote = acsLimitedUse.join('; ');
    if (
      nextFrAnswers['FR.AC.4']?.risposta !== 'NO' ||
      nextFrAnswers['FR.AC.4']?.note !== acsLimNote
    ) {
      nextFrAnswers['FR.AC.4'] = {
        ...(nextFrAnswers['FR.AC.4'] || { risposta: 'NO', note: '' }),
        risposta: 'NO',
        note: acsLimNote
      };
      notifications.push('FR.AC.4 (Sez. 5) impostato automaticamente a NO per linea ACS a limitato utilizzo/stagionale');
    }
  }

  if (afsLimitedUse.length > 0) {
    const afsLimNote = afsLimitedUse.join('; ');
    if (
      nextFrAnswers['FR.AF.3']?.risposta !== 'NO' ||
      nextFrAnswers['FR.AF.3']?.note !== afsLimNote
    ) {
      nextFrAnswers['FR.AF.3'] = {
        ...(nextFrAnswers['FR.AF.3'] || { risposta: 'NO', note: '' }),
        risposta: 'NO',
        note: afsLimNote
      };
      notifications.push('FR.AF.3 (Sez. 5) impostato automaticamente a NO per linea AFS a limitato utilizzo/stagionale');
    }
  }

  // 3b. Synchronize Section 7 (A6, B11, D5)
  const allDeadLegs = [...acsDeadLegs, ...afsDeadLegs];
  const allLimitedUse = [...acsLimitedUse, ...afsLimitedUse];

  if (acsDeadLegs.length > 0) {
    const b11Note = acsDeadLegs.join('; ');
    if (
      nextSez7Answers['B11']?.risposta !== 'NO' ||
      nextSez7Answers['B11']?.rilievoStatoDiFatto !== b11Note
    ) {
      nextSez7Answers['B11'] = {
        risposta: 'NO',
        rilievoStatoDiFatto: b11Note
      };
      notifications.push('B11 (Sez. 7) impostato a NO per presenza di rami morti/tratti ciechi su linea ACS');
    }
  }

  if (allDeadLegs.length > 0) {
    const a6Note = `Censiti n. ${allDeadLegs.length} rami morti in Sez. 8.5: ${allDeadLegs.join('; ')}`;
    if (
      nextSez7Answers['A6']?.risposta !== 'NO' ||
      nextSez7Answers['A6']?.rilievoStatoDiFatto !== a6Note
    ) {
      nextSez7Answers['A6'] = {
        risposta: 'NO',
        rilievoStatoDiFatto: a6Note
      };
      notifications.push('A6 (Sez. 7) impostato a NO con il dettaglio dei rami morti censiti in Sez. 8.5');
    }
  }

  if (allLimitedUse.length > 0) {
    const d5Note = `Censiti n. ${allLimitedUse.length} tratti a scarso utilizzo o stagionali in Sez. 8.5: ${allLimitedUse.join('; ')}`;
    if (
      nextSez7Answers['D5']?.risposta !== 'NO' ||
      nextSez7Answers['D5']?.rilievoStatoDiFatto !== d5Note
    ) {
      nextSez7Answers['D5'] = {
        risposta: 'NO',
        rilievoStatoDiFatto: d5Note
      };
      notifications.push('D5 (Sez. 7) impostato a NO con il dettaglio delle linee a limitato utilizzo/stagionali');
    }
  }

  // 3c. Synchronize Section 9 (§ 8.1 Stato di Fatto for 'rami_morti' and 'flussaggi')
  const all85Summary = [...allDeadLegs, ...allLimitedUse];
  if (all85Summary.length > 0) {
    const ramiMortiStatoText = `In sede di sopralluogo e censimento della rete idrica (Sez. 8.5) sono state rilevate le seguenti criticità relative a rami morti e/o linee a limitato utilizzo: ${all85Summary.join('; ')}. Si prescrive l'intercettazione e il sezionamento idraulico il più a monte possibile dei tratti dismessi e l'attuazione di un programma di flussaggio periodico documentato per i tratti a scarso utilizzo o stagionali.`;
    const currentRamiMorti = nextSez9Components['rami_morti'];
    if (
      currentRamiMorti?.esito !== 'rilevato_parte' ||
      currentRamiMorti?.statoDiFatto !== ramiMortiStatoText
    ) {
      nextSez9Components['rami_morti'] = {
        esito: 'rilevato_parte',
        statoDiFatto: ramiMortiStatoText
      };
      notifications.push('Scheda 11 "Rami morti" (Sez. 9) aggiornata automaticamente per il § 8.1');
    }
  }

  if (allLimitedUse.length > 0) {
    const flussaggiStatoText = `Rilevati in Sez. 8.5 tratti ed erogatori a limitato utilizzo o stagionali (${allLimitedUse.join('; ')}) per i quali si prescrive il flussaggio settimanale di almeno 15-20 minuti con registrazione sul registro d'igiene.`;
    const currentFlussaggi = nextSez9Components['flussaggi'];
    if (
      !currentFlussaggi?.statoDiFatto ||
      currentFlussaggi.statoDiFatto.startsWith('Rilevati in Sez. 8.5 tratti ed erogatori')
    ) {
      nextSez9Components['flussaggi'] = {
        esito: currentFlussaggi?.esito || 'rilevato_parte',
        statoDiFatto: flussaggiStatoText
      };
    }
  }

  return {
    updatedData: {
      ...data,
      temperatureRows: updatedTempRows,
      ricircoloRows: updatedRicircoloRows,
      frAnswers: nextFrAnswers,
      sez7Answers: nextSez7Answers,
      sez9Components: nextSez9Components
    },
    notifications
  };
}

export function recalculateSurveyForAlertThresholds(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences,
  options?: { syncLegionellaRowLimits?: boolean }
): {
  updatedData: VracuChecklistData;
  notifications: string[];
} {
  const t = sanitizeAlertThresholds(thresholds);
  const recommendedLimit = getDefaultLegionellaLimit(
    data.structure?.tabellaRiferimento || 'TABELLA_6',
    data.structure?.repartiCriticiPartoAcqua,
    t
  );

  const nextLegionellaRows = (data.legionellaRows || []).map((row) => {
    const nextLimit =
      options?.syncLegionellaRowLimits || !row.limiteRiferimento?.trim()
        ? recommendedLimit
        : row.limiteRiferimento;
    const hasValue = !!(row.valoreRilevato && row.valoreRilevato.trim() !== '');
    const nextEsito = hasValue
      ? evaluateSampleConformity(row.valoreRilevato || '', nextLimit, false, t)
      : row.esitoConformita;
    return {
      ...row,
      limiteRiferimento: nextLimit,
      esitoConformita: nextEsito
    };
  });

  const withUpdatedSamples: VracuChecklistData = {
    ...data,
    legionellaRows: nextLegionellaRows
  };

  const { updatedData, notifications } = applySection8AutoRules(withUpdatedSamples, t);
  updatedData.istisanAssessment = calculateIstisanRisk(updatedData, t);
  return { updatedData, notifications };
}

export interface ComponentStatoDiFattoContext {
  componentId: string;
  componentTitle: string;
  statoCorretto: string;
  suggestedEsito: 'rilevato' | 'rilevato_parte' | 'non_rilevabile' | 'non_presente' | 'non_verificato';
  sez7NoItems: { cod: string; domanda: string; rilievo: string }[];
  sez7SiItems: { cod: string; domanda: string; rilievo: string }[];
  sez8Measurements: string[];
  frNoItems: { code: string; label: string; note: string }[];
  deterministicParagraph: string;
}

const SEZ9_TO_SEZ7_MAP: Record<string, string[]> = {
  portata: ['A8'],
  clorocopertura: ['C7', 'C8', 'C9'],
  filtri: ['C1', 'C2', 'C3'],
  flussaggi: ['D5', 'D6'],
  accumuli_acs: ['B2', 'B3', 'B4', 'B5', 'B12', 'B13', 'B14', 'A9', 'A10'],
  ricircolo_acs: ['B7', 'B8', 'B11'],
  scambiatori: ['B1', 'B9'],
  addolcitori: ['C4', 'C5', 'C6', 'C10'],
  terminali: ['D1', 'D2', 'D3', 'D4', 'D5', 'D7', 'D8', 'D9'],
  temperature: ['A4', 'A5', 'B4', 'B5', 'B6', 'B8', 'F4'],
  rami_morti: ['A6', 'B11', 'D5'],
  uta_umidificazione: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'],
  torri_evaporative: ['E7', 'E8', 'E9']
};

export function buildComponentStatoDiFattoContext(
  data: VracuChecklistData,
  componentId: string
): ComponentStatoDiFattoContext {
  const compDef = VRACU_SCHEMA.section9.find((c) => c.id === componentId);
  if (!compDef) {
    throw new Error(`Componente Sez. 9 non trovato: ${componentId}`);
  }

  const sez7Codes = SEZ9_TO_SEZ7_MAP[componentId] || [];
  const sez7NoItems: { cod: string; domanda: string; rilievo: string }[] = [];
  const sez7SiItems: { cod: string; domanda: string; rilievo: string }[] = [];

  for (const cod of sez7Codes) {
    const def = VRACU_SCHEMA.section7.find((i) => i.cod === cod);
    const ans = data.sez7Answers[cod];
    if (def && ans) {
      if (ans.risposta === 'NO') {
        sez7NoItems.push({
          cod,
          domanda: def.domanda,
          rilievo: ans.rilievoStatoDiFatto || 'Criticità riscontrata in sede di ispezione'
        });
      } else if (ans.risposta === 'SI') {
        sez7SiItems.push({
          cod,
          domanda: def.domanda,
          rilievo: ans.rilievoStatoDiFatto || 'Conforme'
        });
      }
    }
  }

  const frNoItems: { code: string; label: string; note: string }[] = [];
  for (const frCode of compDef.frCodes) {
    const ans = data.frAnswers[frCode];
    if (ans?.risposta === 'NO') {
      let label = frCode;
      for (const plant of VRACU_SCHEMA.section5) {
        const found = plant.factors.find((f) => f.code === frCode);
        if (found) {
          label = found.label;
          break;
        }
      }
      frNoItems.push({
        code: frCode,
        label,
        note: ans.note || 'Non conformità rilevata'
      });
    }
  }

  const sez8Measurements: string[] = [];

  if (componentId === 'portata' || componentId === 'terminali') {
    for (const r of data.portataRows || []) {
      if (r.terminale || r.portataSingola || r.portataContemporanea) {
        sez8Measurements.push(
          `Terminale ${r.terminale || 'n.d.'} (${r.linea || 'ACS/AFS'}): portata singola ${r.portataSingola || 'n.d.'} l/min, contemporanea ${r.portataContemporanea || 'n.d.'} l/min (${r.esito || 'rilevato'})`
        );
      }
    }
  }

  if (componentId === 'clorocopertura') {
    for (const r of data.disinfettanteRows || []) {
      if (r.puntoMisura || r.disinfettanteResiduo || r.ph) {
        sez8Measurements.push(
          `Punto ${r.puntoMisura || 'n.d.'}: disinfettante residuo ${r.disinfettanteResiduo || 'n.d.'} mg/L, pH ${r.ph || 'n.d.'}, conducibilità ${r.conducibilita || 'n.d.'} µS/cm, aspetto ${r.torbiditaAspetto || 'limpido'}`
        );
      }
    }
    if (data.disinfectionKinetics?.includiNelReport) {
      const k = data.disinfectionKinetics;
      sez8Measurements.push(
        `Cinetica disinfezione (${k.agenteDisinfettante}): c×t = ${k.prodottoCt} mg·min/L, frazione attiva HClO ${k.frazioneAcidoIpoclorosoPercentuale}% a pH ${k.phRilevato} e T ${k.temperaturaAcqua} °C`
      );
    }
  }

  if (componentId === 'filtri' || componentId === 'addolcitori') {
    for (const r of data.filtriRows || []) {
      if (r.componenteUbicazione || r.tipo || r.durezzaValle || r.deltaP) {
        sez8Measurements.push(
          `${r.componenteUbicazione || 'Impianto trattamento'} (tipo: ${r.tipo || 'filtro/addolcitore'}): stato ${r.statoElemento || 'n.d.'}, Δp ${r.deltaP || 'n.d.'} bar, durezza a valle ${r.durezzaValle || 'n.d.'} °f, doc. ${r.manutenzioneDocumentata || 'n.d.'}${r.noteAddolcitore ? ' (' + r.noteAddolcitore + ')' : ''}`
        );
      }
    }
  }

  if (componentId === 'flussaggi' || componentId === 'rami_morti') {
    for (const r of data.ramiMortiRows || []) {
      if (r.ubicazione || r.condizione) {
        sez8Measurements.push(
          `Tratto ${r.ubicazione || 'n.d.'} su linea ${r.linea || 'n.d.'}: condizione "${r.condizione || 'n.d.'}", intercettabile a monte: ${r.intercettabileMonte || 'n.d.'}`
        );
      }
    }
  }

  if (componentId === 'accumuli_acs' || componentId === 'temperature') {
    if (componentId === 'accumuli_acs') {
      sez8Measurements.push(
        `Dati tecnici Sez. 3.2: accumuli ACS ${formatFourStateLabel(data.hotWater.bollitoriAccumuloPresenti)}, n. bollitori ${data.hotWater.numeroBollitori || 'non indicato'}, capacità totale ${data.hotWater.capacitaTotale || 'non indicata'} L, isolamento termico ${formatFourStateLabel(data.hotWater.bollitoriIsolati)}, collegamento ${formatFourStateLabel(data.hotWater.collegamentoBollitori)}, disinfezione semestrale ${formatFourStateLabel(data.hotWater.disinfezioneSemestraleBollitori)}`
      );
    }
    for (const r of data.temperatureRows || []) {
      if (r.puntoControllo || r.tempAcs || r.tempAfs) {
        sez8Measurements.push(
          `Punto ${r.puntoControllo || 'n.d.'}: T ACS = ${r.tempAcs || '—'} °C, T AFS = ${r.tempAfs || '—'} °C (scorrimento: ${r.tempoScorrimento || '—'}, ora: ${r.oraRilievo || '—'})`
        );
      }
    }
  }

  if (componentId === 'ricircolo_acs' || componentId === 'temperature') {
    if (data.ricircoloNonPresente) {
      sez8Measurements.push('Rete di ricircolo ACS dichiarata NON PRESENTE nella struttura.');
    } else {
      for (const r of data.ricircoloRows || []) {
        if (r.colonnaMontante || r.tempMandata || r.tempRitorno) {
          sez8Measurements.push(
            `Colonna ${r.colonnaMontante || 'n.d.'}: T mandata ${r.tempMandata || '—'} °C, T ritorno ${r.tempRitorno || '—'} °C, ΔT ${r.deltaMandataRitorno || '—'} °C (${r.esito || 'non verificato'})`
          );
        }
      }
      if (data.ricircoloFooter.portataComplessiva || data.ricircoloFooter.pompaRicircolo) {
        sez8Measurements.push(
          `Collettore ricircolo: portata complessiva ${data.ricircoloFooter.portataComplessiva || 'n.d.'} l/min, pompa ${data.ricircoloFooter.pompaRicircolo || 'non verificata'}, valvole bilanciamento ${data.ricircoloFooter.valvoleBilanciamento || 'non verificate'}`
        );
      }
    }
  }

  if (componentId === 'scambiatori') {
    sez8Measurements.push(
      `Produzione ACS Sez. 3.2: generatori censiti = ${data.hotWater.compartiGeneratori.map((g) => `${g.compartoEdificio || 'Comparto'}: ${g.generatore || 'non indicato'}`).join('; ') || 'non indicati'}`
    );
  }

  if (componentId === 'uta_umidificazione') {
    sez8Measurements.push(
      `Sez. 3.4 Impianti aeraulici: presenza UTA = ${formatFourStateLabel(data.aeraulic.presente, data.naMotivi?.['uta_presente'])}, n. UTA = ${data.aeraulic.numeroUta || 'non indicato'}, umidificazione ad acqua liquida = ${formatFourStateLabel(data.aeraulic.umidificazioneAcquaLiquida)}`
    );
  }

  if (componentId === 'torri_evaporative') {
    sez8Measurements.push(
      `Sez. 3.3 Torri evaporative: presenza = ${formatFourStateLabel(data.coolingTowers.presente, data.naMotivi?.['ct_presente'])}, n. torri = ${data.coolingTowers.numeroTorri || 'non indicato'}, esercizio = ${formatFourStateLabel(data.coolingTowers.esercizio)}, catasto regionale = ${formatFourStateLabel(data.coolingTowers.catastoRegionale)}`
    );
  }

  for (const r of data.altreMisureRows || []) {
    if (r.valoreRilevato && r.valoreRilevato.trim() !== '') {
      sez8Measurements.push(`${r.grandezza}: ${r.valoreRilevato} (${r.puntoNote || ''})`);
    }
  }

  const frSiCount = compDef.frCodes.filter((c) => data.frAnswers[c]?.risposta === 'SI').length;
  const frUnverifiedCount = compDef.frCodes.filter((c) => isUnverifiedState(data.frAnswers[c]?.risposta)).length;
  const sez7UnverifiedCount = sez7Codes.filter((cod) => isUnverifiedState(data.sez7Answers[cod]?.risposta)).length;
  const hasAnyPositiveEvidence = sez7SiItems.length > 0 || frSiCount > 0 || sez8Measurements.length > 0;

  // Determine suggestedEsito
  let suggestedEsito: ComponentStatoDiFattoContext['suggestedEsito'] = 'rilevato';
  if (
    componentId === 'torri_evaporative' &&
    (data.coolingTowers.presente === 'NO' || data.coolingTowers.presente === 'NA')
  ) {
    suggestedEsito = 'non_presente';
  } else if (
    componentId === 'uta_umidificazione' &&
    (data.aeraulic.presente === 'NO' || data.aeraulic.presente === 'NA')
  ) {
    suggestedEsito = 'non_presente';
  } else if (componentId === 'ricircolo_acs' && data.ricircoloNonPresente) {
    suggestedEsito = 'non_presente';
  } else if (sez7NoItems.length > 0 || frNoItems.length > 0) {
    suggestedEsito = 'rilevato_parte';
  } else if (!hasAnyPositiveEvidence) {
    suggestedEsito = 'non_verificato';
  } else if (sez7UnverifiedCount > 0 || frUnverifiedCount > 0) {
    suggestedEsito = 'rilevato_parte';
  }

  // Build formal deterministic paragraph for § 8.1 of the VRACU
  const parts: string[] = [];
  if (suggestedEsito === 'non_presente') {
    parts.push(
      `In sede di sopralluogo tecnico si accerta che il componente "${compDef.title}" non è presente o non è applicabile nell'impianto idrico/aeraulico a servizio della struttura (fattori correlati ${compDef.fattoriFrCorrelati} impostati a N.A.).`
    );
  } else if (suggestedEsito === 'non_verificato') {
    parts.push(
      `Componente "${compDef.title}" allo stato NON VERIFICATO: non risultano ancora registrate evidenze ispettive (Sez. 7), fattori di rischio (Sez. 5) o misure strumentali (Sez. 8) sufficienti a formulare un giudizio di conformità o non conformità.`
    );
  } else {
    if (sez7NoItems.length === 0 && frNoItems.length === 0) {
      if (sez7UnverifiedCount > 0 || frUnverifiedCount > 0) {
        parts.push(
          `In sede di ispezione parziale sul componente "${compDef.title}", le voci finora verificate risultano conformi, mentre restano ${sez7UnverifiedCount} voci ispettive (Sez. 7) e ${frUnverifiedCount} fattori di rischio (Sez. 5) ancora da verificare.`
        );
      } else {
        parts.push(
          `In sede di ispezione visiva, verifica documentale e rilievo strumentale per il componente "${compDef.title}", tutte le voci verificate risultano allineate ai requisiti tecnici e normativi (D.Lgs. 18/2023 e Linee Guida 7 maggio 2015).`
        );
      }
    } else {
      parts.push(
        `L'ispezione tecnica e le misure eseguite sul componente "${compDef.title}" hanno evidenziato scostamenti rispetto allo stato corretto di riferimento (${compDef.fattoriFrCorrelati}).`
      );
    }

    if (sez7NoItems.length > 0) {
      const noDetails = sez7NoItems
        .map((item) => `[${item.cod}] ${item.domanda} -> NO (${item.rilievo})`)
        .join('; ');
      parts.push(`Non conformità ispettive rilevate (Sez. 7): ${noDetails}.`);
    }

    if (sez8Measurements.length > 0) {
      parts.push(`Valori strumentali e riscontri di campo (Sez. 8): ${sez8Measurements.join('; ')}.`);
    }

    if (frNoItems.length > 0) {
      const frDetails = frNoItems
        .map((f) => `${f.code} = NO (${f.note})`)
        .join('; ');
      parts.push(
        `Impatto sui Fattori di Rischio Allegato 12 (Sez. 5): ${frDetails}. Si prescrive l'adeguamento correttivo e il monitoraggio nel Piano di Autocontrollo.`
      );
    }
  }

  return {
    componentId,
    componentTitle: compDef.title,
    statoCorretto: compDef.statoCorretto,
    suggestedEsito,
    sez7NoItems,
    sez7SiItems,
    sez8Measurements,
    frNoItems,
    deterministicParagraph: parts.join(' ')
  };
}

export function buildCapitolo5DeterministicText(data: VracuChecklistData): string {
  const g = data.general;
  const s = data.structure;
  const cw = data.coldWater;
  const hw = data.hotWater;
  const ct = data.coolingTowers;
  const uta = data.aeraulic;

  const matsCw: string[] = [];
  if (cw.materialeCondutture.acciaioZincato) matsCw.push('acciaio zincato');
  if (cw.materialeCondutture.rame) matsCw.push('rame');
  if (cw.materialeCondutture.multistrato) matsCw.push('multistrato');
  if (cw.materialeCondutture.pePpr) matsCw.push('PE/PP-R');
  if (cw.materialeCondutture.altro && cw.materialeCondutture.altroSpecificare) matsCw.push(cw.materialeCondutture.altroSpecificare);

  const matsHw: string[] = [];
  if (hw.materialeCondutture.acciaioZincato) matsHw.push('acciaio zincato');
  if (hw.materialeCondutture.rame) matsHw.push('rame');
  if (hw.materialeCondutture.multistrato) matsHw.push('multistrato');
  if (hw.materialeCondutture.pePpr) matsHw.push('PE/PP-R');
  if (hw.materialeCondutture.altro && hw.materialeCondutture.altroSpecificare) matsHw.push(hw.materialeCondutture.altroSpecificare);

  const serbatoiCwText =
    cw.serbatoiRaccolta === 'NO'
      ? 'assenti (distribuzione diretta)'
      : cw.serbatoiRaccolta === 'NA'
      ? formatFourStateLabel('NA', data.naMotivi?.['cw_serbatoiRaccolta'])
      : isUnverifiedState(cw.serbatoiRaccolta)
      ? 'non ancora verificati'
      : `${cw.serbatoiRaccolta} (n. serbatoi: ${cw.numeroSerbatoi || 'non indicato'}, capacità totale: ${cw.capacitaTotale || 'non indicata'} L, pulizia annuale: ${formatFourStateLabel(cw.puliziaAnnuale)})`;

  const ctText =
    ct.presente === 'SI'
      ? `presenti (n. ${ct.numeroTorri || 'non indicato'}, esercizio ${formatFourStateLabel(ct.esercizio)})`
      : ct.presente === 'NO'
      ? 'non presenti (verificato assente)'
      : ct.presente === 'NA'
      ? formatFourStateLabel('NA', data.naMotivi?.['ct_presente'])
      : 'presenza non ancora verificata';

  const utaText =
    uta.presente === 'SI'
      ? `presenti (n. ${uta.numeroUta || 'non indicato'} UTA, umidificazione ad acqua liquida: ${formatFourStateLabel(uta.umidificazioneAcquaLiquida)})`
      : uta.presente === 'NO'
      ? 'non presenti (verificato assente)'
      : uta.presente === 'NA'
      ? formatFourStateLabel('NA', data.naMotivi?.['uta_presente'])
      : 'presenza non ancora verificata';

  const paragraphs: string[] = [
    `CAPITOLO 5 — DESCRIZIONE TECNICA DEGLI IMPIANTI IDRICI E AERAULICI (${g.denominazione || 'Struttura in esame'})`,
    `5.1 Approvvigionamento e Rete di Acqua Fredda Sanitaria (AFS): L'approvvigionamento idrico avviene tramite ${cw.fonte || g.circuitoValutazione || 'fonte non ancora verificata'}. Le condutture di distribuzione interna AFS sono realizzate in ${matsCw.join(', ') || 'materiale non ancora rilevato'} (epoca di costruzione: ${formatFourStateLabel(cw.epocaCostruzioneEdificio)}; presenza piombo: ${formatLeadPipeLabel(cw.presenzaTubazioniPiombo, data.naMotivi?.['cw_piombo'])}). Serbatoi di stoccaggio AFS: ${serbatoiCwText}.`,
    `5.2 Produzione, Accumulo e Distribuzione Acqua Calda Sanitaria (ACS): La rete ACS utilizza tubazioni in ${matsHw.join(', ') || 'materiale non ancora rilevato'}. Accumuli/bollitori: ${formatFourStateLabel(hw.bollitoriAccumuloPresenti, data.naMotivi?.['hw_bollitoriAccumuloPresenti'])} (n. ${hw.numeroBollitori || 'non indicato'}, capacità complessiva: ${hw.capacitaTotale || 'non indicata'} L; isolamento termico: ${formatFourStateLabel(hw.bollitoriIsolati)}; collegamento: ${formatFourStateLabel(hw.collegamentoBollitori)}; disinfezione semestrale: ${formatFourStateLabel(hw.disinfezioneSemestraleBollitori)}). La rete di ricircolo ACS risulta ${data.ricircoloNonPresente ? 'non presente' : `${formatFourStateLabel(hw.reteRicircoloPresente, data.naMotivi?.['hw_reteRicircoloPresente'])} (pompa: ${data.ricircoloFooter.pompaRicircolo || 'non verificata'}, valvole bilanciamento: ${data.ricircoloFooter.valvoleBilanciamento || 'non verificate'})`}.`,
    `5.3 Trattamento Acqua, Torri Evaporative e Impianti Aeraulici: Sistema di disinfezione in continuo: ${formatFourStateLabel(s.sistemaDisinfezione, data.naMotivi?.['sistemaDisinfezione'])} (dosaggio: ${formatFourStateLabel(s.dosaggioDisinfezione)}). Torri evaporative / condensatori: ${ctText}. Impianti aeraulici (UTA): ${utaText}.`
  ];

  return paragraphs.join('\n\n');
}

export function createBlankResetChecklistData(): VracuChecklistData {
  const blank = createInitialChecklistData();
  blank.general.dataSopralluogo = '';
  blank.structure.tabellaRiferimento = '';
  blank.disinfectionKinetics = calculateDisinfectionKinetics({
    agenteDisinfettante: '',
    concentrazioneResiduo: 0,
    tempoContattoMinuti: 0,
    phRilevato: 7.0,
    temperaturaAcqua: 20,
    includiNelReport: false
  });
  blank.tmvAudit = createDefaultTmvAuditData();
  blank.istisanAssessment = calculateIstisanRisk(blank);
  return blank;
}

export function collectUncompiledFields(data: VracuChecklistData): UncompiledFieldItem[] {
  const items: UncompiledFieldItem[] = [];
  const g = data.general;
  const s = data.structure;
  const cw = data.coldWater;
  const hw = data.hotWater;
  const ct = data.coolingTowers;
  const uta = data.aeraulic;
  const isEmpty = (v: string | undefined | null): boolean => !v || v.trim() === '';

  // =========================================================================
  // 1. ANAGRAFICA OBBLIGATORIA (Sez. 1, GIDI, Sez. 2 Classificazione)
  // =========================================================================
  if (isEmpty(g.denominazione)) {
    items.push({
      id: 'anag-denominazione',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Dati Generali',
      fieldLabel: 'Denominazione struttura *',
      detail: 'Inserire il nome identificativo della struttura ispezionata.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'field-general-denominazione'
    });
  }
  if (isEmpty(g.indirizzoCompleto)) {
    items.push({
      id: 'anag-indirizzo',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Dati Generali',
      fieldLabel: 'Indirizzo completo *',
      detail: 'Indirizzo, CAP, Comune e Provincia mancanti.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'field-general-indirizzo'
    });
  }
  if (isEmpty(g.committente)) {
    items.push({
      id: 'anag-committente',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Dati Generali',
      fieldLabel: 'Committente (ragione sociale) *',
      detail: 'Ragione sociale o ente committente non compilata.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'field-general-committente'
    });
  }
  if (isEmpty(g.referente)) {
    items.push({
      id: 'anag-referente',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Dati Generali',
      fieldLabel: 'Referente in sito e recapito',
      detail: 'Referente aziendale in sito non specificato.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'field-general-referente'
    });
  }
  if (isEmpty(g.tecnico)) {
    items.push({
      id: 'anag-tecnico',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Dati Generali',
      fieldLabel: 'Tecnico incaricato *',
      detail: 'Nominativo del tecnico valutatore mancante.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'field-general-tecnico'
    });
  }
  if (isEmpty(g.dataSopralluogo)) {
    items.push({
      id: 'anag-data-sopralluogo',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Dati Generali',
      fieldLabel: 'Data del sopralluogo',
      detail: 'Data effettiva di esecuzione del sopralluogo non inserita.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'field-general-data'
    });
  }
  if (isEmpty(g.circuitoValutazione)) {
    items.push({
      id: 'anag-circuito',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Dati Generali',
      fieldLabel: 'Circuito oggetto di valutazione',
      detail: 'Selezionare Acquedotto, Pozzo o Misto.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'field-general-circuito'
    });
  }
  if (isEmpty(g.gidi?.denominazioneReferente)) {
    items.push({
      id: 'anag-gidi-nome',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Nomina GIDI',
      fieldLabel: 'Nominativo GIDI (D.Lgs. 18/2023)',
      detail: 'Gestore della Distribuzione Idrica Interna non indicato.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'sec-1-gidi'
    });
  }
  if (isEmpty(g.gidi?.recapito)) {
    items.push({
      id: 'anag-gidi-recapito',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Nomina GIDI',
      fieldLabel: 'Recapito / Telefono GIDI',
      detail: 'Recapito di contatto del GIDI non compilato.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'sec-1-gidi'
    });
  }
  if (isEmpty(g.gidi?.ruoloNomina)) {
    items.push({
      id: 'anag-gidi-ruolo',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 1 · Nomina GIDI',
      fieldLabel: 'Ruolo formale GIDI',
      detail: 'Qualifica del GIDI non selezionata.',
      step: 1,
      sectionId: 'sec-1',
      targetId: 'sec-1-gidi'
    });
  }
  if (isEmpty(s.tipologia)) {
    items.push({
      id: 'anag-tipologia',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 2 · Identificazione',
      fieldLabel: 'Tipologia di struttura',
      detail: 'Selezionare la tipologia di struttura (Collettivo, Nosocomiale, Recettivo, ecc.).',
      step: 1,
      sectionId: 'sec-2',
      targetId: 'field-structure-tipologia'
    });
  }
  if (isEmpty(s.classePriorita)) {
    items.push({
      id: 'anag-classe-priorita',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 2 · Identificazione',
      fieldLabel: 'Classe di priorità (Allegato VIII)',
      detail: 'Classe di priorità edificio (A-E) non selezionata.',
      step: 1,
      sectionId: 'sec-2',
      targetId: 'field-structure-priorita'
    });
  }
  if (isEmpty(s.tabellaRiferimento)) {
    items.push({
      id: 'anag-tabella-riferimento',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 2 · Identificazione',
      fieldLabel: 'Tabella parametri di riferimento',
      detail: 'Selezionare la tabella normativa (Tab. 6, 7, 8, 11 o Limite 100 UFC/L).',
      step: 1,
      sectionId: 'sec-2',
      targetId: 'field-structure-tabella'
    });
  }

  // =========================================================================
  // 2. VOCI IN STATO "NON VERIFICATO"
  // =========================================================================
  const pushUnverified = (
    id: string,
    sectionLabel: string,
    fieldLabel: string,
    detail: string,
    step: number,
    sectionId: string,
    targetId?: string
  ): void => {
    items.push({
      id,
      category: 'non_verificato',
      categoryLabel: 'Non verificato',
      sectionLabel,
      fieldLabel,
      detail,
      step,
      sectionId,
      targetId
    });
  };

  if (isUnverifiedState(g.fotoEseguita)) {
    pushUnverified(
      'nv-sez1-foto',
      'Sez. 1 · Dati Generali',
      'Documentazione fotografica eseguita',
      'Stato in "Non verificato": specificare Sì, No o N.A.',
      1,
      'sec-1',
      'field-general-foto'
    );
  }

  // Sez. 2
  const sez2Checks: { cond: boolean; id: string; label: string; targetId: string }[] = [
    { cond: isUnverifiedState(s.repartiCriticiPartoAcqua), id: 'nv-sez2-reparti', label: 'Reparti critici / parto in acqua', targetId: 'field-structure-reparti' },
    { cond: isUnverifiedState(s.remfa?.conformitaDm174), id: 'nv-sez2-remfa-dm174', label: 'Conformità materiali ReMaF (D.M. 174/2004)', targetId: 'field-structure-remfa' },
    { cond: isUnverifiedState(s.remfa?.archiviazione5Anni), id: 'nv-sez2-remfa-5anni', label: 'Archiviazione 5 anni schede ReMaF', targetId: 'field-structure-remfa' },
    { cond: isUnverifiedState(s.localiSanitariInImmobile), id: 'nv-sez2-locali-sanitari', label: 'Locali sanitari interni all\'immobile', targetId: 'field-structure-locali-sanitari' },
    { cond: isUnverifiedState(s.periodoEsercizio), id: 'nv-sez2-esercizio', label: 'Periodo di esercizio della struttura', targetId: 'field-structure-esercizio' },
    { cond: isUnverifiedState(s.valutazioneEffettuata), id: 'nv-sez2-valutazione', label: 'Valutazione del rischio già effettuata', targetId: 'field-structure-valutazione' },
    { cond: isUnverifiedState(s.pianoGestione), id: 'nv-sez2-piano', label: 'Piano di gestione del rischio implementato', targetId: 'field-structure-piano' },
    { cond: isUnverifiedState(s.campionamentiEffettuati), id: 'nv-sez2-campionamenti', label: 'Campionamenti microbiologici già effettuati', targetId: 'field-structure-campionamenti' },
    { cond: isUnverifiedState(s.registroIgiene), id: 'nv-sez2-registro', label: 'Registro d\'igiene / manutenzione presente', targetId: 'field-structure-registro' },
    { cond: isUnverifiedState(s.localiPrioritari), id: 'nv-sez2-locali-prioritari', label: 'Presenza di locali prioritari', targetId: 'field-structure-locali-prioritari' },
    { cond: isUnverifiedState(s.utenzaFragile), id: 'nv-sez2-utenza-fragile', label: 'Presenza di utenza fragile', targetId: 'field-structure-utenza-fragile' },
    { cond: isUnverifiedState(s.sistemaDisinfezione), id: 'nv-sez2-disinfezione', label: 'Sistema di disinfezione dell\'acqua', targetId: 'field-structure-disinfezione' }
  ];
  for (const c of sez2Checks) {
    if (c.cond) {
      pushUnverified(c.id, 'Sez. 2 · Identificazione', c.label, 'Voce ancora in stato "Non verificato".', 1, 'sec-2', c.targetId);
    }
  }
  if (s.sistemaDisinfezione === 'SI') {
    if (isUnverifiedState(s.schedaSicurezzaDisponibile)) {
      pushUnverified('nv-sez2-sds', 'Sez. 2 · Identificazione', 'Scheda di sicurezza disinfettante', 'Disinfezione presente: verificare disponibilità SDS.', 1, 'sec-2', 'field-structure-disinfezione');
    }
    if (isUnverifiedState(s.dosaggioDisinfezione)) {
      pushUnverified('nv-sez2-dosaggio', 'Sez. 2 · Identificazione', 'Modalità dosaggio disinfettante', 'Indicare se automatico, manuale o N.A.', 1, 'sec-2', 'field-structure-disinfezione');
    }
    if (isUnverifiedState(s.controlloAutomaticoDisinfezione)) {
      pushUnverified('nv-sez2-ctrl-auto', 'Sez. 2 · Identificazione', 'Controllo automatico in continuo', 'Verificare presenza controllo automatico.', 1, 'sec-2', 'field-structure-disinfezione');
    }
  }

  // Sez. 3 (AFS, ACS, Torri, UTA)
  const sez3Checks: { cond: boolean; id: string; label: string; targetId: string }[] = [
    { cond: isUnverifiedState(cw.epocaCostruzioneEdificio), id: 'nv-sez3-cw-epoca', label: 'AFS: Epoca di costruzione edificio', targetId: 'field-cw-piombo' },
    { cond: isUnverifiedState(cw.presenzaTubazioniPiombo), id: 'nv-sez3-cw-piombo', label: 'AFS: Presenza tubazioni in piombo', targetId: 'field-cw-piombo' },
    { cond: isUnverifiedState(cw.serbatoiRaccolta), id: 'nv-sez3-cw-serbatoi', label: 'AFS: Serbatoi di raccolta', targetId: 'field-cw-serbatoi' },
    { cond: isUnverifiedState(cw.puliziaAnnuale), id: 'nv-sez3-cw-pulizia', label: 'AFS: Pulizia annuale serbatoi', targetId: 'field-cw-serbatoi' },
    { cond: isUnverifiedState(cw.modifiche12Mesi), id: 'nv-sez3-cw-modifiche', label: 'AFS: Modifiche negli ultimi 12 mesi', targetId: 'field-cw-modifiche' },
    { cond: isUnverifiedState(hw.epocaCostruzioneEdificio), id: 'nv-sez3-hw-epoca', label: 'ACS: Epoca di costruzione edificio', targetId: 'field-hw-piombo' },
    { cond: isUnverifiedState(hw.presenzaTubazioniPiombo), id: 'nv-sez3-hw-piombo', label: 'ACS: Presenza tubazioni in piombo', targetId: 'field-hw-piombo' },
    { cond: isUnverifiedState(hw.modalitaProduzione), id: 'nv-sez3-hw-produzione', label: 'ACS: Modalità di produzione', targetId: 'field-hw-produzione' },
    { cond: isUnverifiedState(hw.terminaliPriviACS), id: 'nv-sez3-hw-terminali', label: 'ACS: Terminali privi di acqua calda', targetId: 'field-hw-produzione' },
    { cond: isUnverifiedState(hw.bollitoriAccumuloPresenti), id: 'nv-sez3-hw-bollitori', label: 'ACS: Presenza bollitori / accumuli', targetId: 'field-hw-bollitori' },
    { cond: isUnverifiedState(hw.reteRicircoloPresente), id: 'nv-sez3-hw-ricircolo', label: 'ACS: Presenza rete di ricircolo', targetId: 'field-hw-ricircolo' },
    { cond: isUnverifiedState(hw.disinfezioneSemestraleBollitori), id: 'nv-sez3-hw-disinf', label: 'ACS: Disinfezione semestrale bollitori', targetId: 'field-hw-modifiche' },
    { cond: isUnverifiedState(hw.modifiche12Mesi), id: 'nv-sez3-hw-modifiche', label: 'ACS: Modifiche negli ultimi 12 mesi', targetId: 'field-hw-modifiche' },
    { cond: isUnverifiedState(ct.presente), id: 'nv-sez3-ct-presente', label: '3.3 Torri evaporative / condensatori (presenza)', targetId: 'field-ct-presente' },
    { cond: isUnverifiedState(uta.presente), id: 'nv-sez3-uta-presente', label: '3.4 Impianti aeraulici UTA (presenza)', targetId: 'field-uta-presente' }
  ];
  for (const c of sez3Checks) {
    if (c.cond) {
      pushUnverified(c.id, 'Sez. 3 · Dati Impianti', c.label, 'Campo in stato "Non verificato".', 2, 'sec-3', c.targetId);
    }
  }
  if (hw.bollitoriAccumuloPresenti === 'SI') {
    if (isUnverifiedState(hw.bollitoriIsolati)) {
      pushUnverified('nv-sez3-hw-bollitori-isolati', 'Sez. 3 · Dati Impianti', 'ACS: Isolamento termico bollitori', 'Stato in "Non verificato".', 2, 'sec-3', 'field-hw-bollitori');
    }
    if (isUnverifiedState(hw.collegamentoBollitori)) {
      pushUnverified('nv-sez3-hw-bollitori-coll', 'Sez. 3 · Dati Impianti', 'ACS: Collegamento bollitori (serie/parallelo)', 'Stato in "Non verificato".', 2, 'sec-3', 'field-hw-bollitori');
    }
  }
  if (hw.reteRicircoloPresente === 'SI' && isUnverifiedState(hw.ricircoloInFunzione)) {
    pushUnverified('nv-sez3-hw-ricircolo-funz', 'Sez. 3 · Dati Impianti', 'ACS: Ricircolo in funzione', 'Stato in "Non verificato".', 2, 'sec-3', 'field-hw-ricircolo');
  }
  if (ct.presente === 'SI') {
    if (isUnverifiedState(ct.esercizio)) {
      pushUnverified('nv-sez3-ct-esercizio', 'Sez. 3 · Dati Impianti', 'Torri evaporative: esercizio annuale/stagionale', 'Stato in "Non verificato".', 2, 'sec-3', 'field-ct-presente');
    }
    if (isUnverifiedState(ct.catastoRegionale)) {
      pushUnverified('nv-sez3-ct-catasto', 'Sez. 3 · Dati Impianti', 'Torri evaporative: catasto regionale', 'Stato in "Non verificato".', 2, 'sec-3', 'field-ct-presente');
    }
  }
  if (uta.presente === 'SI' && isUnverifiedState(uta.umidificazioneAcquaLiquida)) {
    pushUnverified('nv-sez3-uta-umid', 'Sez. 3 · Dati Impianti', 'UTA: umidificazione ad acqua liquida', 'Stato in "Non verificato".', 2, 'sec-3', 'field-uta-presente');
  }

  // Barra Presenza Altri Impianti (Sez. 5 / Quick Plant Bar)
  const otherPlantMeta: { key: keyof VracuChecklistData['otherPlantsPresence']; label: string }[] = [
    { key: 'riuniti', label: 'Riuniti odontoiatrici' },
    { key: 'piscine', label: 'Piscine' },
    { key: 'vasche', label: 'Vasche idromassaggio' },
    { key: 'irrigazione', label: 'Impianto irrigazione' },
    { key: 'fontane', label: 'Fontane decorative' }
  ];
  for (const op of otherPlantMeta) {
    if (isUnverifiedState(data.otherPlantsPresence?.[op.key])) {
      pushUnverified(
        `nv-plant-${op.key}`,
        'Presenza Impianti in Sito',
        `${op.label}: presenza non verificata`,
        'Selezionare Sì, No o N.A. nella barra Presenza Impianti.',
        2,
        'sec-3',
        'quick-plant-bar'
      );
    }
  }

  // Sez. 5 Fattori di Rischio FR (salta gli impianti non presenti o ancora con presenza non verificata)
  for (const plant of VRACU_SCHEMA.section5) {
    const isTorriSkipped = plant.id === 'FR_TC' && ct.presente !== 'SI';
    const isAerauliciSkipped = plant.id === 'FR_IA' && uta.presente !== 'SI';
    if (isTorriSkipped || isAerauliciSkipped) continue;

    for (const factor of plant.factors) {
      const skipOther =
        (factor.code === 'FR.RO' && data.otherPlantsPresence?.riuniti !== 'presente') ||
        (factor.code === 'FR.PI' && data.otherPlantsPresence?.piscine !== 'presente') ||
        (factor.code === 'FR.VI' && data.otherPlantsPresence?.vasche !== 'presente') ||
        (factor.code === 'FR.IR' && data.otherPlantsPresence?.irrigazione !== 'presente') ||
        (factor.code === 'FR.FO' && data.otherPlantsPresence?.fontane !== 'presente');
      if (skipOther) continue;

      const ans = data.frAnswers?.[factor.code]?.risposta;
      if (isUnverifiedState(ans)) {
        pushUnverified(
          `nv-${factor.code}`,
          'Sez. 5 · Fattori di Rischio',
          `${factor.code} — ${plant.shortTitle}`,
          factor.label,
          3,
          'sec-5',
          `fr-${factor.code}`
        );
      }
    }
  }

  // Sez. 7 Rilievi per Componente (67 voci)
  for (const item of VRACU_SCHEMA.section7) {
    const ans = data.sez7Answers?.[item.cod]?.risposta;
    if (isUnverifiedState(ans)) {
      pushUnverified(
        `nv-sez7-${item.cod}`,
        `Sez. 7 · Gruppo ${item.sectionLetter}`,
        `${item.cod} — ${item.sectionTitle}`,
        item.domanda,
        2,
        'sec-7',
        `sez7-${item.cod}`
      );
    }
  }

  // Sez. 9 Stato Corretto e di Fatto (13 componenti)
  for (const comp of VRACU_SCHEMA.section9) {
    const state = data.sez9Components?.[comp.id];
    if (!state || isUnverifiedState(state.esito)) {
      pushUnverified(
        `nv-sez9-${comp.id}`,
        'Sez. 9 · Stato di Fatto',
        comp.title,
        'Esito verifica ancora in stato "Non verificato".',
        4,
        'sec-9',
        `sez9-${comp.id}`
      );
    }
  }

  // Sez. 8-ter Check-list TMV e Miscelatori
  if (data.tmvAudit) {
    if (isUnverifiedState(data.tmvAudit.presente)) {
      pushUnverified(
        'nv-tmv-presente',
        'Sez. 8-ter · TMV e Miscelatori',
        'Presenza valvole termostatiche (TMV)',
        'Stato presenza TMV/miscelatori in "Non verificato": specificare Sì, No o N.A.',
        4,
        'sec-tmv',
        'sec-tmv'
      );
    } else if (data.tmvAudit.presente === 'SI') {
      for (const item of VRACU_SCHEMA.tmvChecklist) {
        const st = data.tmvAudit.checklist?.[item.id];
        if (!st || isUnverifiedState(st.risposta)) {
          pushUnverified(
            `nv-tmv-${item.id}`,
            'Sez. 8-ter · TMV e Miscelatori',
            `${item.code} — ${item.title}`,
            'Voce check-list manutenzione TMV ancora in stato "Non verificato".',
            4,
            'sec-tmv',
            `tmv-item-${item.id}`
          );
        }
      }
    }
  }

  // =========================================================================
  // 3. FIRME MANCANTI (Sez. 10)
  // =========================================================================
  const f = data.firme;
  if (isEmpty(f?.tecnicoNome)) {
    items.push({
      id: 'firme-tecnico-nome',
      category: 'firme',
      categoryLabel: 'Firme mancanti',
      sectionLabel: 'Sez. 10 · Sottoscrizioni',
      fieldLabel: 'Nome e cognome Tecnico incaricato',
      detail: 'Nominativo del tecnico nella sezione firme mancante.',
      step: 5,
      sectionId: 'sec-10',
      targetId: 'field-firme-tecnico'
    });
  }
  if (isEmpty(f?.tecnicoData)) {
    items.push({
      id: 'firme-tecnico-data',
      category: 'firme',
      categoryLabel: 'Firme mancanti',
      sectionLabel: 'Sez. 10 · Sottoscrizioni',
      fieldLabel: 'Data firma Tecnico incaricato',
      detail: 'Data di sottoscrizione del tecnico non compilata.',
      step: 5,
      sectionId: 'sec-10',
      targetId: 'field-firme-tecnico'
    });
  }
  if (isEmpty(f?.tecnicoFirmaDataUrl)) {
    items.push({
      id: 'firme-tecnico-canvas',
      category: 'firme',
      categoryLabel: 'Firme mancanti',
      sectionLabel: 'Sez. 10 · Sottoscrizioni',
      fieldLabel: 'Firma digitale Tecnico incaricato',
      detail: 'Riquadro firma autografa digitale del tecnico ancora vuoto.',
      step: 5,
      sectionId: 'sec-10',
      targetId: 'field-firme-tecnico'
    });
  }
  if (isEmpty(f?.referenteNome)) {
    items.push({
      id: 'firme-referente-nome',
      category: 'firme',
      categoryLabel: 'Firme mancanti',
      sectionLabel: 'Sez. 10 · Sottoscrizioni',
      fieldLabel: 'Nome e cognome Referente in sito',
      detail: 'Nominativo del referente della struttura per presa d\'atto mancante.',
      step: 5,
      sectionId: 'sec-10',
      targetId: 'field-firme-referente'
    });
  }
  if (isEmpty(f?.referenteData)) {
    items.push({
      id: 'firme-referente-data',
      category: 'firme',
      categoryLabel: 'Firme mancanti',
      sectionLabel: 'Sez. 10 · Sottoscrizioni',
      fieldLabel: 'Data firma Referente in sito',
      detail: 'Data di presa d\'atto del referente non compilata.',
      step: 5,
      sectionId: 'sec-10',
      targetId: 'field-firme-referente'
    });
  }
  if (isEmpty(f?.referenteFirmaDataUrl)) {
    items.push({
      id: 'firme-referente-canvas',
      category: 'firme',
      categoryLabel: 'Firme mancanti',
      sectionLabel: 'Sez. 10 · Sottoscrizioni',
      fieldLabel: 'Firma digitale Referente in sito',
      detail: 'Riquadro firma digitale del referente ancora vuoto.',
      step: 5,
      sectionId: 'sec-10',
      targetId: 'field-firme-referente'
    });
  }

  return items;
}

export function getRecommendedCorrectiveActionIds(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): string[] {
  const t = sanitizeAlertThresholds(thresholds);
  const recommended = new Set<string>();
  const fr = data.frAnswers || {};
  const s7 = data.sez7Answers || {};
  const s = data.structure;

  // AFS
  if (fr['FR.AF.1']?.risposta === 'NO' || s7['A9']?.risposta === 'NO' || s7['A10']?.risposta === 'NO') {
    recommended.add('AC-AFS-01');
  }
  if (
    fr['FR.AF.2']?.risposta === 'NO' ||
    (data.ramiMortiRows || []).some((r) => r.condizione === 'ramo_morto' && r.linea === 'AFS' && r.ubicazione.trim() !== '')
  ) {
    recommended.add('AC-AFS-02');
  }
  const hasHighAfsTemp = (data.temperatureRows || []).some((r) => {
    const tAfs = parseFloat((r.tempAfs || '').replace(',', '.'));
    return !Number.isNaN(tAfs) && tAfs > t.afsMaxC;
  });
  if (fr['FR.AF.4']?.risposta === 'NO' || fr['FR.AF.5']?.risposta === 'NO' || fr['FR.AF.6']?.risposta === 'NO' || hasHighAfsTemp) {
    recommended.add('AC-AFS-03');
  }
  if (s7['A11']?.risposta === 'NO') {
    recommended.add('AC-AFS-04');
  }

  // ACS
  if (fr['FR.AC.1']?.risposta === 'NO' || fr['FR.AC.2']?.risposta === 'NO' || s7['B12']?.risposta === 'NO') {
    recommended.add('AC-ACS-01');
  }
  if (
    fr['FR.AC.3']?.risposta === 'NO' ||
    s7['B11']?.risposta === 'NO' ||
    (data.ramiMortiRows || []).some((r) => r.condizione === 'ramo_morto' && (!r.linea || r.linea === 'ACS') && r.ubicazione.trim() !== '')
  ) {
    recommended.add('AC-ACS-02');
  }
  const hasLowAcsTemp = (data.temperatureRows || []).some((r) => {
    const tAcs = parseFloat((r.tempAcs || '').replace(',', '.'));
    return !Number.isNaN(tAcs) && tAcs < t.acsErogazioneMinC;
  });
  if (fr['FR.AC.6']?.risposta === 'NO' || fr['FR.AC.7']?.risposta === 'NO' || s7['B5']?.risposta === 'NO' || s7['B6']?.risposta === 'NO' || hasLowAcsTemp) {
    recommended.add('AC-ACS-03');
  }
  const hasCritRecirc = !data.ricircoloNonPresente && (data.ricircoloRows || []).some((r) => {
    const tRit = parseFloat((r.tempRitorno || '').replace(',', '.'));
    if (!Number.isNaN(tRit)) {
      return tRit < t.acsRicircoloMinC;
    }
    return r.esito === 'CRITICO_LT_50';
  });
  if (s7['B7']?.risposta === 'NO' || s7['B8']?.risposta === 'NO' || hasCritRecirc || data.hotWater?.ricircoloInFunzione === 'NO') {
    recommended.add('AC-ACS-04');
  }

  // Terminali e flussaggi
  if (s7['D1']?.risposta === 'NO' || s7['D2']?.risposta === 'NO' || s7['D3']?.risposta === 'NO') {
    recommended.add('AC-TERM-01');
  }
  if (fr['FR.AF.3']?.risposta === 'NO' || fr['FR.AC.4']?.risposta === 'NO' || s7['D6']?.risposta === 'NO') {
    recommended.add('AC-TERM-02');
  }
  const defaultOrdLimit = formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);
  const legionellaRows = (data.legionellaRows || []).filter((r) => r.puntoPrelievo && r.puntoPrelievo.trim() !== '');
  const hasLegionellaPos = legionellaRows.some(
    (r) =>
      evaluateSampleConformity(r.valoreRilevato || '', r.limiteRiferimento || defaultOrdLimit, false, t) === 'superamento' ||
      r.esitoConformita === 'superamento'
  );
  if (hasLegionellaPos && (s.utenzaFragile === 'SI' || s.repartiCriticiPartoAcqua === 'SI' || s.classePriorita === 'CLASSE_A')) {
    recommended.add('AC-TERM-03');
  }

  // Disinfezione & trattamento
  if (s7['C1']?.risposta === 'NO' || s7['C2']?.risposta === 'NO' || s7['C4']?.risposta === 'NO') {
    recommended.add('AC-DIS-01');
  }
  if (
    s7['C7']?.risposta === 'NO' ||
    s7['C9']?.risposta === 'NO' ||
    (data.disinfectionKinetics?.includiNelReport && data.disinfectionKinetics?.condizioneInefficaciaRilevata)
  ) {
    recommended.add('AC-DIS-02');
  }
  const istisan = calculateIstisanRisk(data, t);
  if (hasLegionellaPos || istisan.livelloRischio === 'ALTO') {
    recommended.add('AC-DIS-03');
  }

  // Materiali & impianti speciali
  const cwLead = normalizeLeadPipeState(data.coldWater?.presenzaTubazioniPiombo);
  const hwLead = normalizeLeadPipeState(data.hotWater?.presenzaTubazioniPiombo);
  const leadExceeded = (data.leadRows || []).some(
    (r) =>
      r.esitoConformita === 'superamento' ||
      evaluateSampleConformity(r.valoreRilevatoUgL || '', r.limiteUgL || '10 µg/L', true) === 'superamento'
  );
  if (cwLead === 'accertata' || hwLead === 'accertata' || leadExceeded || s7['D9']?.risposta === 'NO') {
    recommended.add('AC-SPEC-01');
  }
  if (
    fr['FR.TC.1']?.risposta === 'NO' ||
    fr['FR.TC.2']?.risposta === 'NO' ||
    fr['FR.TC.3']?.risposta === 'NO' ||
    fr['FR.IA.1']?.risposta === 'NO' ||
    fr['FR.IA.2']?.risposta === 'NO'
  ) {
    recommended.add('AC-SPEC-02');
  }
  if (
    fr['FR.RO']?.risposta === 'NO' ||
    fr['FR.PI']?.risposta === 'NO' ||
    fr['FR.VI']?.risposta === 'NO' ||
    fr['FR.IR']?.risposta === 'NO' ||
    fr['FR.FO']?.risposta === 'NO'
  ) {
    recommended.add('AC-SPEC-03');
  }

  // Gestione, GIDI, analisi & ReMaF
  const hasAnySurveyInput = !!(
    data.general?.denominazione?.trim() ||
    s.tipologia ||
    s.classePriorita ||
    Object.values(fr).some((v) => !isUnverifiedState(v?.risposta))
  );
  if (
    s.pianoGestione === 'NO' ||
    s7['F1']?.risposta === 'NO' ||
    (hasAnySurveyInput && (!data.general?.gidi?.denominazioneReferente || data.general.gidi.denominazioneReferente.trim() === ''))
  ) {
    recommended.add('AC-GEST-01');
  }
  if (s.registroIgiene === 'NO' || s7['F2']?.risposta === 'NO' || s.remfa?.archiviazione5Anni === 'NO' || s.remfa?.conformitaDm174 === 'NO') {
    recommended.add('AC-GEST-02');
  }
  if (s.campionamentiEffettuati === 'NO' || s7['F5']?.risposta === 'NO' || hasLegionellaPos || leadExceeded) {
    recommended.add('AC-GEST-03');
  }

  // TMV & Miscelatori
  const tmvRecommended = evaluateTmvMaintenance(data, t).recommendedActionIds;
  for (const actId of tmvRecommended) {
    recommended.add(actId);
  }

  return Array.from(recommended);
}

export function createSelectedActionFromCatalog(
  item: CorrectiveActionCatalogItem,
  data: VracuChecklistData
): SelectedCorrectiveAction {
  const defaultOwner =
    data.general?.gidi?.denominazioneReferente?.trim() ||
    data.general?.referente?.trim() ||
    'GIDI / Gestore struttura';
  return {
    id: item.id,
    catalogId: item.id,
    category: item.category,
    title: item.title,
    description: item.description,
    priorita: item.defaultPriorita,
    responsabile: defaultOwner,
    scadenza: item.defaultScadenza,
    evidenzaChiusura: item.defaultEvidenza,
    isCustom: false
  };
}

export function toggleCorrectiveActionInList(
  current: SelectedCorrectiveAction[],
  catalogItem: CorrectiveActionCatalogItem,
  data: VracuChecklistData
): SelectedCorrectiveAction[] {
  const exists = current.some((a) => a.catalogId === catalogItem.id || a.id === catalogItem.id);
  if (exists) {
    return current.filter((a) => a.catalogId !== catalogItem.id && a.id !== catalogItem.id);
  }
  return [...current, createSelectedActionFromCatalog(catalogItem, data)];
}

export function buildRecommendedCorrectiveActions(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): SelectedCorrectiveAction[] {
  const recIds = new Set(getRecommendedCorrectiveActionIds(data, thresholds));
  return CORRECTIVE_ACTIONS_CATALOG.filter((item) => recIds.has(item.id)).map((item) =>
    createSelectedActionFromCatalog(item, data)
  );
}

// ============================================================================
// CALCOLO AUTOMATICO PUNTI DI CAMPIONAMENTO (LG 2015 / ISTISAN 22-32 / D.Lgs. 18/2023)
// ============================================================================

function parsePositiveIntOrFallback(raw: string | number | undefined | null, fallback: number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : fallback;
  }
  if (typeof raw === 'string') {
    const match = raw.match(/\d+/);
    if (match) {
      const parsed = parseInt(match[0], 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
    }
  }
  return fallback;
}

export function createDefaultSamplingCalculatorConfig(): SamplingCalculatorConfig {
  return {
    usaParametriAutomatici: true,
    numeroImpiantiAcs: 1,
    numeroBollitoriAcs: 0,
    reteRicircoloPresente: true,
    numeroColonneRicircolo: 1,
    numeroImpiantiAfs: 1,
    numeroSerbatoiAfs: 0,
    postiLetto: 0,
    numeroUnitaCamere: 0,
    numeroPiani: 0,
    repartiCriticiPresenti: false,
    numeroTorriEvaporative: 0,
    numeroUtaAcqua: 0,
    numeroVascheIdromassaggio: 0,
    numeroRiunitiPiscineFontane: 0,
    copriTutteColonne: true,
    includiPuntiCriticiRilievi: true,
    includiPiomboDls18: false,
    noteMetodologiche: ''
  };
}

export function deriveSamplingInputsFromSurvey(data: VracuChecklistData): SamplingCalculatorConfig {
  const saved = {
    ...createDefaultSamplingCalculatorConfig(),
    ...(data.samplingCalculator || {})
  };

  if (!saved.usaParametriAutomatici) {
    return {
      ...saved,
      numeroImpiantiAcs: Math.max(0, Math.floor(saved.numeroImpiantiAcs || 0)),
      numeroBollitoriAcs: Math.max(0, Math.floor(saved.numeroBollitoriAcs || 0)),
      numeroColonneRicircolo: saved.reteRicircoloPresente ? Math.max(0, Math.floor(saved.numeroColonneRicircolo || 0)) : 0,
      numeroImpiantiAfs: Math.max(0, Math.floor(saved.numeroImpiantiAfs || 0)),
      numeroSerbatoiAfs: Math.max(0, Math.floor(saved.numeroSerbatoiAfs || 0)),
      postiLetto: Math.max(0, Math.floor(saved.postiLetto || 0)),
      numeroUnitaCamere: Math.max(0, Math.floor(saved.numeroUnitaCamere || 0)),
      numeroPiani: Math.max(0, Math.floor(saved.numeroPiani || 0)),
      numeroTorriEvaporative: Math.max(0, Math.floor(saved.numeroTorriEvaporative || 0)),
      numeroUtaAcqua: Math.max(0, Math.floor(saved.numeroUtaAcqua || 0)),
      numeroVascheIdromassaggio: Math.max(0, Math.floor(saved.numeroVascheIdromassaggio || 0)),
      numeroRiunitiPiscineFontane: Math.max(0, Math.floor(saved.numeroRiunitiPiscineFontane || 0))
    };
  }

  // Derive ACS circuits from compartiGeneratori (ignoring completely blank placeholder rows)
  const compartiAttivi = (data.hotWater?.compartiGeneratori || []).filter(
    (g) => (g.compartoEdificio || '').trim() !== '' || (g.generatore || '').trim() !== '' || (g.utenzeServite || '').trim() !== ''
  ).length;
  const numeroImpiantiAcs = data.hotWater?.modalitaProduzione === 'NA' ? 0 : Math.max(1, compartiAttivi);

  let numeroBollitoriAcs = 0;
  if (data.hotWater?.bollitoriAccumuloPresenti === 'SI') {
    numeroBollitoriAcs = Math.max(1, parsePositiveIntOrFallback(data.hotWater.numeroBollitori, 1));
  }

  const reteRicircoloPresente =
    !data.ricircoloNonPresente &&
    data.hotWater?.reteRicircoloPresente !== 'NO' &&
    data.hotWater?.reteRicircoloPresente !== 'NA';

  const colonneCompilate = (data.ricircoloRows || []).filter(
    (r) => (r.colonnaMontante || '').trim() !== '' || (r.tempMandata || '').trim() !== '' || (r.tempRitorno || '').trim() !== ''
  ).length;
  const numeroColonneRicircolo = reteRicircoloPresente ? Math.max(1, colonneCompilate) : 0;

  const numeroImpiantiAfs = 1;
  let numeroSerbatoiAfs = 0;
  const serb = data.coldWater?.serbatoiRaccolta;
  if (serb && serb !== 'NO' && serb !== 'NA' && !isUnverifiedState(serb)) {
    numeroSerbatoiAfs = Math.max(1, parsePositiveIntOrFallback(data.coldWater?.numeroSerbatoi, 1));
  }

  const repartiCriticiPresenti =
    data.structure?.repartiCriticiPartoAcqua === 'SI' ||
    data.structure?.localiPrioritari === 'SI' ||
    data.structure?.utenzaFragile === 'SI' ||
    data.structure?.classePriorita === 'CLASSE_A';

  const numeroTorriEvaporative =
    data.coolingTowers?.presente === 'SI'
      ? Math.max(1, parsePositiveIntOrFallback(data.coolingTowers.numeroTorri, 1))
      : 0;

  const numeroUtaAcqua =
    data.aeraulic?.presente === 'SI' && data.aeraulic?.umidificazioneAcquaLiquida === 'SI'
      ? Math.max(1, parsePositiveIntOrFallback(data.aeraulic.numeroUta, 1))
      : 0;

  const numeroVascheIdromassaggio = data.otherPlantsPresence?.vasche === 'presente' ? 1 : 0;

  let numeroRiunitiPiscineFontane = 0;
  if (data.otherPlantsPresence?.riuniti === 'presente') numeroRiunitiPiscineFontane += 1;
  if (data.otherPlantsPresence?.piscine === 'presente') numeroRiunitiPiscineFontane += 1;
  if (data.otherPlantsPresence?.fontane === 'presente') numeroRiunitiPiscineFontane += 1;

  const cwLead = normalizeLeadPipeState(data.coldWater?.presenzaTubazioniPiombo);
  const hwLead = normalizeLeadPipeState(data.hotWater?.presenzaTubazioniPiombo);
  const autoPiombo =
    cwLead === 'accertata' ||
    cwLead === 'sospetta' ||
    hwLead === 'accertata' ||
    hwLead === 'sospetta' ||
    data.coldWater?.epocaCostruzioneEdificio === 'ante_1970' ||
    data.hotWater?.epocaCostruzioneEdificio === 'ante_1970';

  return {
    ...saved,
    numeroImpiantiAcs,
    numeroBollitoriAcs,
    reteRicircoloPresente,
    numeroColonneRicircolo,
    numeroImpiantiAfs,
    numeroSerbatoiAfs,
    postiLetto: Math.max(0, Math.floor(saved.postiLetto || 0)),
    numeroUnitaCamere: Math.max(0, Math.floor(saved.numeroUnitaCamere || 0)),
    numeroPiani: Math.max(0, Math.floor(saved.numeroPiani || 0)),
    repartiCriticiPresenti,
    numeroTorriEvaporative,
    numeroUtaAcqua,
    numeroVascheIdromassaggio,
    numeroRiunitiPiscineFontane,
    includiPiomboDls18: saved.includiPiomboDls18 || autoPiombo
  };
}

function regimeDisplayLabel(regime: SamplingRegime): string {
  switch (regime) {
    case 'SOLO_ACS':
      return 'Solo Acqua Calda (ACS)';
    case 'SOLO_AFS':
      return 'Solo Acqua Fredda (AFS)';
    case 'ACS_E_AFS':
      return 'Calda + Fredda (ACS + AFS)';
    case 'SPECIALE':
      return 'Circuito Dedicato / Speciale';
  }
}

export function buildSamplingQuickSummary(
  puntiConsigliati: RecommendedSamplingPoint[],
  inputs: SamplingCalculatorConfig,
  puntiPiomboConsigliati: number,
  criticalLimit: string
): SamplingGlobalSummary {
  const vociRiepilogo: SamplingQuickSummaryItem[] = [];

  const centraleAcsPts = puntiConsigliati.filter(
    (p) => p.id.startsWith('rec-acs-') && (p.id.endsWith('-mandata') || p.id.endsWith('-ricircolo') || p.id.endsWith('-fondo'))
  );
  if (centraleAcsPts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-centrale-acs',
      zonaOPunto: 'Centrale Termica e Accumuli ACS',
      puntiElenco: centraleAcsPts.slice(0, 4).map((p) => p.etichettaPunto),
      regime: 'SOLO_ACS',
      regimeLabel: regimeDisplayLabel('SOLO_ACS'),
      puntiAcs: centraleAcsPts.length,
      puntiAfs: 0,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: centraleAcsPts.length,
      indicazioneOperativa: inputs.reteRicircoloPresente
        ? 'Prelevare SOLO acqua calda (ACS) su mandata centrale, collettore ritorno ricircolo e valvola di fondo bollitore. Non prelevare AFS.'
        : 'Prelevare SOLO acqua calda (ACS) su mandata e fondo/collettore di produzione. Non prelevare AFS.'
    });
  }

  const centraleAfsPts = puntiConsigliati.filter(
    (p) => (p.id.startsWith('rec-afs-') && p.id.endsWith('-fondo')) || p.id.startsWith('rec-afs-tank-')
  );
  if (centraleAfsPts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-centrale-afs',
      zonaOPunto: 'Centrale Idrica e Serbatoi di Accumulo AFS',
      puntiElenco: centraleAfsPts.slice(0, 4).map((p) => p.etichettaPunto),
      regime: 'SOLO_AFS',
      regimeLabel: regimeDisplayLabel('SOLO_AFS'),
      puntiAcs: 0,
      puntiAfs: centraleAfsPts.length,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: centraleAfsPts.length,
      indicazioneOperativa:
        'Prelevare SOLO acqua fredda (AFS) dalla valvola di spurgo/fondo dei serbatoi idrici di accumulo. Non prelevare ACS.'
    });
  }

  const terminaliDistaliPts = puntiConsigliati.filter(
    (p) => /^rec-acs-\d+-term-\d+$/.test(p.id) || /^rec-afs-\d+-(lontano|caldo)$/.test(p.id)
  );
  if (terminaliDistaliPts.length > 0) {
    const acsCount = terminaliDistaliPts.filter((p) => p.circuito === 'ACS').length;
    const afsCount = terminaliDistaliPts.filter((p) => p.circuito === 'AFS').length;
    const regime: SamplingRegime =
      acsCount > 0 && afsCount > 0 ? 'ACS_E_AFS' : acsCount > 0 ? 'SOLO_ACS' : 'SOLO_AFS';
    vociRiepilogo.push({
      id: 'sum-terminali-distali',
      zonaOPunto: 'Terminali Sentinella di Rete (Punti Distali / Estremità)',
      puntiElenco: terminaliDistaliPts.slice(0, 5).map((p) => p.etichettaPunto),
      regime,
      regimeLabel: regimeDisplayLabel(regime),
      puntiAcs: acsCount,
      puntiAfs: afsCount,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: terminaliDistaliPts.length,
      indicazioneOperativa:
        regime === 'ACS_E_AFS'
          ? 'Ai piani/terminali distali campionare ENTRAMBE le linee con flaconi separati: ACS sul punto più lontano/freddo e AFS sul punto più lontano/più caldo.'
          : regime === 'SOLO_ACS'
          ? 'Campionare SOLO acqua calda (ACS) ai terminali sentinella più distali e con temperatura inferiore.'
          : 'Campionare SOLO acqua fredda (AFS) al terminale più lontano dalla consegna e a quello più caldo.'
    });
  }

  const degenzaPlPts = puntiConsigliati.filter(
    (p) => p.id.startsWith('rec-acs-pl-') || p.id.startsWith('rec-afs-pl-')
  );
  if (degenzaPlPts.length > 0) {
    const acsCount = degenzaPlPts.filter((p) => p.circuito === 'ACS').length;
    const afsCount = degenzaPlPts.filter((p) => p.circuito === 'AFS').length;
    const regime: SamplingRegime =
      acsCount > 0 && afsCount > 0 ? 'ACS_E_AFS' : acsCount > 0 ? 'SOLO_ACS' : 'SOLO_AFS';
    vociRiepilogo.push({
      id: 'sum-degenza-pl',
      zonaOPunto: `Degenza / Aree Aggiuntive (Scaglione > 150 p.l.: ${inputs.postiLetto} p.l.)`,
      puntiElenco: degenzaPlPts.slice(0, 4).map((p) => p.etichettaPunto),
      regime,
      regimeLabel: regimeDisplayLabel(regime),
      puntiAcs: acsCount,
      puntiAfs: afsCount,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: degenzaPlPts.length,
      indicazioneOperativa:
        regime === 'ACS_E_AFS'
          ? 'Nelle ali/degenze eccedenti i 150 posti letto prelevare SIA acqua calda (ACS) SIA acqua fredda (AFS) (+1 ACS e +1 AFS ogni 100 p.l.).'
          : regime === 'SOLO_ACS'
          ? 'Prelevare SOLO acqua calda (ACS) nei settori di degenza aggiuntivi.'
          : 'Prelevare SOLO acqua fredda (AFS) nei settori di degenza aggiuntivi.'
    });
  }

  const repartiCriticiPts = puntiConsigliati.filter((p) => p.id.startsWith('rec-acs-crit-'));
  if (repartiCriticiPts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-reparti-critici',
      zonaOPunto: 'Reparti Critici / Utenza Fragile / Parto in Acqua',
      puntiElenco: repartiCriticiPts.map((p) => p.etichettaPunto),
      regime: 'SOLO_ACS',
      regimeLabel: regimeDisplayLabel('SOLO_ACS'),
      puntiAcs: repartiCriticiPts.length,
      puntiAfs: 0,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: repartiCriticiPts.length,
      indicazioneOperativa: `Prelevare con priorità acqua calda (ACS) a primo getto su docce/lavabi di area protetta (limite restrittivo ${criticalLimit}).`
    });
  }

  const colonneCamerePts = puntiConsigliati.filter(
    (p) => p.id.startsWith('rec-acs-col-') || p.id.startsWith('rec-acs-room-')
  );
  if (colonneCamerePts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-colonne-camere',
      zonaOPunto: 'Colonne Montanti ACS / Ali Camere',
      puntiElenco: colonneCamerePts.slice(0, 4).map((p) => p.etichettaPunto),
      regime: 'SOLO_ACS',
      regimeLabel: regimeDisplayLabel('SOLO_ACS'),
      puntiAcs: colonneCamerePts.length,
      puntiAfs: 0,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: colonneCamerePts.length,
      indicazioneOperativa:
        'Prelevare SOLO acqua calda (ACS) all’ultimo piano servito o all’ala camere per coprire le colonne di ricircolo scoperte.'
    });
  }

  const critTermPts = puntiConsigliati.filter((p) => p.id.startsWith('rec-crit-temp-'));
  if (critTermPts.length > 0) {
    const acsCount = critTermPts.filter((p) => p.circuito === 'ACS').length;
    const afsCount = critTermPts.filter((p) => p.circuito === 'AFS').length;
    const regime: SamplingRegime =
      acsCount > 0 && afsCount > 0 ? 'ACS_E_AFS' : acsCount > 0 ? 'SOLO_ACS' : 'SOLO_AFS';
    vociRiepilogo.push({
      id: 'sum-crit-termiche',
      zonaOPunto: 'Punti con Anomalia Termica Rilevata (Sez. 8.1)',
      puntiElenco: critTermPts.map((p) => p.etichettaPunto),
      regime,
      regimeLabel: regimeDisplayLabel(regime),
      puntiAcs: acsCount,
      puntiAfs: afsCount,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: critTermPts.length,
      indicazioneOperativa:
        regime === 'ACS_E_AFS'
          ? 'Prelevare SIA acqua calda (ACS) SIA acqua fredda (AFS) sui rispettivi erogatori risultati fuori soglia termica in Sez. 8.1.'
          : regime === 'SOLO_ACS'
          ? 'Prelevare SOLO acqua calda (ACS) sui terminali risultati sotto soglia minima ACS in Sez. 8.1.'
          : 'Prelevare SOLO acqua fredda (AFS) sui terminali risultati sopra soglia massima AFS in Sez. 8.1.'
    });
  }

  const critDlPts = puntiConsigliati.filter((p) => p.id.startsWith('rec-crit-dl-'));
  if (critDlPts.length > 0) {
    const acsCount = critDlPts.filter((p) => p.circuito === 'ACS').length;
    const afsCount = critDlPts.filter((p) => p.circuito === 'AFS').length;
    const regime: SamplingRegime =
      acsCount > 0 && afsCount > 0 ? 'ACS_E_AFS' : acsCount > 0 ? 'SOLO_ACS' : 'SOLO_AFS';
    vociRiepilogo.push({
      id: 'sum-rami-morti',
      zonaOPunto: 'Rami Morti / Linee a Scarso Utilizzo (Sez. 8.5)',
      puntiElenco: critDlPts.map((p) => p.etichettaPunto),
      regime,
      regimeLabel: regimeDisplayLabel(regime),
      puntiAcs: acsCount,
      puntiAfs: afsCount,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: critDlPts.length,
      indicazioneOperativa:
        regime === 'ACS_E_AFS'
          ? 'Prelevare a primo getto su entrambi i circuiti (ACS e AFS) a valle dei tratti stagnanti censiti in Sez. 8.5.'
          : regime === 'SOLO_ACS'
          ? 'Prelevare SOLO acqua calda (ACS) a primo getto sull’erogatore limitrofo a valle del ramo morto.'
          : 'Prelevare SOLO acqua fredda (AFS) a primo getto sull’erogatore limitrofo a valle del ramo morto.'
    });
  }

  const specialiPts = puntiConsigliati.filter((p) => p.categoria === 'IMPIANTI_SPECIALI');
  if (specialiPts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-impianti-speciali',
      zonaOPunto: 'Impianti Speciali a Rischio Aerosol (Torri / UTA / Idromassaggio / Altri)',
      puntiElenco: specialiPts.slice(0, 5).map((p) => p.etichettaPunto),
      regime: 'SPECIALE',
      regimeLabel: regimeDisplayLabel('SPECIALE'),
      puntiAcs: 0,
      puntiAfs: 0,
      puntiSpeciali: specialiPts.length,
      puntiPb: 0,
      totalePunti: specialiPts.length,
      indicazioneOperativa:
        'Prelievo dedicato direttamente su bacini di raccolta torri, vasche di compenso idromassaggio, umidificatori UTA o apparecchiature speciali.'
    });
  }

  if (puntiPiomboConsigliati > 0) {
    vociRiepilogo.push({
      id: 'sum-piombo-dls18',
      zonaOPunto: 'Monitoraggio Chimico Piombo (Pb) — D.Lgs. 18/2023 (Tab. 8.8.B)',
      puntiElenco: [
        'Punto di consegna acquedotto (contatore generale)',
        'Terminale/i potabile a uso umano distale (primo getto dopo ristagno 4–8h)'
      ],
      regime: 'SOLO_AFS',
      regimeLabel: regimeDisplayLabel('SOLO_AFS'),
      puntiAcs: 0,
      puntiAfs: 0,
      puntiSpeciali: 0,
      puntiPb: puntiPiomboConsigliati,
      totalePunti: puntiPiomboConsigliati,
      indicazioneOperativa:
        'Prelevare SOLO acqua fredda potabile (AFS) a primo getto senza flussaggio (analisi chimica Piombo separata da Legionella, limite 10 µg/L).'
    });
  }

  const soloAcsItems = vociRiepilogo.filter((v) => v.regime === 'SOLO_ACS');
  const soloAfsItems = vociRiepilogo.filter((v) => v.regime === 'SOLO_AFS');
  const entrambiItems = vociRiepilogo.filter((v) => v.regime === 'ACS_E_AFS');
  const specialiItems = vociRiepilogo.filter((v) => v.regime === 'SPECIALE');

  const puntiSoloAcs = soloAcsItems.reduce((acc, v) => acc + v.puntiAcs, 0);
  const puntiSoloAfs = soloAfsItems.reduce((acc, v) => acc + v.puntiAfs, 0);
  const puntiSoloAfsPb = soloAfsItems.reduce((acc, v) => acc + v.puntiPb, 0);
  const puntiEntrambiAcs = entrambiItems.reduce((acc, v) => acc + v.puntiAcs, 0);
  const puntiEntrambiAfs = entrambiItems.reduce((acc, v) => acc + v.puntiAfs, 0);
  const puntiSpeciali = specialiItems.reduce((acc, v) => acc + v.puntiSpeciali, 0);

  const totaleAcsAll = puntiSoloAcs + puntiEntrambiAcs;
  const totaleAfsAll = puntiSoloAfs + puntiEntrambiAfs;

  let regimeGlobale: SamplingGlobalSummary['regimeGlobale'] = 'NESSUNO';
  let titoloRegimeGlobale = 'NESSUNA RETE IDRICA ACS/AFS CONFIGURATA';
  let descrizioneRegimeGlobale = 'Imposta almeno un impianto ACS o AFS per calcolare i punti di campionamento.';

  if (totaleAcsAll > 0 && totaleAfsAll > 0) {
    regimeGlobale = 'ACS_E_AFS';
    titoloRegimeGlobale = 'PRELIEVI SU ENTRAMBE LE RETI: ACQUA CALDA (ACS) + ACQUA FREDDA (AFS)';
    descrizioneRegimeGlobale =
      `Sono previsti ${totaleAcsAll} campioni su Acqua Calda (ACS) e ${totaleAfsAll} campioni su Acqua Fredda (AFS)` +
      (puntiSpeciali > 0 ? `, oltre a ${puntiSpeciali} su impianti speciali` : '') +
      (puntiSoloAfsPb > 0 ? ` e ${puntiSoloAfsPb} punti Piombo (Pb) su AFS potabile` : '') +
      '. Consulta la mappa sotto per sapere in ogni zona se prelevare solo calda, solo fredda o entrambe.';
  } else if (totaleAcsAll > 0) {
    regimeGlobale = 'SOLO_ACS';
    titoloRegimeGlobale = 'PRELIEVI SU SOLA ACQUA CALDA (ACS)';
    descrizioneRegimeGlobale =
      `Sono previsti ${totaleAcsAll} campioni esclusivamente su Acqua Calda (ACS) e nessun campione Legionella su rete fredda AFS` +
      (puntiSpeciali > 0 ? ` (+ ${puntiSpeciali} su impianti speciali)` : '') +
      (puntiSoloAfsPb > 0 ? `. Previsti inoltre ${puntiSoloAfsPb} prelievi Pb su AFS potabile` : '') +
      '.';
  } else if (totaleAfsAll > 0 || puntiSoloAfsPb > 0) {
    regimeGlobale = 'SOLO_AFS';
    titoloRegimeGlobale = 'PRELIEVI SU SOLA ACQUA FREDDA (AFS)';
    descrizioneRegimeGlobale =
      `Circuito ACS assente o escluso: sono previsti ${totaleAfsAll} campioni Legionella su Acqua Fredda (AFS)` +
      (puntiSpeciali > 0 ? ` (+ ${puntiSpeciali} su impianti speciali)` : '') +
      (puntiSoloAfsPb > 0 ? ` e ${puntiSoloAfsPb} prelievi chimici Piombo (Pb) su AFS potabile` : '') +
      '.';
  }

  return {
    regimeGlobale,
    titoloRegimeGlobale,
    descrizioneRegimeGlobale,
    zoneSoloAcs: soloAcsItems.length,
    puntiSoloAcs,
    zoneSoloAfs: soloAfsItems.length,
    puntiSoloAfs,
    puntiSoloAfsPb,
    zoneEntrambiAcsAfs: entrambiItems.length,
    puntiEntrambiAcs,
    puntiEntrambiAfs,
    zoneSpeciali: specialiItems.length,
    puntiSpeciali,
    vociRiepilogo
  };
}

export function calculateSamplingPointsPlan(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): SamplingPointsPlan {
  const t = sanitizeAlertThresholds(thresholds);
  const inputs = deriveSamplingInputsFromSurvey(data);

  const isSanitarioOrPrioritario =
    data.structure?.tipologia === 'nosocomiale' ||
    data.structure?.classePriorita === 'CLASSE_A' ||
    data.structure?.localiSanitariInImmobile === 'SI' ||
    inputs.repartiCriticiPresenti;

  const tabellaApplicata = data.structure?.tabellaRiferimento || (isSanitarioOrPrioritario ? 'TABELLA_11' : 'TABELLA_6');
  const defaultLimit = getDefaultLegionellaLimit(
    tabellaApplicata,
    inputs.repartiCriticiPresenti ? 'SI' : data.structure?.repartiCriticiPartoAcqua || 'NO',
    t
  );
  const criticalLimit = formatLegionellaLimitLabel(t.legionellaCriticoUfcL);
  const ordinaryLimit = formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);

  const vociCalcolo: SamplingCalculationLine[] = [];
  const puntiConsigliati: RecommendedSamplingPoint[] = [];
  const avvertenzeNormative: string[] = [];

  // --------------------------------------------------------------------------
  // 1. IMPIANTI ACS (Linee Guida 7 maggio 2015 - min. 6 punti per impianto)
  // --------------------------------------------------------------------------
  let minimoNormativoAcs = 0;
  let estensioniDimensioneAcs = 0;

  if (inputs.numeroImpiantiAcs > 0) {
    const compNames = (data.hotWater?.compartiGeneratori || [])
      .map((g) => g.compartoEdificio?.trim())
      .filter(Boolean);

    minimoNormativoAcs = inputs.numeroImpiantiAcs * 6;
    vociCalcolo.push({
      id: 'calc-acs-base',
      categoria: 'ACS',
      titolo: `Impianto/i ACS — Minimo obbligatorio (${inputs.numeroImpiantiAcs} ${inputs.numeroImpiantiAcs === 1 ? 'impianto' : 'impianti'})`,
      formula: inputs.reteRicircoloPresente
        ? `${inputs.numeroImpiantiAcs} × (1 mandata + 1 ricircolo + 1 fondo accumulo + 3 terminali sentinella)`
        : `${inputs.numeroImpiantiAcs} × (1 mandata + 1 fondo/produzione + 4 terminali distali — assenza ricircolo compensata su terminali)`,
      punti: minimoNormativoAcs,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3 & All. 3)',
      obbligatorio: true
    });

    if (!inputs.reteRicircoloPresente) {
      avvertenzeNormative.push(
        'Rete di ricircolo ACS assente: il punto di prelievo sul ritorno è riallocato su un ulteriore erogatore terminale distale per garantire comunque il minimo di 6 punti per impianto ACS.'
      );
    }

    for (let imp = 1; imp <= inputs.numeroImpiantiAcs; imp++) {
      const impLabel = compNames[imp - 1] || (inputs.numeroImpiantiAcs > 1 ? `Impianto ACS ${imp}` : 'Impianto ACS Centrale');

      puntiConsigliati.push({
        id: `rec-acs-${imp}-mandata`,
        codice: `ACS-${imp}.1`,
        categoria: 'ACS',
        categoriaLabel: 'ACS Obbligatorio',
        etichettaPunto: `${impLabel} - Centrale Termica - Mandata ACS (rubinetto più vicino al generatore/accumulo)`,
        circuito: 'ACS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: ordinaryLimit,
        obbligatorioNorma: true,
        motivazione: 'Punto obbligatorio LG 2015: verifica della temperatura e contaminazione in uscita dalla centrale termica.'
      });

      if (inputs.reteRicircoloPresente) {
        puntiConsigliati.push({
          id: `rec-acs-${imp}-ricircolo`,
          codice: `ACS-${imp}.2`,
          categoria: 'ACS',
          categoriaLabel: 'ACS Obbligatorio',
          etichettaPunto: `${impLabel} - Collettore di Ritorno - Rete di Ricircolo ACS`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: ordinaryLimit,
          obbligatorioNorma: true,
          motivazione: 'Punto obbligatorio LG 2015: controllo microbiologico sull\'anello di ritorno prima del reintegro in centrale.'
        });
      }

      puntiConsigliati.push({
        id: `rec-acs-${imp}-fondo`,
        codice: `ACS-${imp}.3`,
        categoria: 'ACS',
        categoriaLabel: 'ACS Obbligatorio',
        etichettaPunto:
          inputs.numeroBollitoriAcs > 0
            ? `${impLabel} - Centrale Termica - Fondo serbatoio / bollitore ACS (valvola di spurgo)`
            : `${impLabel} - Centrale Termica - Collettore principale di produzione ACS`,
        circuito: 'ACS',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: ordinaryLimit,
        obbligatorioNorma: true,
        motivazione:
          inputs.numeroBollitoriAcs > 0
            ? 'Punto obbligatorio LG 2015: prelievo dal fondo dell\'accumulo dove si concentrano sedimenti e biofilm.'
            : 'Produzione ACS senza accumulo: punto di controllo immediato su collettore di uscita scambiatore.'
      });

      const terminalCountForBase = inputs.reteRicircoloPresente ? 3 : 4;
      for (let tIdx = 1; tIdx <= terminalCountForBase; tIdx++) {
        puntiConsigliati.push({
          id: `rec-acs-${imp}-term-${tIdx}`,
          codice: `ACS-${imp}.${3 + tIdx}`,
          categoria: 'ACS',
          categoriaLabel: 'ACS Obbligatorio',
          etichettaPunto:
            tIdx === 1
              ? `${impLabel} - Terminale sentinella 1 (erogatore più lontano nella rete)`
              : tIdx === 2
              ? `${impLabel} - Terminale sentinella 2 (erogatore con T ACS più fredda)`
              : `${impLabel} - Terminale sentinella ${tIdx} (ramo/piano rappresentativo)`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: inputs.repartiCriticiPresenti ? 'legionella_pneumophila_sg1' : 'legionella_spp',
          limiteRiferimento: inputs.repartiCriticiPresenti && tIdx === 1 ? criticalLimit : defaultLimit,
          obbligatorioNorma: true,
          motivazione: 'Almeno 3 punti terminali rappresentativi (più distali e più freddi) per impianto ACS (LG 2015).'
        });
      }
    }

    // Regola Strutture Sanitarie > 150 posti letto (LG 2015 pag. 45: +1 ogni 100 p.l. in più)
    if (isSanitarioOrPrioritario && inputs.postiLetto > 150) {
      const extraPlAcs = Math.ceil((inputs.postiLetto - 150) / 100);
      estensioniDimensioneAcs += extraPlAcs;
      vociCalcolo.push({
        id: 'calc-acs-postiletto',
        categoria: 'ACS',
        titolo: `Estensione capacità ricettiva sanitaria (> 150 posti letto: ${inputs.postiLetto} p.l.)`,
        formula: `ceil((${inputs.postiLetto} - 150) / 100) = +${extraPlAcs} punto/i ACS`,
        punti: extraPlAcs,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.3, pag. 45)',
        obbligatorio: true
      });
      for (let i = 1; i <= extraPlAcs; i++) {
        puntiConsigliati.push({
          id: `rec-acs-pl-${i}`,
          codice: `ACS-PL.${i}`,
          categoria: 'ACS',
          categoriaLabel: 'Estensione Posti Letto',
          etichettaPunto: `Degenza / Ala aggiuntiva ${i} - Erogatore doccia/lavabo (scaglione > 150 p.l.)`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_pneumophila_sg1',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: true,
          motivazione: `Strutture sanitarie > 150 posti letto (${inputs.postiLetto}): +1 punto ogni 100 p.l. eccedenti (LG 2015).`
        });
      }
    }

    // Reparti critici / immunodepressi / parto in acqua
    if (inputs.repartiCriticiPresenti) {
      const extraCrit = 2;
      estensioniDimensioneAcs += extraCrit;
      vociCalcolo.push({
        id: 'calc-acs-reparti-critici',
        categoria: 'ACS',
        titolo: 'Reparti critici / Utenza fragile / Parto in acqua',
        formula: '+2 punti sentinella dedicati in area ad alta vulnerabilità (soglia < 100 UFC/L o assenza)',
        punti: extraCrit,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.3) & D.Lgs. 18/2023 Tab. 11',
        obbligatorio: true
      });
      for (let i = 1; i <= extraCrit; i++) {
        puntiConsigliati.push({
          id: `rec-acs-crit-${i}`,
          codice: `ACS-CR.${i}`,
          categoria: 'ACS',
          categoriaLabel: 'Area Critica / Fragili',
          etichettaPunto: `Reparto Critico / Degenza Protetta ${i} - Terminale doccia/lavabo paziente fragile`,
          circuito: 'ACS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_pneumophila_sg1',
          limiteRiferimento: criticalLimit,
          obbligatorioNorma: true,
          motivazione: 'Sorveglianza dedicata in locali prioritari / utenza fragile con valore limite restrittivo.'
        });
      }
    }

    // Copertura colonne montanti eccedenti i 3 terminali base per impianto
    const baseTerminalCoverage = inputs.numeroImpiantiAcs * 3;
    if (inputs.copriTutteColonne && inputs.reteRicircoloPresente && inputs.numeroColonneRicircolo > baseTerminalCoverage) {
      const extraCol = inputs.numeroColonneRicircolo - baseTerminalCoverage;
      estensioniDimensioneAcs += extraCol;
      vociCalcolo.push({
        id: 'calc-acs-colonne',
        categoria: 'ACS',
        titolo: `Copertura integrale colonne montanti (${inputs.numeroColonneRicircolo} colonne rilevate)`,
        formula: `${inputs.numeroColonneRicircolo} colonne - ${baseTerminalCoverage} terminali base = +${extraCol} punto/i`,
        punti: extraCol,
        riferimentoNormativo: 'Criterio tecnico di rappresentatività idraulica (ISTISAN 22/32)',
        obbligatorio: false
      });
      for (let i = 1; i <= extraCol; i++) {
        const colIdx = baseTerminalCoverage + i;
        puntiConsigliati.push({
          id: `rec-acs-col-${colIdx}`,
          codice: `ACS-C${colIdx}`,
          categoria: 'ACS',
          categoriaLabel: 'Copertura Colonne',
          etichettaPunto: `Colonna Montante ${colIdx} - Terminale ultimo piano servito`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: 'Estensione consigliata per assicurare almeno un terminale campionato per ciascuna colonna montante.'
        });
      }
    }

    // Estensione dimensionale strutture ricettive / collettive di grandi dimensioni (> 60 camere/unità)
    if (!isSanitarioOrPrioritario && inputs.numeroUnitaCamere > 60) {
      const extraRooms = Math.floor((inputs.numeroUnitaCamere - 1) / 50);
      if (extraRooms > 0) {
        estensioniDimensioneAcs += extraRooms;
        vociCalcolo.push({
          id: 'calc-acs-camere',
          categoria: 'ACS',
          titolo: `Estensione dimensionale camere / unità (${inputs.numeroUnitaCamere} unità)`,
          formula: `+1 punto rappresentativo ogni 50 camere oltre le 50 = +${extraRooms} punto/i`,
          punti: extraRooms,
          riferimentoNormativo: 'Criterio dimensionale per estensione ali/piani (LG 2015 Cap. 3.1)',
          obbligatorio: false
        });
        for (let i = 1; i <= extraRooms; i++) {
          puntiConsigliati.push({
            id: `rec-acs-room-${i}`,
            codice: `ACS-ALA.${i}`,
            categoria: 'ACS',
            categoriaLabel: 'Copertura Dimensionale',
            etichettaPunto: `Ala / Blocco Camere ${i} - Erogatore doccia distale`,
            circuito: 'ACS',
            tipologiaPrelievo: 'dopo_scorrimento',
            configurazione: 'con_terminale',
            parametroRicercato: 'legionella_spp',
            limiteRiferimento: ordinaryLimit,
            obbligatorioNorma: false,
            motivazione: `Struttura con ${inputs.numeroUnitaCamere} camere/unità: campionamento esteso a più settori.`
          });
        }
      }
    }
  }

  const totaleAcs = minimoNormativoAcs + estensioniDimensioneAcs;

  // --------------------------------------------------------------------------
  // 2. IMPIANTI AFS (LG 2015 - min. 3 con serbatoi oppure 2 senza serbatoi)
  // --------------------------------------------------------------------------
  let minimoNormativoAfs = 0;
  let estensioniDimensioneAfs = 0;

  if (inputs.numeroImpiantiAfs > 0) {
    const hasSerbatoi = inputs.numeroSerbatoiAfs > 0;
    const basePerAfs = hasSerbatoi ? 3 : 2;
    minimoNormativoAfs = inputs.numeroImpiantiAfs * basePerAfs;

    vociCalcolo.push({
      id: 'calc-afs-base',
      categoria: 'AFS',
      titolo: `Impianto/i AFS — Minimo normativo (${hasSerbatoi ? 'con serbatoi accumulo' : 'senza serbatoi'})`,
      formula: hasSerbatoi
        ? `${inputs.numeroImpiantiAfs} × (1 fondo serbatoio + 2 terminali sentinella: più lontano e più caldo)`
        : `${inputs.numeroImpiantiAfs} × (2 terminali sentinella: più lontano nella rete ed il più caldo)`,
      punti: minimoNormativoAfs,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3 & All. 3)',
      obbligatorio: true
    });

    if (inputs.numeroSerbatoiAfs > 1) {
      const extraTanks = inputs.numeroSerbatoiAfs - 1;
      estensioniDimensioneAfs += extraTanks;
      vociCalcolo.push({
        id: 'calc-afs-serbatoi-extra',
        categoria: 'AFS',
        titolo: `Serbatoi di accumulo AFS aggiuntivi (${inputs.numeroSerbatoiAfs} serbatoi censiti)`,
        formula: `+1 prelievo per ciascun serbatoio AFS aggiuntivo non condiviso (${extraTanks})`,
        punti: extraTanks,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (All. 3)',
        obbligatorio: false
      });
      for (let sIdx = 2; sIdx <= inputs.numeroSerbatoiAfs; sIdx++) {
        puntiConsigliati.push({
          id: `rec-afs-tank-${sIdx}`,
          codice: `AFS-S${sIdx}`,
          categoria: 'AFS',
          categoriaLabel: 'Serbatoi AFS',
          etichettaPunto: `Centrale Idrica - Fondo serbatoio AFS n. ${sIdx}`,
          circuito: 'AFS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: 'Campionamento integrativo su serbatoi di stoccaggio AFS multipli.'
        });
      }
    }

    for (let imp = 1; imp <= inputs.numeroImpiantiAfs; imp++) {
      const afsPrefix = inputs.numeroImpiantiAfs > 1 ? `Impianto AFS ${imp}` : 'Rete AFS';
      if (hasSerbatoi) {
        puntiConsigliati.push({
          id: `rec-afs-${imp}-fondo`,
          codice: `AFS-${imp}.1`,
          categoria: 'AFS',
          categoriaLabel: 'AFS Obbligatorio',
          etichettaPunto: `${afsPrefix} - Centrale Idrica - Fondo serbatoio di accumulo AFS`,
          circuito: 'AFS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: true,
          motivazione: 'Punto obbligatorio LG 2015 quando presenti serbatoi di accumulo di acqua fredda.'
        });
      }

      puntiConsigliati.push({
        id: `rec-afs-${imp}-lontano`,
        codice: `AFS-${imp}.${hasSerbatoi ? 2 : 1}`,
        categoria: 'AFS',
        categoriaLabel: 'AFS Obbligatorio',
        etichettaPunto: `${afsPrefix} - Terminale più lontano dalla consegna idrica (estremità rete)`,
        circuito: 'AFS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: defaultLimit,
        obbligatorioNorma: true,
        motivazione: 'Punto obbligatorio LG 2015: terminale AFS più distante dalla rete di alimentazione.'
      });

      puntiConsigliati.push({
        id: `rec-afs-${imp}-caldo`,
        codice: `AFS-${imp}.${hasSerbatoi ? 3 : 2}`,
        categoria: 'AFS',
        categoriaLabel: 'AFS Obbligatorio',
        etichettaPunto: `${afsPrefix} - Terminale AFS più caldo (ultimo piano / tratta esposta)`,
        circuito: 'AFS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: defaultLimit,
        obbligatorioNorma: true,
        motivazione: 'Punto obbligatorio LG 2015: terminale con temperatura dell\'acqua fredda più elevata.'
      });
    }

    // Regola Strutture Sanitarie > 150 posti letto anche su AFS (LG 2015 pag. 46)
    if (isSanitarioOrPrioritario && inputs.postiLetto > 150) {
      const extraPlAfs = Math.ceil((inputs.postiLetto - 150) / 100);
      estensioniDimensioneAfs += extraPlAfs;
      vociCalcolo.push({
        id: 'calc-afs-postiletto',
        categoria: 'AFS',
        titolo: `Estensione AFS struttura sanitaria (> 150 posti letto: ${inputs.postiLetto} p.l.)`,
        formula: `ceil((${inputs.postiLetto} - 150) / 100) = +${extraPlAfs} punto/i AFS`,
        punti: extraPlAfs,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.3, pag. 46)',
        obbligatorio: true
      });
      for (let i = 1; i <= extraPlAfs; i++) {
        puntiConsigliati.push({
          id: `rec-afs-pl-${i}`,
          codice: `AFS-PL.${i}`,
          categoria: 'AFS',
          categoriaLabel: 'Estensione Posti Letto',
          etichettaPunto: `Degenza / Settore ${i} - Terminale AFS aggiuntivo (scaglione > 150 p.l.)`,
          circuito: 'AFS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: true,
          motivazione: `Strutture sanitarie > 150 posti letto (${inputs.postiLetto}): +1 punto AFS ogni 100 p.l. aggiuntivi.`
        });
      }
    }

    // Check if AFS temperatures measured in Sec. 8.1 are all <= 20 °C
    const afsReadings = (data.temperatureRows || [])
      .map((r) => parseFloat((r.tempAfs || '').replace(',', '.')))
      .filter((v) => !Number.isNaN(v));
    if (afsReadings.length > 0 && afsReadings.every((v) => v <= t.afsMaxC)) {
      avvertenzeNormative.push(
        `All. 3 LG 2015: le temperature AFS misurate risultano tutte ≤ ${t.afsMaxC} °C (max ${Math.max(...afsReadings).toFixed(1)} °C). In sede di programmazione ordinaria il numero di campioni AFS può essere ridotto previa motivazione nel piano di autocontrollo.`
      );
    }
  }

  const totaleAfs = minimoNormativoAfs + estensioniDimensioneAfs;

  // --------------------------------------------------------------------------
  // 3. ALTRI IMPIANTI A RISCHIO AEROSOL (Torri, UTA, Vasche, Riuniti/Piscine)
  // --------------------------------------------------------------------------
  let totaleImpiantiSpeciali = 0;

  if (inputs.numeroTorriEvaporative > 0) {
    totaleImpiantiSpeciali += inputs.numeroTorriEvaporative;
    vociCalcolo.push({
      id: 'calc-spec-torri',
      categoria: 'IMPIANTI_SPECIALI',
      titolo: `Torri evaporative / Condensatori evaporativi (${inputs.numeroTorriEvaporative} unità)`,
      formula: `${inputs.numeroTorriEvaporative} unità × 1 campione bacino / ritorno caldo`,
      punti: inputs.numeroTorriEvaporative,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (All. 3)',
      obbligatorio: true
    });
    for (let i = 1; i <= inputs.numeroTorriEvaporative; i++) {
      puntiConsigliati.push({
        id: `rec-spec-torre-${i}`,
        codice: `TC-${i}`,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Torri Evaporative',
        etichettaPunto: `Torre Evaporativa ${i} - Vasca di raccolta / ritorno acqua calda`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: '< 1000 UFC/L',
        obbligatorioNorma: true,
        motivazione: 'Prelievo obbligatorio dal bacino o ritorno di ciascuna torre/condensatore evaporativo.'
      });
    }
  }

  if (inputs.numeroUtaAcqua > 0) {
    totaleImpiantiSpeciali += inputs.numeroUtaAcqua;
    vociCalcolo.push({
      id: 'calc-spec-uta',
      categoria: 'IMPIANTI_SPECIALI',
      titolo: `UTA con umidificazione ad acqua liquida (${inputs.numeroUtaAcqua} unità)`,
      formula: `${inputs.numeroUtaAcqua} UTA × 1 campione acqua di umidificazione / vasca`,
      punti: inputs.numeroUtaAcqua,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.4 & All. 3)',
      obbligatorio: true
    });
    for (let i = 1; i <= inputs.numeroUtaAcqua; i++) {
      puntiConsigliati.push({
        id: `rec-spec-uta-${i}`,
        codice: `UTA-${i}`,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Impianti Aeraulici',
        etichettaPunto: `Centrale Trattamento Aria UTA ${i} - Vasca sezione di umidificazione ad acqua`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: '< 100 UFC/L',
        obbligatorioNorma: true,
        motivazione: 'Controllo acqua ricircolata/nebulizzata nelle sezioni di umidificazione adiabatica in esercizio.'
      });
    }
  }

  if (inputs.numeroVascheIdromassaggio > 0) {
    const vaschePts = inputs.numeroVascheIdromassaggio * 2;
    totaleImpiantiSpeciali += vaschePts;
    vociCalcolo.push({
      id: 'calc-spec-vasche',
      categoria: 'IMPIANTI_SPECIALI',
      titolo: `Vasche idromassaggio / Spa (${inputs.numeroVascheIdromassaggio} vasche)`,
      formula: `${inputs.numeroVascheIdromassaggio} × 2 punti (1 acqua vasca + 1 vasca di compenso)`,
      punti: vaschePts,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.1.2, pag. 38)',
      obbligatorio: true
    });
    for (let i = 1; i <= inputs.numeroVascheIdromassaggio; i++) {
      puntiConsigliati.push({
        id: `rec-spec-vasca-${i}-a`,
        codice: `VI-${i}.1`,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Idromassaggio',
        etichettaPunto: `Vasca Idromassaggio ${i} - Prelievo acqua in vasca (1 L)`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: 'Assente (0 UFC/L)',
        obbligatorioNorma: true,
        motivazione: 'Controllo trimestrale obbligatorio su acqua in vasca idromassaggio.'
      });
      puntiConsigliati.push({
        id: `rec-spec-vasca-${i}-b`,
        codice: `VI-${i}.2`,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Idromassaggio',
        etichettaPunto: `Vasca Idromassaggio ${i} - Vasca di compenso / circuito filtrazione`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: 'Assente (0 UFC/L)',
        obbligatorioNorma: true,
        motivazione: 'Controllo trimestrale obbligatorio nella vasca di compenso dell\'impianto idromassaggio.'
      });
    }
  }

  if (inputs.numeroRiunitiPiscineFontane > 0) {
    totaleImpiantiSpeciali += inputs.numeroRiunitiPiscineFontane;
    vociCalcolo.push({
      id: 'calc-spec-altri',
      categoria: 'IMPIANTI_SPECIALI',
      titolo: `Altri impianti a rischio aerosol (riuniti odontoiatrici / piscine / fontane)`,
      formula: `${inputs.numeroRiunitiPiscineFontane} impianti/apparecchiature × 1 punto mirato`,
      punti: inputs.numeroRiunitiPiscineFontane,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.5–3.6)',
      obbligatorio: false
    });
    for (let i = 1; i <= inputs.numeroRiunitiPiscineFontane; i++) {
      puntiConsigliati.push({
        id: `rec-spec-altro-${i}`,
        codice: `SP-${i}`,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Altri Impianti',
        etichettaPunto: `Apparecchiatura / Impianto speciale ${i} - Punto uscita acqua aerosolizzata`,
        circuito: 'AFS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: defaultLimit,
        obbligatorioNorma: false,
        motivazione: 'Verifica microbiologica su riuniti odontoiatrici, docce bordo piscina o fontane con aerosol.'
      });
    }
  }

  // --------------------------------------------------------------------------
  // 4. PUNTI AGGIUNTIVI DA CRITICITÀ RILEVATE IN CAMPO (Sez. 8.1 / 8.5 / 8.6)
  // --------------------------------------------------------------------------
  let totaleCriticitaRilievi = 0;
  if (inputs.includiPuntiCriticiRilievi) {
    const outOfTempRows = (data.temperatureRows || []).filter((r) => {
      if (!(r.puntoControllo || '').trim()) return false;
      const tAcs = parseFloat((r.tempAcs || '').replace(',', '.'));
      const tAfs = parseFloat((r.tempAfs || '').replace(',', '.'));
      return (!Number.isNaN(tAcs) && tAcs < t.acsErogazioneMinC) || (!Number.isNaN(tAfs) && tAfs > t.afsMaxC);
    });

    const activeDeadLegs = (data.ramiMortiRows || []).filter(
      (r) => (r.ubicazione || '').trim() !== '' && (r.condizione === 'ramo_morto' || r.condizione === 'limitato_utilizzo' || r.condizione === 'linea_stagionale')
    );

    const critThermCount = Math.min(3, outOfTempRows.length);
    const critDeadLegCount = Math.min(2, activeDeadLegs.length);
    totaleCriticitaRilievi = critThermCount + critDeadLegCount;

    if (critThermCount > 0) {
      vociCalcolo.push({
        id: 'calc-crit-term',
        categoria: 'CRITICITA',
        titolo: `Anomalie termiche rilevate in Sez. 8.1 (${outOfTempRows.length} punti fuori target)`,
        formula: `+${critThermCount} punti mirati sui terminali con T ACS < ${t.acsErogazioneMinC} °C o T AFS > ${t.afsMaxC} °C`,
        punti: critThermCount,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (criterio di scelta dei punti più critici)',
        obbligatorio: false
      });
      for (const r of outOfTempRows.slice(0, critThermCount)) {
        const tAcs = parseFloat((r.tempAcs || '').replace(',', '.'));
        const isAcsCrit = !Number.isNaN(tAcs) && tAcs < t.acsErogazioneMinC;
        puntiConsigliati.push({
          id: `rec-crit-temp-${r.id}`,
          codice: `CR-T`,
          categoria: 'CRITICITA',
          categoriaLabel: 'Criticità Termica',
          etichettaPunto: `${r.puntoControllo} (verifica anomalia termica rilevata)`,
          circuito: isAcsCrit ? 'ACS' : 'AFS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: isAcsCrit
            ? `Temperatura ACS rilevata (${r.tempAcs} °C) inferiore alla soglia di ${t.acsErogazioneMinC} °C.`
            : `Temperatura AFS rilevata (${r.tempAfs} °C) superiore alla soglia di ${t.afsMaxC} °C.`
        });
      }
    }

    if (critDeadLegCount > 0) {
      vociCalcolo.push({
        id: 'calc-crit-ramimorti',
        categoria: 'CRITICITA',
        titolo: `Rami morti / linee a scarso utilizzo in Sez. 8.5 (${activeDeadLegs.length} tratti)`,
        formula: `+${critDeadLegCount} prelievi a valle / in corrispondenza dei tratti stagnanti censiti`,
        punti: critDeadLegCount,
        riferimentoNormativo: 'ISTISAN 22/32 & Linee Guida 2015 (ristagno idrico)',
        obbligatorio: false
      });
      for (const dl of activeDeadLegs.slice(0, critDeadLegCount)) {
        puntiConsigliati.push({
          id: `rec-crit-dl-${dl.id}`,
          codice: `CR-RM`,
          categoria: 'CRITICITA',
          categoriaLabel: 'Ramo Morto / Stasi',
          etichettaPunto: `${dl.ubicazione} - Erogatore limitrofo a valle (${dl.condizione === 'ramo_morto' ? 'ramo morto' : 'scarso utilizzo'})`,
          circuito: dl.linea === 'AFS' ? 'AFS' : 'ACS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: `Tratto critico censito in Sez. 8.5 (${dl.ubicazione}): campionamento mirato per escludere rilascio di biofilm a valle.`
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 5. PIOMBO (Pb) A PRIMO GETTO (D.Lgs. 18/2023 & D.Lgs. 102/2025) - SEPARATO
  // --------------------------------------------------------------------------
  let puntiPiomboConsigliati = 0;
  let motivazionePiombo = 'Nessun indizio di tubazioni in piombo: campionamento Pb non richiesto in via ordinaria.';
  if (inputs.includiPiomboDls18) {
    puntiPiomboConsigliati = inputs.numeroImpiantiAcs > 1 ? 3 : 2;
    motivazionePiombo = `Presenza/sospetto Piombo o edificio ante 1970: previsti ${puntiPiomboConsigliati} prelievi a primo getto (1 punto consegna acquedotto + ${puntiPiomboConsigliati - 1} terminale/i potabile distale dopo ristagno notturno 4–8h, limite 10 µg/L).`;
    vociCalcolo.push({
      id: 'calc-pb-dls18',
      categoria: 'PIOMBO',
      titolo: 'Monitoraggio chimico Piombo (Pb) a primo getto (separato da Legionella)',
      formula: `${puntiPiomboConsigliati} punti (consegna + terminali potabili a uso umano dopo ristagno)`,
      punti: puntiPiomboConsigliati,
      riferimentoNormativo: 'D.Lgs. 18/2023 & D.Lgs. 102/2025 (All. I Parte B)',
      obbligatorio: true
    });
  }

  // --------------------------------------------------------------------------
  // 6. TOTALI, FREQUENZA CONSIGLIATA & CONFRONTO CON SEZIONE 8.8
  // --------------------------------------------------------------------------
  const totaleMinimoNormativo =
    minimoNormativoAcs +
    (isSanitarioOrPrioritario && inputs.postiLetto > 150 ? Math.ceil((inputs.postiLetto - 150) / 100) * (inputs.numeroImpiantiAcs > 0 ? 1 : 0) : 0) +
    (inputs.repartiCriticiPresenti && inputs.numeroImpiantiAcs > 0 ? 2 : 0) +
    minimoNormativoAfs +
    (isSanitarioOrPrioritario && inputs.postiLetto > 150 && inputs.numeroImpiantiAfs > 0 ? Math.ceil((inputs.postiLetto - 150) / 100) : 0) +
    inputs.numeroTorriEvaporative +
    inputs.numeroUtaAcqua +
    inputs.numeroVascheIdromassaggio * 2;

  const totaleConsigliato = totaleAcs + totaleAfs + totaleImpiantiSpeciali + totaleCriticitaRilievi;

  // Determine frequency according to LG 2015
  const lotPrev = calculateLotPrevalence(
    data.legionellaRows || [],
    tabellaApplicata,
    data.structure?.classePriorita,
    t
  );

  let frequenzaMonitoraggio = 'Annuale (o pre-riapertura stagionale)';
  let motivazioneFrequenza = 'Struttura non sanitaria a funzionamento ordinario (LG 2015 Cap. 3.1 / 3.2: almeno annuale).';

  if (lotPrev.sogliaSuperata || lotPrev.positiviConta > 0) {
    frequenzaMonitoraggio = 'Controllo post-bonifica (48h) + Mensile per 6 mesi';
    motivazioneFrequenza = 'Rilevate positività analitiche in Sez. 8.8: le Linee Guida 2015 richiedono ricampionamento post-intervento e monitoraggio ravvicinato.';
  } else if (inputs.repartiCriticiPresenti || inputs.numeroVascheIdromassaggio > 0) {
    frequenzaMonitoraggio = 'Trimestrale (ogni 3 mesi)';
    motivazioneFrequenza = inputs.repartiCriticiPresenti
      ? 'Presenza di reparti critici / utenza altamente suscettibile (LG 2015 Cap. 3.3: controllo almeno trimestrale).'
      : 'Presenza di vasche idromassaggio ad uso collettivo (LG 2015 Cap. 3.1.2: campionamento almeno trimestrale).';
  } else if (isSanitarioOrPrioritario || inputs.numeroTorriEvaporative > 0) {
    frequenzaMonitoraggio = 'Semestrale (ogni 6 mesi)';
    motivazioneFrequenza =
      'Struttura sanitaria / prioritaria o presenza di torri evaporative (LG 2015 Cap. 3.3 e All. 3: controllo minimo semestrale).';
  } else if (data.structure?.periodoEsercizio === 'stagionale') {
    frequenzaMonitoraggio = 'Annuale prima della riapertura stagionale';
    motivazioneFrequenza = 'Esercizio stagionale: campionamento obbligatorio prima della riapertura dopo periodo di chiusura.';
  }

  const puntiInseritiSez88 = (data.legionellaRows || []).filter((r) => (r.puntoPrelievo || '').trim() !== '').length;
  const puntiPiomboInseritiSez88 = (data.leadRows || []).filter((r) => (r.puntoPrelievo || '').trim() !== '').length;
  const coperturaPercentuale =
    totaleConsigliato > 0 ? Math.min(100, Math.round((puntiInseritiSez88 / totaleConsigliato) * 100)) : 100;

  if (lotPrev.sogliaSuperata) {
    avvertenzeNormative.push(
      `Attenzione — Prevalenza lotto superata in Sez. 8.8 (${lotPrev.percentualePositivi}%): ai sensi delle LG 2015, in caso di contaminazione diffusa è necessario raddoppiare il numero di punti campionati nella verifica successiva.`
    );
  }

  const riepilogoRapido = buildSamplingQuickSummary(
    puntiConsigliati,
    inputs,
    puntiPiomboConsigliati,
    criticalLimit
  );

  return {
    effectiveInputs: inputs,
    minimoNormativoAcs,
    estensioniDimensioneAcs,
    totaleAcs,
    minimoNormativoAfs,
    estensioniDimensioneAfs,
    totaleAfs,
    totaleImpiantiSpeciali,
    totaleCriticitaRilievi,
    totaleMinimoNormativo,
    totaleConsigliato,
    puntiPiomboConsigliati,
    motivazionePiombo,
    tabellaApplicata,
    frequenzaMonitoraggio,
    motivazioneFrequenza,
    puntiInseritiSez88,
    puntiPiomboInseritiSez88,
    coperturaPercentuale,
    scostamentoMinimo: puntiInseritiSez88 - totaleMinimoNormativo,
    scostamentoConsigliato: puntiInseritiSez88 - totaleConsigliato,
    vociCalcolo,
    puntiConsigliati,
    avvertenzeNormative,
    riepilogoRapido
  };
}

export function syncRecommendedPointsToSection88(
  data: VracuChecklistData,
  plan: SamplingPointsPlan,
  mode: 'append_missing' | 'replace_empty' = 'append_missing'
): {
  updatedLegionellaRows: LegionellaSamplingRow[];
  updatedLeadRows: LeadSamplingRow[];
  addedLegionellaCount: number;
  addedLeadCount: number;
} {
  const existingRows = (data.legionellaRows || []).map((r) => ({ ...r }));
  const filledRows = existingRows.filter((r) => (r.puntoPrelievo || '').trim() !== '');
  const normalizeLabel = (s: string) => s.trim().toLowerCase();

  const workingRows: LegionellaSamplingRow[] =
    mode === 'replace_empty' ? [...filledRows] : [...existingRows];

  const existingNames = new Set(filledRows.map((r) => normalizeLabel(r.puntoPrelievo)));
  let addedLegionellaCount = 0;

  for (const pt of plan.puntiConsigliati) {
    if (existingNames.has(normalizeLabel(pt.etichettaPunto))) {
      continue;
    }

    const newRow: LegionellaSamplingRow = {
      id: `leg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}-${pt.codice}`,
      puntoPrelievo: pt.etichettaPunto,
      circuito: pt.circuito,
      tipologiaPrelievo: pt.tipologiaPrelievo,
      tempPrelievo: '',
      configurazione: pt.configurazione,
      parametroRicercato: pt.parametroRicercato,
      valoreRilevato: '',
      limiteRiferimento: pt.limiteRiferimento,
      esitoConformita: 'in_attesa'
    };

    const emptySlotIdx = workingRows.findIndex((r) => !r.puntoPrelievo || r.puntoPrelievo.trim() === '');
    if (emptySlotIdx >= 0) {
      workingRows[emptySlotIdx] = {
        ...newRow,
        id: workingRows[emptySlotIdx].id || newRow.id
      };
    } else {
      workingRows.push(newRow);
    }

    existingNames.add(normalizeLabel(pt.etichettaPunto));
    addedLegionellaCount++;
  }

  // Optionally sync Piombo points if recommended and not already present
  const existingLeadRows = (data.leadRows || []).map((r) => ({ ...r }));
  const filledLead = existingLeadRows.filter((r) => (r.puntoPrelievo || '').trim() !== '');
  const workingLead: LeadSamplingRow[] = mode === 'replace_empty' ? [...filledLead] : [...existingLeadRows];
  let addedLeadCount = 0;

  if (plan.puntiPiomboConsigliati > 0) {
    const leadTemplates = [
      'Centrale Idrica - Punto di consegna acquedotto (primo getto)',
      'Terminale potabile distale - Rubinetto acqua fredda (primo getto dopo ristagno notturno)',
      'Ala/Colonna secondaria - Rubinetto potabile piano superiore (primo getto)'
    ].slice(0, plan.puntiPiomboConsigliati);

    const existingLeadNames = new Set(filledLead.map((r) => normalizeLabel(r.puntoPrelievo)));
    for (let i = 0; i < leadTemplates.length; i++) {
      const label = leadTemplates[i];
      if (existingLeadNames.has(normalizeLabel(label))) continue;

      const row: LeadSamplingRow = {
        id: `lead-${Date.now()}-${i + 1}`,
        puntoPrelievo: label,
        circuito: 'AFS',
        tempoRistagnoOre: 'notturno (> 8h)',
        valoreRilevatoUgL: '',
        limiteUgL: '10 µg/L',
        esitoConformita: 'in_attesa',
        noteAzioni: 'Campionamento programmato ai sensi D.Lgs. 18/2023 - D.Lgs. 102/2025'
      };
      const emptyIdx = workingLead.findIndex((r) => !r.puntoPrelievo || r.puntoPrelievo.trim() === '');
      if (emptyIdx >= 0) {
        workingLead[emptyIdx] = { ...row, id: workingLead[emptyIdx].id || row.id };
      } else {
        workingLead.push(row);
      }
      existingLeadNames.add(normalizeLabel(label));
      addedLeadCount++;
    }
  }

  return {
    updatedLegionellaRows: workingRows,
    updatedLeadRows: workingLead,
    addedLegionellaCount,
    addedLeadCount
  };
}

export function createDefaultTmvAuditData(): TmvAuditData {
  const checklist: Record<string, TmvChecklistItemState> = {};
  for (const item of VRACU_SCHEMA.tmvChecklist) {
    checklist[item.id] = {
      id: item.id,
      risposta: 'NON_VERIFICATO',
      note: ''
    };
  }
  return {
    presente: 'NON_VERIFICATO',
    naMotivo: '',
    checklist,
    devices: [],
    noteGenerali: ''
  };
}

export function evaluateTmvDeviceRow(
  row: TmvDeviceRow,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): TmvDeviceEvaluation {
  const t = sanitizeAlertThresholds(thresholds);
  const anomalie: string[] = [];
  let hasCritical = false;

  const parseNum = (s: string | undefined): number | null => {
    if (!s || !s.trim()) return null;
    const n = parseFloat(s.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };

  const tAcs = parseNum(row.tempAcsMonteC);
  const tAfs = parseNum(row.tempAfsMonteC);
  const tMisc = parseNum(row.tempMiscelataC);
  const lenValle = parseNum(row.lunghezzaTrattoValleM);

  if (tAcs !== null && tAcs < t.acsErogazioneMinC) {
    hasCritical = true;
    anomalie.push(`T ACS monte ${tAcs} °C < ${t.acsErogazioneMinC} °C`);
  }
  if (tAfs !== null && tAfs > t.afsMaxC) {
    anomalie.push(`T AFS monte ${tAfs} °C > ${t.afsMaxC} °C`);
  }
  if (tMisc !== null) {
    if (tMisc > 45) {
      hasCritical = true;
      anomalie.push(`T miscelata ${tMisc} °C > 45 °C (rischio ustione / staratura)`);
    } else if (tMisc < 36 || tMisc > 43) {
      anomalie.push(`T miscelata ${tMisc} °C fuori intervallo sicuro 38–43 °C`);
    }
  }
  if (lenValle !== null && lenValle > 2.0) {
    hasCritical = true;
    anomalie.push(`Tratto a valle ${lenValle} m > 2,0 m (acqua tiepida stagnante)`);
  }
  if (row.valvoleRitegno === 'NO') {
    hasCritical = true;
    anomalie.push('Valvole di ritegno difettose / trafilamento ACS↔AFS');
  }
  if (row.puliziaFiltri === 'NO') {
    anomalie.push('Filtri a rete sporchi o non decalcificati');
  }
  if (row.testFailSafe === 'NO') {
    hasCritical = true;
    anomalie.push('Test fail-safe FALLITO (rischio ustione/guasto)');
  }

  const hasCompiledInputs = Boolean(
    row.ubicazione?.trim() ||
    tAcs !== null ||
    tAfs !== null ||
    tMisc !== null ||
    lenValle !== null ||
    !isUnverifiedState(row.valvoleRitegno) ||
    !isUnverifiedState(row.puliziaFiltri) ||
    !isUnverifiedState(row.testFailSafe)
  );

  const esito: TmvDeviceEvaluation['esito'] = hasCritical
    ? 'CRITICO'
    : anomalie.length > 0
    ? 'ATTENZIONE'
    : hasCompiledInputs
    ? 'CONFORME'
    : 'DA_COMPILARE';

  return {
    id: row.id,
    ubicazione: row.ubicazione?.trim() || 'Dispositivo senza ubicazione',
    esito,
    anomalie
  };
}

export function evaluateTmvMaintenance(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): TmvMaintenanceEvaluation {
  const t = sanitizeAlertThresholds(thresholds);
  const tmv = data.tmvAudit || createDefaultTmvAuditData();
  const presente = tmv.presente || 'NON_VERIFICATO';
  const checklistDefs = VRACU_SCHEMA.tmvChecklist;

  let siCount = 0;
  let noCount = 0;
  let naCount = 0;
  let unverifiedCount = 0;
  const noCodes: string[] = [];
  const bioImpacts: string[] = [];
  const fisImpacts: string[] = [];
  const gestImpacts: string[] = [];
  let weightedPoints = 0;
  let hasHighSeverityNo = false;
  let bumpGravityToFive = false;

  const deviceEvaluations = (tmv.devices || []).map((row) => evaluateTmvDeviceRow(row, t));
  const conformingDevices = deviceEvaluations.filter((d) => d.esito === 'CONFORME').length;
  const attentionDevices = deviceEvaluations.filter((d) => d.esito === 'ATTENZIONE').length;
  const criticalDevices = deviceEvaluations.filter((d) => d.esito === 'CRITICO').length;

  for (const def of checklistDefs) {
    const st = tmv.checklist?.[def.id];
    const ans = st?.risposta || 'NON_VERIFICATO';
    if (ans === 'SI') {
      siCount++;
    } else if (ans === 'NA') {
      naCount++;
    } else if (ans === 'NO') {
      noCount++;
      noCodes.push(def.code);
      if (def.severityWeight === 3) {
        weightedPoints += 0.55;
        hasHighSeverityNo = true;
      } else if (def.severityWeight === 2) {
        weightedPoints += 0.4;
      } else {
        weightedPoints += 0.25;
      }
      if (def.id === 'TMV-4' || def.id === 'TMV-6' || def.id === 'TMV-8') {
        bumpGravityToFive = true;
      }
      const noteText = st?.note?.trim() ? ` — ${st.note.trim()}` : '';
      const msg = `[${def.code}] ${def.title}${noteText}`;
      if (def.matrixDomain === 'microbiologico') {
        bioImpacts.push(msg);
      } else if (def.matrixDomain === 'fisico') {
        fisImpacts.push(msg);
      } else {
        gestImpacts.push(msg);
      }
    } else {
      unverifiedCount++;
    }
  }

  for (const dev of deviceEvaluations) {
    if (dev.esito === 'CRITICO') {
      weightedPoints += 0.65;
      bumpGravityToFive = true;
      bioImpacts.push(`TMV critico (${dev.ubicazione}): ${dev.anomalie.join('; ')}`);
    } else if (dev.esito === 'ATTENZIONE') {
      weightedPoints += 0.25;
      fisImpacts.push(`TMV in attenzione (${dev.ubicazione}): ${dev.anomalie.join('; ')}`);
    }
  }

  // Se l'utente ha dichiarato i TMV assenti o non applicabili senza criticità residue su unità censite
  if (presente === 'NO' || presente === 'NA') {
    return {
      presente,
      totalChecklistItems: checklistDefs.length,
      siCount: 0,
      noCount: 0,
      naCount: presente === 'NA' ? checklistDefs.length : 0,
      unverifiedCount: 0,
      noCodes: [],
      deviceCount: deviceEvaluations.length,
      conformingDevices: 0,
      attentionDevices: 0,
      criticalDevices: 0,
      deviceEvaluations,
      rischioTmvLivello: 'NON_PRESENTE',
      rischioTmvLabel: presente === 'NO' ? 'TMV Assenti nella struttura' : 'TMV Non Applicabili (N.A.)',
      deltaProbPoints: 0,
      bumpGravityToFive: false,
      suggestedThreeStageP0: 2,
      suggestedThreeStageC: 3,
      bioImpacts: [],
      fisImpacts: [],
      gestImpacts: [],
      recommendedActionIds: [],
      correlationSummary:
        presente === 'NO'
          ? 'Valvole termostatiche / miscelatori assenti in impianto: nessun incremento sul punteggio della matrice di rischio.'
          : 'Check-list TMV impostata su N.A.: nessun contributo incrementale alla matrice ISTISAN.'
    };
  }

  const hasAnySignal =
    presente === 'SI' ||
    siCount > 0 ||
    noCount > 0 ||
    naCount > 0 ||
    deviceEvaluations.some((d) => d.esito !== 'DA_COMPILARE');

  if (!hasAnySignal) {
    return {
      presente: 'NON_VERIFICATO',
      totalChecklistItems: checklistDefs.length,
      siCount,
      noCount,
      naCount,
      unverifiedCount,
      noCodes,
      deviceCount: deviceEvaluations.length,
      conformingDevices,
      attentionDevices,
      criticalDevices,
      deviceEvaluations,
      rischioTmvLivello: 'NON_VERIFICATO',
      rischioTmvLabel: 'Da verificare',
      deltaProbPoints: 0,
      bumpGravityToFive: false,
      suggestedThreeStageP0: 3,
      suggestedThreeStageC: 2,
      bioImpacts: [],
      fisImpacts: [],
      gestImpacts: [],
      recommendedActionIds: [],
      correlationSummary: 'Compila la presenza e le verifiche manutentive TMV per correlare il contributo alla matrice ISTISAN 5×5 e PSA 3 stadi.'
    };
  }

  const deltaProbPoints = Math.min(2.6, Math.round(weightedPoints * 100) / 100);

  let rischioTmvLivello: TmvRiskLevel = 'BASSO';
  let rischioTmvLabel = 'Rischio TMV Basso (Manutenzione Conforme)';
  if (criticalDevices > 0 || deltaProbPoints >= 1.2 || noCount >= 3 || (hasHighSeverityNo && noCount >= 2)) {
    rischioTmvLivello = 'ALTO';
    rischioTmvLabel = `Rischio TMV Alto (${noCount} voci NO · ${criticalDevices} dispositivi critici)`;
  } else if (deltaProbPoints > 0 || noCount > 0 || attentionDevices > 0) {
    rischioTmvLivello = 'MEDIO';
    rischioTmvLabel = `Rischio TMV Medio (${noCount} voci NO · ${attentionDevices} in attenzione)`;
  } else if (siCount === 0 && naCount === 0 && conformingDevices === 0) {
    rischioTmvLivello = 'NON_VERIFICATO';
    rischioTmvLabel = 'Verifica TMV parziale (voci ancora non verificate)';
  }

  const suggestedThreeStageP0 =
    rischioTmvLivello === 'ALTO'
      ? deltaProbPoints >= 1.8
        ? 5
        : 4
      : rischioTmvLivello === 'MEDIO'
      ? 3
      : 2;

  const suggestedThreeStageC: 1 | 2 | 3 =
    rischioTmvLivello === 'ALTO' ? 1 : rischioTmvLivello === 'MEDIO' ? 2 : 3;

  const recommendedSet = new Set<string>();
  const chk = tmv.checklist || {};
  const anyDeviceRitegnoOrFilterNo = (tmv.devices || []).some(
    (d) => d.valvoleRitegno === 'NO' || d.puliziaFiltri === 'NO'
  );
  const anyDeviceSafetyOrTempFail = (tmv.devices || []).some((d) => {
    const ev = evaluateTmvDeviceRow(d, t);
    return d.testFailSafe === 'NO' || ev.esito === 'CRITICO' || ev.anomalie.some((a) => a.includes('Tratto') || a.includes('miscelata') || a.includes('ACS'));
  });

  if (chk['TMV-6']?.risposta === 'NO' || chk['TMV-7']?.risposta === 'NO' || anyDeviceRitegnoOrFilterNo) {
    recommendedSet.add('AC-TERM-TMV-01');
  }
  if (
    chk['TMV-2']?.risposta === 'NO' ||
    chk['TMV-4']?.risposta === 'NO' ||
    chk['TMV-5']?.risposta === 'NO' ||
    chk['TMV-8']?.risposta === 'NO' ||
    anyDeviceSafetyOrTempFail
  ) {
    recommendedSet.add('AC-TERM-TMV-02');
  }

  const correlationSummary =
    rischioTmvLivello === 'BASSO'
      ? `Manutenzione TMV conforme (${siCount}/${checklistDefs.length} check Sì, ${conformingDevices} dispositivi regolari): nessun aggravio su ISTISAN (+0,00 p.ti P), barriera terminali C=${suggestedThreeStageC}.`
      : rischioTmvLivello === 'NON_VERIFICATO'
      ? `TMV presenti in struttura: completare le ${unverifiedCount} verifiche ancora in "Non verificato" per consolidare la correlazione con la matrice.`
      : `Correlazione attiva con Matrice di Rischio: +${deltaProbPoints.toFixed(2)} p.ti su Probabilità ISTISAN 5×5${bumpGravityToFive ? ' (potenziale G=5 su utenza fragile)' : ''} · Nodo 5 PSA 3-Stadi suggerito P₀=${suggestedThreeStageP0}, C=${suggestedThreeStageC}.`;

  return {
    presente,
    totalChecklistItems: checklistDefs.length,
    siCount,
    noCount,
    naCount,
    unverifiedCount,
    noCodes,
    deviceCount: deviceEvaluations.length,
    conformingDevices,
    attentionDevices,
    criticalDevices,
    deviceEvaluations,
    rischioTmvLivello,
    rischioTmvLabel,
    deltaProbPoints,
    bumpGravityToFive,
    suggestedThreeStageP0,
    suggestedThreeStageC,
    bioImpacts,
    fisImpacts,
    gestImpacts,
    recommendedActionIds: Array.from(recommendedSet),
    correlationSummary
  };
}

export function applyTmvCorrelationToThreeStageNodes(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): ThreeStageRiskNode[] {
  const tmvEval = evaluateTmvMaintenance(data, thresholds);
  const nodes = (
    Array.isArray(data.threeStageRiskNodes) && data.threeStageRiskNodes.length > 0
      ? data.threeStageRiskNodes
      : createDefaultThreeStageNodes()
  ).map((raw) => ({ ...raw }));

  const cleanTag = (text: string): string => {
    const idx = text.indexOf(' [Correlazione TMV:');
    return idx >= 0 ? text.substring(0, idx).trim() : text.trim();
  };

  return nodes.map((node) => {
    if (node.nodoId !== 'nodo-5') {
      return recalculateThreeStageNode(node);
    }

    const baseHazard = cleanTag(node.descrizionePericolo || '');
    const baseControl = cleanTag(node.misuraControllo || '');
    const baseAction = cleanTag(node.azioneMiglioramento || '');

    let updatedHazard = baseHazard;
    let updatedControl = baseControl;
    let updatedAction = baseAction;
    let nextP0 = node.probabilitaIniziale;
    let nextC = node.efficaciaControlloC;

    if (tmvEval.rischioTmvLivello === 'ALTO' || tmvEval.rischioTmvLivello === 'MEDIO') {
      nextP0 = Math.max(node.probabilitaIniziale, tmvEval.suggestedThreeStageP0);
      nextC = Math.min(node.efficaciaControlloC, tmvEval.suggestedThreeStageC) as 1 | 2 | 3;
      const critLabel = [...tmvEval.noCodes, ...tmvEval.deviceEvaluations.filter((d) => d.esito === 'CRITICO').map((d) => d.ubicazione)]
        .slice(0, 4)
        .join(', ');
      updatedHazard = `${baseHazard} [Correlazione TMV: ${tmvEval.rischioTmvLivello}${critLabel ? ' — ' + critLabel : ''}]`;
      updatedControl = `${baseControl} [Correlazione TMV: controlli parziali/carenti, C=${nextC}]`;
      updatedAction = `${baseAction} [Correlazione TMV: taratura 38-43 °C, pulizia filtri, test fail-safe e tratto a valle <= 2 m]`;
    } else if (tmvEval.rischioTmvLivello === 'BASSO') {
      nextP0 = Math.min(node.probabilitaIniziale, tmvEval.suggestedThreeStageP0);
      nextC = 3;
      updatedHazard = `${baseHazard} [Correlazione TMV: conforme (${tmvEval.siCount}/${tmvEval.totalChecklistItems} check)]`;
      updatedControl = `${baseControl} [Correlazione TMV: manutenzione/taratura verificata]`;
    }

    return recalculateThreeStageNode({
      ...node,
      descrizionePericolo: updatedHazard,
      misuraControllo: updatedControl,
      azioneMiglioramento: updatedAction,
      probabilitaIniziale: nextP0,
      efficaciaControlloC: nextC
    });
  });
}





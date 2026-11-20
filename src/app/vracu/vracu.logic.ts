import {
  AlertThresholdsPreferences,
  AnalyticalCasesState,
  AnalyticalConfirmationState,
  AnalyticalEvaluationInput,
  AnalyticalTableEvaluation,
  AnalyticalTableId,
  ControlMeasureEffectiveness,
  CorrectiveActionCatalogItem,
  CriticalLodBandId,
  DiagnosticIssue,
  DisinfectionKinetics,
  FourState,
  FrItemState,
  ImprovementImplementationStatus,
  InternalNonPriorityClass,
  IstisanHazardVector,
  IstisanMatrixRiskLevel,
  IstisanRiskAssessment,
  IstisanRiskLevel,
  LeadSamplingAssessment,
  LeadSamplingRow,
  LegionellaSamplingRow,
  LotPrevalenceAssessment,
  MaterialBiocideCompatibilityItem,
  MultiPlantAnalyticalEvaluation,
  NormativePriorityClass,
  PlantPresenceFourState,
  PriorityClass,
  PriorityClassificationSummary,
  PriorityStructureSubtype,
  RecommendedSamplingPoint,
  RiskEvaluation,
  SampleSystemScope,
  SamplingCalculationLine,
  SamplingCalculatorConfig,
  SamplingGlobalSummary,
  SamplingPointsPlan,
  SamplingPointStatus,
  SamplingQuickSummaryItem,
  SamplingRegime,
  SelectedCorrectiveAction,
  StructureIdentification,
  Table11BandId,
  Table6BandId,
  Table7BandId,
  Table8BandId,
  Table8SeparatedActions,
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
import {
  CORRECTIVE_ACTIONS_CATALOG,
  DEFAULT_ALERT_THRESHOLDS,
  INTERNAL_NON_PRIORITY_CLASS_DEFS,
  PRIORITY_CLASSES_ALLEGATO_VIII,
  PRIORITY_STRUCTURE_SUBTYPES,
  VRACU_SCHEMA
} from './vracu.constants';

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

function classifyAllegato12Threshold(
  plantId: 'FR_AF' | 'FR_AC' | 'FR_TC' | 'FR_IA' | 'FR_ALTRI',
  noCount: number
): { level: 'VERDE' | 'GIALLO' | 'ROSSO'; baseLabel: string } {
  if (plantId === 'FR_AF' || plantId === 'FR_AC') {
    // Allegato 12 LG 7 maggio 2015: ≤ 1 NO = 1/3 verde | 2–4 NO = 2/3 giallo | ≥ 5 NO = 3/3 rosso
    if (noCount >= 5) return { level: 'ROSSO', baseLabel: '3 / 3 rosso' };
    if (noCount >= 2) return { level: 'GIALLO', baseLabel: '2 / 3 giallo' };
    return { level: 'VERDE', baseLabel: '1 / 3 verde' };
  }
  if (plantId === 'FR_TC') {
    // Torri evaporative (3 voci): ≤ 1 NO = 1/3 verde | 2 NO = 2/3 giallo | 3 NO = 3/3 rosso
    if (noCount >= 3) return { level: 'ROSSO', baseLabel: '3 / 3 rosso' };
    if (noCount === 2) return { level: 'GIALLO', baseLabel: '2 / 3 giallo' };
    return { level: 'VERDE', baseLabel: '1 / 3 verde' };
  }
  if (plantId === 'FR_IA') {
    // Impianti aeraulici (2 voci): 0 NO = 1/3 verde | 1 NO = 2/3 giallo | 2 NO = 3/3 rosso
    if (noCount >= 2) return { level: 'ROSSO', baseLabel: '3 / 3 rosso' };
    if (noCount === 1) return { level: 'GIALLO', baseLabel: '2 / 3 giallo' };
    return { level: 'VERDE', baseLabel: '1 / 3 verde' };
  }
  // Altri impianti (FR_ALTRI): 0 NO = 1/3 verde | ≥ 1 NO = 3/3 rosso (giallo non previsto)
  if (noCount >= 1) return { level: 'ROSSO', baseLabel: '3 / 3 rosso' };
  return { level: 'VERDE', baseLabel: '1 / 3 verde' };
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

  const totalItems = plantDef.factors.length;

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
      naCount: totalItems,
      nonVerificatoCount: 0,
      unansweredCount: 0,
      applicableCount: 0,
      answeredApplicableCount: 0,
      totalItems,
      completionPercentage: 100,
      noCodes: [],
      level: 'NON_PRESENTE',
      levelLabel:
        plantPresence === 'NA' || plantPresence === 'na'
          ? 'Non applicabile (N.A.)'
          : 'Impianto non presente',
      isDefinitive: true,
      provisionalLevel: null,
      provisionalLevelLabel: null,
      definitiveLevelImpossible: false,
      definitiveLevelImpossibleReason: null,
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
      nonVerificatoCount: totalItems,
      unansweredCount: totalItems,
      applicableCount: totalItems,
      answeredApplicableCount: 0,
      totalItems,
      completionPercentage: 0,
      noCodes: [],
      level: 'NON_VALUTABILE',
      levelLabel: 'Non verificato — livello non attribuibile',
      isDefinitive: false,
      provisionalLevel: null,
      provisionalLevelLabel: null,
      definitiveLevelImpossible: true,
      definitiveLevelImpossibleReason:
        "Impossibile attribuire un livello definitivo: presenza dell'impianto non ancora verificata.",
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300'
    };
  }

  let siCount = 0;
  let noCount = 0;
  let naCount = 0;
  let nonVerificatoCount = 0;
  const noCodes: string[] = [];

  for (const factor of plantDef.factors) {
    const ans = answers?.[factor.code]?.risposta;
    if (ans === 'SI') {
      siCount++;
    } else if (ans === 'NO') {
      noCount++;
      noCodes.push(factor.code);
    } else if (ans === 'NA') {
      naCount++;
    } else {
      // NON_VERIFICATO, stringa vuota o risposta mancante: MAI trattata come SI
      nonVerificatoCount++;
    }
  }

  const applicableCount = totalItems - naCount;
  const answeredApplicableCount = siCount + noCount;
  const resolvedCount = siCount + noCount + naCount;
  const completionPercentage =
    nonVerificatoCount === 0
      ? 100
      : resolvedCount === 0
      ? 0
      : Math.min(99, Math.round((resolvedCount / totalItems) * 100));

  // Caso A: Tutte le voci dichiarate N.A. e nessuna voce non verificata
  if (naCount === totalItems && nonVerificatoCount === 0) {
    return {
      siCount,
      noCount,
      naCount,
      nonVerificatoCount: 0,
      unansweredCount: 0,
      applicableCount: 0,
      answeredApplicableCount: 0,
      totalItems,
      completionPercentage: 100,
      noCodes,
      level: 'NON_PRESENTE',
      levelLabel:
        plantId === 'FR_ALTRI' ? 'Nessun altro impianto presente' : 'Non applicabile (N.A.)',
      isDefinitive: true,
      provisionalLevel: null,
      provisionalLevelLabel: null,
      definitiveLevelImpossible: false,
      definitiveLevelImpossibleReason: null,
      badgeClass: 'bg-stone-100 text-stone-600 border border-stone-300'
    };
  }

  // Caso B: Risposte applicabili mancanti (NON_VERIFICATO > 0)
  // Regola tassativa: non attribuire MAI un livello finale verde né definitivo se mancano risposte applicabili.
  if (nonVerificatoCount > 0) {
    if (answeredApplicableCount === 0) {
      return {
        siCount,
        noCount,
        naCount,
        nonVerificatoCount,
        unansweredCount: nonVerificatoCount,
        applicableCount,
        answeredApplicableCount: 0,
        totalItems,
        completionPercentage,
        noCodes,
        level: 'NON_VALUTABILE',
        levelLabel: 'Non verificato — livello non attribuibile',
        isDefinitive: false,
        provisionalLevel: null,
        provisionalLevelLabel: null,
        definitiveLevelImpossible: true,
        definitiveLevelImpossibleReason: `Impossibile attribuire un livello definitivo: ${nonVerificatoCount} su ${applicableCount} voci applicabili risultano in stato «Non verificato».`,
        badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300'
      };
    }

    const provisional = classifyAllegato12Threshold(plantId, noCount);
    const provisionalLevelLabel =
      provisional.level === 'ROSSO'
        ? `${provisional.baseLabel} (provvisorio — soglia critica già raggiunta)`
        : provisional.level === 'GIALLO'
        ? `${provisional.baseLabel} (provvisorio — può peggiorare a rosso)`
        : `${provisional.baseLabel} (provvisorio sulle sole voci verificate — non definitivo)`;

    const definitiveLevelImpossibleReason =
      provisional.level === 'ROSSO'
        ? `Impossibile attribuire un livello definitivo completo: mancano ${nonVerificatoCount} risposta/e applicabili («Non verificato»). Soglia critica 3 / 3 rosso già raggiunta in via provvisoria.`
        : `Impossibile attribuire un livello definitivo: mancano ${nonVerificatoCount} risposta/e applicabili («Non verificato»). Le risposte mancanti non sono considerate Sì.`;

    const badgeClass =
      provisional.level === 'ROSSO'
        ? 'bg-red-50 text-red-800 border border-red-300 font-semibold'
        : provisional.level === 'GIALLO'
        ? 'bg-amber-50 text-amber-900 border border-amber-300 font-semibold'
        : 'bg-slate-100 text-slate-800 border border-slate-300 font-semibold';

    return {
      siCount,
      noCount,
      naCount,
      nonVerificatoCount,
      unansweredCount: nonVerificatoCount,
      applicableCount,
      answeredApplicableCount,
      totalItems,
      completionPercentage,
      noCodes,
      level: 'NON_VALUTABILE',
      levelLabel: 'Incompleto — livello definitivo non attribuibile',
      isDefinitive: false,
      provisionalLevel: provisional.level,
      provisionalLevelLabel,
      definitiveLevelImpossible: true,
      definitiveLevelImpossibleReason,
      badgeClass
    };
  }

  // Caso C: Tutte le voci applicabili verificate (nonVerificatoCount === 0) -> livello definitivo Allegato 12
  const definitive = classifyAllegato12Threshold(plantId, noCount);
  const badgeClass =
    definitive.level === 'ROSSO'
      ? 'bg-red-50 text-red-800 border border-red-400 font-semibold'
      : definitive.level === 'GIALLO'
      ? 'bg-amber-50 text-amber-800 border border-amber-400 font-semibold'
      : 'bg-emerald-50 text-emerald-800 border border-emerald-300';

  return {
    siCount,
    noCount,
    naCount,
    nonVerificatoCount: 0,
    unansweredCount: 0,
    applicableCount,
    answeredApplicableCount,
    totalItems,
    completionPercentage: 100,
    noCodes,
    level: definitive.level,
    levelLabel: definitive.baseLabel,
    isDefinitive: true,
    provisionalLevel: null,
    provisionalLevelLabel: null,
    definitiveLevelImpossible: false,
    definitiveLevelImpossibleReason: null,
    badgeClass
  };
}

/**
 * Matrice semi-quantitativa P × G conforme ai Rapporti ISTISAN 22/32 (Tabella 6).
 * Colonne: Gravità G = 1, 2, 3, 4, 5.
 * Righe: Probabilità P = 5, 4, 3, 2, 1.
 * B = Basso, M = Medio, A = Alto, E = Elevato.
 */
export const ISTISAN_TABLE_6_MATRIX: Record<
  1 | 2 | 3 | 4 | 5,
  readonly [
    IstisanMatrixRiskLevel,
    IstisanMatrixRiskLevel,
    IstisanMatrixRiskLevel,
    IstisanMatrixRiskLevel,
    IstisanMatrixRiskLevel
  ]
> = {
  5: ['MEDIO', 'ALTO', 'ALTO', 'ELEVATO', 'ELEVATO'],
  4: ['MEDIO', 'MEDIO', 'ALTO', 'ALTO', 'ELEVATO'],
  3: ['BASSO', 'MEDIO', 'MEDIO', 'ALTO', 'ELEVATO'],
  2: ['BASSO', 'BASSO', 'MEDIO', 'ALTO', 'ALTO'],
  1: ['BASSO', 'BASSO', 'BASSO', 'MEDIO', 'ALTO']
};

export function parseScore1to5(val: number | null | undefined): (1 | 2 | 3 | 4 | 5) | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  const rounded = Math.round(val);
  if (rounded < 1 || rounded > 5) return null;
  return rounded as 1 | 2 | 3 | 4 | 5;
}

export function classifyIstisanMatrixCell(
  p: number | null | undefined,
  g: number | null | undefined
): IstisanRiskLevel {
  const validP = parseScore1to5(p);
  const validG = parseScore1to5(g);
  if (!validP || !validG) return 'INCOMPLETO';
  return ISTISAN_TABLE_6_MATRIX[validP][validG - 1];
}

export function getIstisanRiskRank(level: IstisanRiskLevel): number {
  switch (level) {
    case 'ELEVATO':
      return 4;
    case 'ALTO':
      return 3;
    case 'MEDIO':
      return 2;
    case 'BASSO':
      return 1;
    case 'INCOMPLETO':
    default:
      return 0;
  }
}

export function getIstisanLevelShortCode(level: IstisanRiskLevel): 'B' | 'M' | 'A' | 'E' | '?' {
  switch (level) {
    case 'BASSO':
      return 'B';
    case 'MEDIO':
      return 'M';
    case 'ALTO':
      return 'A';
    case 'ELEVATO':
      return 'E';
    default:
      return '?';
  }
}

export function getIstisanLevelDisplayLabel(level: IstisanRiskLevel): string {
  switch (level) {
    case 'BASSO':
      return 'Basso (B)';
    case 'MEDIO':
      return 'Medio (M)';
    case 'ALTO':
      return 'Alto (A)';
    case 'ELEVATO':
      return 'Elevato (E)';
    default:
      return 'VALUTAZIONE INCOMPLETA - NECESSARIA VERIFICA DEL TECNICO';
  }
}

export function formatControlEffectivenessLabel(eff?: ControlMeasureEffectiveness | null): string {
  switch (eff) {
    case 'EFFICACE':
      return 'Efficace';
    case 'PARZIALMENTE_EFFICACE':
      return 'Parzialmente efficace';
    case 'INEFFICACE':
      return 'Inefficace';
    case 'NON_VERIFICATA':
    default:
      return 'Non verificata';
  }
}

export function formatImprovementStatusLabel(status?: ImprovementImplementationStatus | null): string {
  switch (status) {
    case 'PROGRAMMATA':
      return 'Programmata';
    case 'IN_CORSO':
      return 'In corso';
    case 'REALIZZATA_VERIFICATA':
      return 'Realizzata e verificata';
    case 'NON_PREVISTA':
    default:
      return 'Non prevista';
  }
}

export const INCOMPLETE_EVALUATION_MESSAGE = 'VALUTAZIONE INCOMPLETA - NECESSARIA VERIFICA DEL TECNICO';

export function calculateIstisanRisk(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): IstisanRiskAssessment {
  const t = sanitizeAlertThresholds(thresholds);
  const criticalPointsBio: string[] = [];
  const criticalPointsChim: string[] = [];
  const criticalPointsFis: string[] = [];
  const criticalPointsGest: string[] = [];

  // 1. Raccolta osservazioni oggettive dai rilievi (NESSUN coefficiente di ponderazione arbitrario sommato)
  const cwLead = normalizeLeadPipeState(data.coldWater?.presenzaTubazioniPiombo);
  const hwLead = normalizeLeadPipeState(data.hotWater?.presenzaTubazioniPiombo);
  const leadPipesPresent = cwLead === 'accertata' || hwLead === 'accertata';
  const leadPipesSuspected = cwLead === 'sospetta' || hwLead === 'sospetta';
  const leadSamplingExceeded = (data.leadRows || []).some(
    (r) =>
      r.esitoConformita === 'superamento' ||
      evaluateSampleConformity(r.valoreRilevatoUgL || '', r.limiteUgL || '10 µg/L', true) === 'superamento'
  );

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

  const tempAcsOutOfRange = data.frAnswers['FR.AC.6']?.risposta === 'NO' || data.frAnswers['FR.AC.7']?.risposta === 'NO';
  const tempAfsOutOfRange = data.frAnswers['FR.AF.5']?.risposta === 'NO' || data.frAnswers['FR.AF.6']?.risposta === 'NO';
  const sez8TempOutOfRange = (data.temperatureRows || []).some((r) => {
    const tAcs = parseFloat((r.tempAcs || '').replace(',', '.'));
    const tAfs = parseFloat((r.tempAfs || '').replace(',', '.'));
    return (!Number.isNaN(tAcs) && tAcs < t.acsErogazioneMinC) || (!Number.isNaN(tAfs) && tAfs > t.afsMaxC);
  });
  const sez8RicircoloCritico =
    !data.ricircoloNonPresente &&
    (data.ricircoloRows || []).some((r) => {
      const tRit = parseFloat((r.tempRitorno || '').replace(',', '.'));
      if (!Number.isNaN(tRit)) {
        return tRit < t.acsRicircoloMinC;
      }
      return r.esito === 'CRITICO_LT_50';
    });

  if (tempAcsOutOfRange || tempAfsOutOfRange || sez8TempOutOfRange || sez8RicircoloCritico) {
    criticalPointsBio.push(
      `Temperature erogazione/accumulo/ricircolo fuori soglia (soglie allerta: ACS < ${t.acsErogazioneMinC} °C, Ricircolo < ${t.acsRicircoloMinC} °C o AFS > ${t.afsMaxC} °C)`
    );
  }

  const defaultOrdLimit = getDefaultLegionellaLimit(
    data.structure?.tabellaRiferimento || 'TABELLA_6',
    data.structure?.repartiCriticiPartoAcqua,
    t,
    data.structure?.legionellaMetodoLoDUfcL
  );
  const legionellaRows = (data.legionellaRows || []).filter((r) => r.puntoPrelievo && r.puntoPrelievo.trim() !== '');
  const legionellaExceededCount = legionellaRows.filter((r) => {
    const esito =
      evaluateSampleConformity(r.valoreRilevato || '', r.limiteRiferimento || defaultOrdLimit, false, t) ||
      r.esitoConformita;
    return esito === 'superamento';
  }).length;
  const multiPlantEval = evaluateAnalyticalResultsForSurvey(data, t);
  const mainAnalytical = multiPlantEval.valutazionePrincipale;
  const hasAnalyticalPositive = legionellaExceededCount > 0 || mainAnalytical.numeroCampioniPositivi > 0;
  if (hasAnalyticalPositive) {
    const critPtsCount = Math.max(legionellaExceededCount, mainAnalytical.numeroCampioniPositivi);
    criticalPointsBio.push(
      mainAnalytical.severitaEsito === 'CRITICO' || mainAnalytical.severitaEsito === 'AZIONE_RICHIESTA'
        ? `NON CONFORMITÀ ANALITICA LEGIONELLA (${mainAnalytical.tabellaTitolo} — ${mainAnalytical.fasciaLabel}: ${critPtsCount}/${Math.max(1, mainAnalytical.numeroCampioniValidi)} punti positivi, ${mainAnalytical.percentualePositivita.toFixed(1)}%)`
        : `Positività analitica Legionella spp. su ${critPtsCount} punto/i di prelievo (${mainAnalytical.fasciaLabel})`
    );
  }

  const deadLegsPresent =
    data.frAnswers['FR.AF.2']?.risposta === 'NO' ||
    data.frAnswers['FR.AC.3']?.risposta === 'NO' ||
    (data.ramiMortiRows || []).some((r) => r.condizione === 'ramo_morto' && r.ubicazione.trim() !== '');
  if (deadLegsPresent) {
    criticalPointsBio.push('Presenza di rami morti o linee a flusso rallentato non eliminate');
    criticalPointsFis.push('Tratti di conduttura con ristagno e assenza di ricircolo attivo');
  }

  if (
    data.frAnswers['FR.AF.1']?.risposta === 'NO' ||
    data.sez7Answers['A9']?.risposta === 'NO' ||
    data.sez7Answers['A10']?.risposta === 'NO'
  ) {
    criticalPointsFis.push('Stoccaggio AFS con depositi visibili o pulizia periodica non documentata');
  }
  if (
    data.frAnswers['FR.AC.1']?.risposta === 'NO' ||
    data.frAnswers['FR.AC.2']?.risposta === 'NO' ||
    data.sez7Answers['B12']?.risposta === 'NO'
  ) {
    criticalPointsFis.push('Accumuli ACS con spurgo di fondo o disinfezione semestrale assenti');
  }

  if (data.structure?.sistemaDisinfezione === 'NO' && totalFrNoPotabile >= 2) {
    criticalPointsGest.push('Assenza di sistema di disinfezione o barriera di controllo alternativa in continuo');
  }
  if (data.disinfectionKinetics?.includiNelReport && data.disinfectionKinetics?.condizioneInefficaciaRilevata) {
    criticalPointsBio.push('Cinetica di disinfezione c × t o pH non efficace rispetto al biofilm');
  }
  if (data.sez7Answers['C1']?.risposta === 'NO' || data.sez7Answers['C2']?.risposta === 'NO') {
    criticalPointsGest.push('Filtri con sedimenti o cartucce prive di sostituzione programmata');
  }

  if (leadSamplingExceeded) {
    criticalPointsChim.push(
      'SUPERAMENTO limite Piombo (Pb) a primo getto (> 10 µg/L): non conformità ai sensi del D.Lgs. 18/2023 e D.Lgs. 102/2025'
    );
  } else if (leadPipesPresent) {
    criticalPointsChim.push('Presenza accertata di condutture/raccordi in piombo (Pb): rischio cronico di cessione metallica');
  } else if (leadPipesSuspected || data.coldWater?.epocaCostruzioneEdificio === 'ante_1970') {
    criticalPointsChim.push(
      'Edificio storico (ante-1970) o presenza sospetta di piombo: necessario monitoraggio a primo getto'
    );
  }

  if (data.structure?.remfa?.conformitaDm174 === 'NO') {
    criticalPointsChim.push('Materiali a contatto non conformi al D.M. 174/2004 (rischio cessione)');
  }
  if (data.structure?.remfa?.archiviazione5Anni === 'NO') {
    criticalPointsGest.push(
      'Mancata conservazione digitale quinquennale (5 anni) delle dichiarazioni di conformità e fatture ReMaF'
    );
  }

  const zincPipes =
    data.coldWater?.materialeCondutture?.acciaioZincato || data.hotWater?.materialeCondutture?.acciaioZincato;
  if (zincPipes && data.sez7Answers['D9']?.risposta === 'NO') {
    criticalPointsChim.push('Condutture in acciaio zincato con segni visibili di corrosione o possibile cessione metalli');
  }
  if (data.sez7Answers['A11']?.risposta === 'NO') {
    criticalPointsChim.push('Disconnettore di rete idrica municipale assente al punto di consegna (DM 25/2012 / UNI EN 1717)');
  }
  if (data.sez7Answers['C10']?.risposta === 'NO') {
    criticalPointsChim.push('Utilizzo di formulati non idonei o polifosfati non conformi alle acque potabili');
  }

  const tmvEval = evaluateTmvMaintenance(data, t);
  if (tmvEval.rischioTmvLivello === 'ALTO' || tmvEval.rischioTmvLivello === 'MEDIO') {
    criticalPointsBio.push(...tmvEval.bioImpacts);
    criticalPointsFis.push(...tmvEval.fisImpacts);
    criticalPointsGest.push(...tmvEval.gestImpacts);
  }

  if (data.sez7Answers['F6']?.risposta === 'NO') {
    criticalPointsBio.push('Segnalati casi pregressi di legionellosi o anomalie sanitarie pregresse (Sez. 7 F6 = NO)');
  }

  const isTmvUnverified =
    !data.tmvAudit ||
    (isUnverifiedState(data.tmvAudit.presente) &&
      tmvEval.noCount === 0 &&
      tmvEval.siCount === 0 &&
      tmvEval.deviceCount === 0);

  const hasAnyFrVerified = VRACU_SCHEMA.section5.some((p) =>
    p.factors.some((f) => !isUnverifiedState(data.frAnswers[f.code]?.risposta))
  );
  const hasAnySez7Verified = VRACU_SCHEMA.section7.some(
    (item) => !isUnverifiedState(data.sez7Answers[item.cod]?.risposta)
  );
  const isStructureVerified = Boolean(data.structure?.tipologia || data.structure?.sottotipoPrioritario);

  const isSurveyCompletelyUnverified =
    !isStructureVerified &&
    !data.structure?.classePriorita &&
    !hasAnyFrVerified &&
    !hasAnySez7Verified &&
    legionellaRows.length === 0 &&
    (data.leadRows || []).filter((r) => r.puntoPrelievo?.trim()).length === 0 &&
    isTmvUnverified;

  if (
    !isSurveyCompletelyUnverified &&
    (!data.general?.gidi?.denominazioneReferente || data.general.gidi.denominazioneReferente.trim() === '')
  ) {
    criticalPointsGest.push('Gestore della Distribuzione Idrica Interna (GIDI) non formalmente nominato o registrato');
  }
  if (data.structure?.registroIgiene === 'NO' || data.sez7Answers['F2']?.risposta === 'NO') {
    criticalPointsGest.push("Registro d'igiene e manutenzione assente o non tracciabile");
  }
  if (data.structure?.pianoGestione === 'NO' || data.sez7Answers['F1']?.risposta === 'NO') {
    criticalPointsGest.push("Piano di sicurezza dell'acqua (PSA / autocontrollo) non implementato");
  }
  if (data.sez7Answers['F5']?.risposta === 'NO') {
    criticalPointsGest.push('Personale tecnico privo di formazione documentata sulla prevenzione del rischio idrico');
  }

  // 2. Valutazione per singolo evento pericoloso secondo Matrice Tabella 6 ISTISAN 22/32
  // Gli esempi dimostrativi (isExample === true) non concorrono mai alla valutazione reale.
  const evaluatedNodes = (data.threeStageRiskNodes || [])
    .filter((n) => !n.isExample)
    .map(recalculateThreeStageNode);
  const eventiTotaliCount = evaluatedNodes.length;
  const eventiIncompleti = evaluatedNodes.filter((n) => !n.valutazioneCompleta);
  const eventiIncompletiCount = eventiIncompleti.length;

  // Eventi che possiedono almeno una valutazione P x G determinata (preferendo la rivalutazione P_riv x G_riv; in subordine R_0)
  interface RankedNode {
    node: ThreeStageRiskNode;
    p: number;
    g: number;
    r: number;
    level: IstisanRiskLevel;
    stageLabel: string;
  }

  const rankedEvents: RankedNode[] = [];
  for (const node of evaluatedNodes) {
    if (
      node.probabilitaRivalutata &&
      node.gravitaRivalutata &&
      node.rischioResiduo !== null &&
      node.livelloResiduo !== 'INCOMPLETO'
    ) {
      rankedEvents.push({
        node,
        p: node.probabilitaRivalutata,
        g: node.gravitaRivalutata,
        r: node.rischioResiduo,
        level: node.livelloResiduo,
        stageLabel: 'Rivalutazione post-verifiche'
      });
    } else if (
      node.probabilitaIniziale &&
      node.gravitaIniziale &&
      node.rischioIniziale !== null &&
      node.livelloIniziale !== 'INCOMPLETO'
    ) {
      rankedEvents.push({
        node,
        p: node.probabilitaIniziale,
        g: node.gravitaIniziale,
        r: node.rischioIniziale,
        level: node.livelloIniziale,
        stageLabel: 'Rischio iniziale (rivalutazione da completare)'
      });
    }
  }

  rankedEvents.sort((a, b) => {
    const rankDiff = getIstisanRiskRank(b.level) - getIstisanRiskRank(a.level);
    if (rankDiff !== 0) return rankDiff;
    if (b.r !== a.r) return b.r - a.r;
    return b.g - a.g;
  });

  const worstRanked = rankedEvents[0] || null;
  const eventiEvaluatiCount = rankedEvents.length;

  const motiviIncompletezza: string[] = [];
  if (isSurveyCompletelyUnverified) {
    motiviIncompletezza.push('Sopralluogo non ancora compilato (struttura, fattori di rischio e rilievi risultano non verificati).');
  } else {
    if (!isStructureVerified) {
      motiviIncompletezza.push('Tipologia specifica della struttura non indicata in Sezione 2.');
    }
    if (!hasAnyFrVerified && !hasAnySez7Verified) {
      motiviIncompletezza.push('Fattori di rischio (Sez. 5) e rilievi per componente (Sez. 7) ancora tutti nello stato "Non verificato".');
    }
  }
  if (eventiTotaliCount === 0) {
    motiviIncompletezza.push('Nessun evento pericoloso censito nella tabella di valutazione ISTISAN 22/32.');
  } else if (eventiIncompletiCount > 0) {
    motiviIncompletezza.push(
      `${eventiIncompletiCount} su ${eventiTotaliCount} eventi pericolosi presentano campi, evidenze o verifiche mancanti.`
    );
  }

  const hasInvalidEffectiveClaim = evaluatedNodes.some(
    (n) => (n.misuraValidazioneAvvisi?.length || 0) > 0
  );
  if (hasInvalidEffectiveClaim) {
    motiviIncompletezza.push(
      'Una o più misure di controllo risultano dichiarate "Efficace" ma sono prive di evidenza documentale/strumentale o data di verifica.'
    );
  }

  const isIncompleta = motiviIncompletezza.length > 0;
  const completezzaLabel = isIncompleta
    ? INCOMPLETE_EVALUATION_MESSAGE
    : 'Valutazione eventi pericolosi completa (da confermare a cura del professionista)';

  // 3. Sintesi rappresentativa senza coefficienti ponderati arbitrari
  const override = data.istisanOverride;
  const validOvP = parseScore1to5(override?.probabilita);
  const validOvG = parseScore1to5(override?.gravita);
  const hasOverride = !!(override?.attivaOverride && (validOvP || validOvG));
  const motivoOverride = override?.motivo || '';

  const probabilitaCalcolata: number | null = worstRanked ? worstRanked.p : null;
  const gravitaCalcolata: number | null = worstRanked ? worstRanked.g : null;

  const probabilitaEffettiva: number | null =
    hasOverride && validOvP ? validOvP : probabilitaCalcolata;
  const gravitaEffettiva: number | null =
    hasOverride && validOvG ? validOvG : gravitaCalcolata;

  const punteggioRischio: number | null =
    probabilitaEffettiva !== null && gravitaEffettiva !== null
      ? probabilitaEffettiva * gravitaEffettiva
      : null;

  // Regola tassativa: un sopralluogo/evento incompleto NON deve MAI essere classificato automaticamente come BASSO.
  let livelloRischio: IstisanRiskLevel;
  if (hasOverride && probabilitaEffettiva !== null && gravitaEffettiva !== null) {
    livelloRischio = classifyIstisanMatrixCell(probabilitaEffettiva, gravitaEffettiva);
  } else if (isIncompleta) {
    const worstLevel = worstRanked?.level || 'INCOMPLETO';
    if (worstLevel === 'ELEVATO' || worstLevel === 'ALTO') {
      livelloRischio = worstLevel;
    } else {
      livelloRischio = 'INCOMPLETO';
    }
  } else if (probabilitaEffettiva !== null && gravitaEffettiva !== null) {
    livelloRischio = classifyIstisanMatrixCell(probabilitaEffettiva, gravitaEffettiva);
  } else {
    livelloRischio = 'INCOMPLETO';
  }

  let livelloLabel = INCOMPLETE_EVALUATION_MESSAGE;
  let badgeClass = 'bg-slate-100 text-slate-800 border-2 border-slate-400 font-bold';
  let giudizioSintetico = '';
  const azioniPrescritte: string[] = [];

  if (livelloRischio === 'ELEVATO') {
    livelloLabel = `Rischio Elevato (E) · P=${probabilitaEffettiva}×G=${gravitaEffettiva}=${punteggioRischio}/25`;
    badgeClass = 'bg-red-100 text-red-900 border-2 border-red-600 font-bold';
    giudizioSintetico =
      'Rischio ELEVATO (E) rilevato nella matrice ISTISAN 22/32 Tabella 6 su almeno un evento pericoloso. Richieste misure immediate di mitigazione e controllo straordinario prima di qualsiasi ulteriore esposizione critica.';
    azioniPrescritte.push(
      'Attivazione immediata delle misure straordinarie di contenimento e isolamento/filtrazione terminale (0,2 µm) ove applicabile su utenze vulnerabili.'
    );
    azioniPrescritte.push(
      'Verifica urgente delle non conformità termiche/analitiche e revisione immediata del Piano di Sicurezza dell\'Acqua / autocontrollo.'
    );
    azioniPrescritte.push('Bonifica tempestiva dei rami morti censiti e verifica dell\'efficacia tramite campionamento di controllo.');
    azioniPrescritte.push('Affidamento degli interventi correttivi straordinari a personale tecnico qualificato con registrazione documentale.');
  } else if (livelloRischio === 'ALTO') {
    livelloLabel = `Rischio Alto (A) · P=${probabilitaEffettiva}×G=${gravitaEffettiva}=${punteggioRischio}/25`;
    badgeClass = 'bg-orange-50 text-orange-900 border-2 border-orange-500 font-bold';
    giudizioSintetico =
      'Rischio ALTO (A) nella matrice ISTISAN 22/32 Tabella 6 su almeno un evento pericoloso. Necessarie azioni correttive prioritarie a breve termine e verifica strumentale/documentale dell\'efficacia.';
    azioniPrescritte.push('Attuazione prioritaria delle azioni correttive programmate sui nodi classificati Alto (A).');
    azioniPrescritte.push(`Verifica e riequilibrio della rete ACS/ricircolo (target ≥ ${t.acsRicircoloMinC} °C) e flussaggio registrato dei terminali poco usati.`);
    azioniPrescritte.push('Verifica strumentale e analitica di conferma dopo l\'attuazione delle misure di controllo.');
    azioniPrescritte.push('Aggiornamento del Registro d\'Igiene e del programma di sorveglianza secondo D.Lgs. 18/2023 e LG 2015.');
  } else if (livelloRischio === 'MEDIO') {
    livelloLabel = `Rischio Medio (M) · P=${probabilitaEffettiva}×G=${gravitaEffettiva}=${punteggioRischio}/25`;
    badgeClass = 'bg-amber-50 text-amber-800 border-2 border-amber-500 font-bold';
    giudizioSintetico =
      'Rischio MEDIO (M) nella matrice ISTISAN 22/32 Tabella 6. Mantenere i controlli esistenti e pianificare le azioni di miglioramento programmate entro le scadenze definite.';
    azioniPrescritte.push('Esecuzione e tracciamento dei monitoraggi periodici di temperatura, disinfettante e manutenzione programmata.');
    azioniPrescritte.push('Attuazione delle azioni di miglioramento programmate secondo responsabilità e scadenze assegnate.');
    azioniPrescritte.push('Pulizia/decalcificazione periodica dei terminali e verifica dei dispositivi di controllo (es. TMV).');
  } else if (livelloRischio === 'BASSO') {
    livelloLabel = `Rischio Basso (B) · P=${probabilitaEffettiva}×G=${gravitaEffettiva}=${punteggioRischio}/25`;
    badgeClass = 'bg-emerald-50 text-emerald-800 border-2 border-emerald-500 font-bold';
    giudizioSintetico =
      'Tutti gli eventi pericolosi valutati risultano completi e collocati nella fascia BASSO (B) della matrice ISTISAN 22/32 Tabella 6 sulla base delle evidenze raccolte. Il mantenimento del livello richiede sorveglianza ordinaria continua.';
    azioniPrescritte.push('Mantenimento del Piano di Autocontrollo/PSA e delle verifiche periodiche documentate.');
    azioniPrescritte.push('Monitoraggio programmato delle temperature (ACS, ricircolo, AFS) e flussaggio terminali a scarso utilizzo.');
    azioniPrescritte.push('Campionamento microbiologico periodico secondo programma di verifica applicabile.');
  } else {
    livelloLabel = INCOMPLETE_EVALUATION_MESSAGE;
    badgeClass = 'bg-slate-100 text-slate-800 border-2 border-slate-400 font-bold';
    giudizioSintetico = `${INCOMPLETE_EVALUATION_MESSAGE}. Mancano evidenze, rilievi in sito o l'attribuzione completa per singolo evento pericoloso (P, G iniziali, valutazione misure con evidenze e rivalutazione P, G). Non è consentito classificare automaticamente l'impianto a rischio basso.`;
    azioniPrescritte.push('Completare le verifiche ispettive, documentali e strumentali mancanti nei rilievi VRACU.');
    azioniPrescritte.push('Compilare per ciascun evento pericoloso P e G iniziali motivati, verifica con evidenze delle misure esistenti e rivalutazione manuale P e G.');
  }

  if (isIncompleta && (livelloRischio === 'ELEVATO' || livelloRischio === 'ALTO')) {
    giudizioSintetico = `${giudizioSintetico} (${INCOMPLETE_EVALUATION_MESSAGE}: ${motiviIncompletezza.join(' ')})`;
  }

  const worstEventSummary = worstRanked
    ? `Evento più critico valutato: "${worstRanked.node.sistemaInteressato || worstRanked.node.nomeNodo} — ${worstRanked.node.componente || ''}" (${worstRanked.stageLabel}: P=${worstRanked.p} × G=${worstRanked.g} = ${worstRanked.r}/25 → ${getIstisanLevelDisplayLabel(worstRanked.level)}).`
    : 'Nessun evento pericoloso valutato con punteggi P e G completi.';

  // 4. Schede dei 4 domini di pericolo (basate su evidenze effettive + eventi, senza somme ponderate fittizie)
  const hasAnyPotabileVerified = VRACU_SCHEMA.section5
    .filter((p) => p.id === 'FR_AF' || p.id === 'FR_AC')
    .some((p) =>
      p.factors.some((f) => {
        const r = data.frAnswers[f.code]?.risposta;
        return r === 'SI' || r === 'NO' || r === 'NA';
      })
    );
  const hasCompiledTempRows = (data.temperatureRows || []).some(
    (r) => (r.tempAcs || '').trim() !== '' || (r.tempAfs || '').trim() !== ''
  );
  const hasCompiledLeadRows = (data.leadRows || []).some(
    (r) => (r.puntoPrelievo || '').trim() !== '' || (r.valoreRilevatoUgL || '').trim() !== ''
  );
  const hasCompiledDeadLegRows = (data.ramiMortiRows || []).some(
    (r) => (r.ubicazione || '').trim() !== ''
  );
  const isLeadVerified = cwLead !== 'NON_VERIFICATO' || hwLead !== 'NON_VERIFICATO';
  const isGestVerified =
    !isUnverifiedState(data.structure?.pianoGestione) || !isUnverifiedState(data.structure?.registroIgiene);

  const deriveDomainLevel = (verified: boolean, criticalCount: number, hasSevereFinding: boolean): IstisanRiskLevel => {
    if (!verified && criticalCount === 0) return 'INCOMPLETO';
    if (hasSevereFinding || criticalCount >= 3) return 'ALTO';
    if (criticalCount >= 1) return 'MEDIO';
    return 'BASSO';
  };

  const bioVerified = hasAnyPotabileVerified || legionellaRows.length > 0 || hasCompiledTempRows;
  const chimVerified = isLeadVerified || hasCompiledLeadRows || !isUnverifiedState(data.structure?.remfa?.conformitaDm174);
  const fisVerified = hasAnyPotabileVerified || hasCompiledDeadLegRows;

  const bioLevel = deriveDomainLevel(
    bioVerified,
    criticalPointsBio.length,
    legionellaExceededCount > 0 || mainAnalytical.severitaEsito === 'CRITICO' || data.sez7Answers['F6']?.risposta === 'NO'
  );
  const chimLevel = deriveDomainLevel(
    chimVerified,
    criticalPointsChim.length,
    leadSamplingExceeded || leadPipesPresent
  );
  const fisLevel = deriveDomainLevel(
    fisVerified,
    criticalPointsFis.length,
    deadLegsPresent && criticalPointsFis.length >= 2
  );
  const gestLevel = deriveDomainLevel(
    isGestVerified,
    criticalPointsGest.length,
    data.structure?.pianoGestione === 'NO' && data.structure?.registroIgiene === 'NO'
  );

  const pericoli: IstisanHazardVector[] = [
    {
      id: 'microbiologico',
      title: 'Pericolo Microbiologico (Legionella spp., Pseudomonas, Biofilm)',
      description: 'Proliferazione batterica legata a temperature critiche (25–45 °C), biofilm, aerosol o esiti analitici.',
      score: criticalPointsBio.length,
      level: bioLevel,
      criticalPoints:
        criticalPointsBio.length > 0
          ? criticalPointsBio
          : bioVerified
          ? ['Nessuna criticità microbiologica primaria accertata sui fattori verificati']
          : ['Dati microbiologici e termici non ancora verificati in sopralluogo']
    },
    {
      id: 'chimico',
      title: 'Pericolo Chimico e Cessione Materiali (D.Lgs. 18/2023 All. I Parte B)',
      description: 'Cessione metalli (Pb, Ni, Cu), corrosione condutture, idoneità materiali ReMaF e sottoprodotti.',
      score: criticalPointsChim.length,
      level: chimLevel,
      criticalPoints:
        criticalPointsChim.length > 0
          ? criticalPointsChim
          : chimVerified
          ? ['Nessuna criticità chimica o presenza piombo rilevata sulle voci verificate']
          : ['Presenza piombo e requisiti materiali ReMaF non ancora verificati']
    },
    {
      id: 'fisico',
      title: 'Pericolo Fisico e Stagnazione Idrica (ISTISAN 22/32)',
      description: 'Ristagno idrico, rami morti, depositi/sedimenti in serbatoi e accumuli o cali di portata.',
      score: criticalPointsFis.length,
      level: fisLevel,
      criticalPoints:
        criticalPointsFis.length > 0
          ? criticalPointsFis
          : fisVerified
          ? ['Nessun ristagno o ramo morto rilevato sulle voci verificate']
          : ['Condizioni di ristagno e accumuli idrici non ancora verificati']
    },
    {
      id: 'gestionale',
      title: 'Pericolo Gestionale e Manutenzione (D.Lgs. 18/2023)',
      description: 'Tenuta registro igiene, piano di autocontrollo/PSA, GIDI, formazione e controlli periodici.',
      score: criticalPointsGest.length,
      level: gestLevel,
      criticalPoints:
        criticalPointsGest.length > 0
          ? criticalPointsGest
          : isGestVerified
          ? ['Documentazione gestionale verificata senza criticità rilevate']
          : ['Piano di autocontrollo, registro igiene e GIDI non ancora verificati']
    }
  ];

  const notaMetodologicaIstisan =
    'Supporto tecnico alla valutazione secondo la matrice semi-quantitativa P×G (Tabella 6, Rapporti ISTISAN 22/32: B=Basso, M=Medio, A=Alto, E=Elevato). Non applica riduzioni automatiche della probabilità né somme globali ponderate e non sostituisce il giudizio del professionista.';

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
    isPreliminare: isIncompleta,
    isIncompleta,
    completezzaLabel,
    motiviIncompletezza,
    eventiEvaluatiCount,
    eventiTotaliCount,
    eventiIncompletiCount,
    worstEventSummary,
    notaMetodologicaIstisan,
    tmvEvaluation: tmvEval
  };
}

export function normalizeAnalyticalTableId(raw?: string | null): AnalyticalTableId {
  const clean = (raw || '').trim().toUpperCase();
  if (clean === 'TABELLA_7') return 'TABELLA_7';
  if (clean === 'TABELLA_8') return 'TABELLA_8';
  if (clean === 'TABELLA_11') return 'TABELLA_11';
  if (clean === 'LIMITE_100_UFCL' || clean === 'LIMITE_100_UFC' || clean === 'CRITICI_PARTO_ACQUA') {
    return 'CRITICI_PARTO_ACQUA';
  }
  return 'TABELLA_6';
}

export function isHealthcareFacility(data?: Partial<VracuChecklistData> | null): boolean {
  const s = data?.structure;
  if (!s) return false;
  return (
    s.tipologia === 'nosocomiale' ||
    s.sottotipoPrioritario === 'sanitaria_con_ricovero' ||
    s.sottotipoPrioritario === 'sanitaria_senza_ricovero' ||
    s.localiSanitariInImmobile === 'SI'
  );
}

export function resolveCasesPresence(data?: Partial<VracuChecklistData> | null): AnalyticalCasesState {
  const explicit = data?.structure?.legionellaCasiSegnalati;
  if (explicit === 'SI' || explicit === 'NO' || explicit === 'NON_VERIFICATO') {
    return explicit;
  }
  // Rilievo ispettivo Sez. 7 F6: "Non risultano casi di legionellosi associati alla struttura?"
  // Risposta "NO" => risultano casi segnalati ('SI'); Risposta "SI" => nessun caso ('NO')
  const f6 = data?.sez7Answers?.['F6']?.risposta;
  if (f6 === 'NO') return 'SI';
  if (f6 === 'SI') return 'NO';
  return 'NON_VERIFICATO';
}

export function resolveConfirmationState(data?: Partial<VracuChecklistData> | null): AnalyticalConfirmationState {
  const explicit = data?.structure?.legionellaConfermaEsito;
  if (
    explicit === 'primo_rilievo' ||
    explicit === 'confermato' ||
    explicit === 'non_confermato' ||
    explicit === 'NON_SPECIFICATO'
  ) {
    return explicit;
  }
  return 'NON_SPECIFICATO';
}

export function resolveApplicableAnalyticalTable(
  data?: Partial<VracuChecklistData> | null,
  rowScope?: SampleSystemScope
): AnalyticalTableId {
  // Il parametro di riferimento dipende dalla TIPOLOGIA REALE DI IMPIANTO/STRUTTURA
  // (LG 2015 Tab. 6, 7, 8, 11 ed esclusione reparti critici/parto in acqua),
  // MAI esclusivamente dalla classe di priorità Allegato VIII dell'edificio.
  if (rowScope === 'TORRE_EVAPORATIVA') return 'TABELLA_7';
  if (rowScope === 'VASCA_IDROMASSAGGIO') return 'TABELLA_8';
  if (rowScope === 'REPARTO_CRITICO_PARTO') return 'CRITICI_PARTO_ACQUA';
  if (rowScope === 'IMPIANTO_IDRICO') {
    return isHealthcareFacility(data) ? 'TABELLA_11' : 'TABELLA_6';
  }

  const s = data?.structure;
  if (s?.tabellaRiferimento) {
    return normalizeAnalyticalTableId(s.tabellaRiferimento);
  }
  if (isHealthcareFacility(data)) {
    return 'TABELLA_11';
  }
  if (data?.coolingTowers?.presente === 'SI' && data.structure?.tipologia === 'industriale') {
    return 'TABELLA_7';
  }
  if (data?.otherPlantsPresence?.vasche === 'presente' && data.structure?.tipologia === 'termale') {
    return 'TABELLA_8';
  }
  return 'TABELLA_6';
}

export function getDefaultLegionellaLimit(
  tabellaRiferimento: string,
  repartiCritici?: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS,
  metodoLoDUfcL?: number | null
): string {
  const t = sanitizeAlertThresholds(thresholds);
  const normTable = normalizeAnalyticalTableId(tabellaRiferimento);

  // Se l'utente ha personalizzato esplicitamente le soglie di allerta interne nelle Impostazioni,
  // applica le soglie interne personalizzate.
  if (!areAlertThresholdsDefault(t)) {
    if (repartiCritici === 'SI' || normTable === 'CRITICI_PARTO_ACQUA' || normTable === 'TABELLA_8') {
      return formatLegionellaLimitLabel(t.legionellaCriticoUfcL);
    }
    return formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);
  }

  if (repartiCritici === 'SI' || normTable === 'CRITICI_PARTO_ACQUA') {
    if (typeof metodoLoDUfcL === 'number' && Number.isFinite(metodoLoDUfcL) && metodoLoDUfcL > 0) {
      return `< LoD (${Math.round(metodoLoDUfcL)} UFC/L)`;
    }
    return '< LoD (assenza; < 100 UFC/L)';
  }
  if (normTable === 'TABELLA_7') {
    return '≤ 1.000 UFC/L';
  }
  if (normTable === 'TABELLA_8') {
    return '≤ 100 UFC/L';
  }
  // Tabella 6 e Tabella 11: fascia base senza interventi di bonifica LG 2015 è "Sino a 100 UFC/L"
  return '≤ 100 UFC/L';
}

interface ParsedThresholdConstraint {
  operator: 'LT' | 'LTE';
  value: number;
  hasLod: boolean;
}

function parseThresholdConstraintFromLimitString(
  limiteStr: string | undefined,
  fallback: number,
  isLead?: boolean
): ParsedThresholdConstraint {
  if (!limiteStr) {
    return { operator: isLead ? 'LTE' : 'LT', value: fallback, hasLod: false };
  }
  const lower = limiteStr.toLowerCase();
  const hasLod = lower.includes('lod');
  const operator: 'LT' | 'LTE' = lower.includes('<=') || lower.includes('≤') || isLead ? 'LTE' : 'LT';

  if (isLead) {
    const lMatch = limiteStr.match(/(\d+[.,]?\d*)/);
    return {
      operator: 'LTE',
      value: lMatch ? parseFloat(lMatch[1].replace(',', '.')) : fallback,
      hasLod
    };
  }
  const normalizedMatch = limiteStr.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
  if (!normalizedMatch) {
    return { operator, value: fallback, hasLod };
  }
  const rawToken = normalizedMatch[1];
  const cleaned = /^\d{1,3}(?:\.\d{3})+$/.test(rawToken)
    ? rawToken.replace(/\./g, '')
    : rawToken.replace(',', '.');
  const parsed = parseFloat(cleaned);
  return {
    operator,
    value: Number.isFinite(parsed) && parsed > 0 ? parsed : fallback,
    hasLod
  };
}

function parseNumericTokenUfc(rawToken: string): number {
  const cleaned = /^\d{1,3}(?:\.\d{3})+$/.test(rawToken)
    ? rawToken.replace(/\./g, '')
    : rawToken.replace(',', '.');
  return parseFloat(cleaned);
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

  const fallback = isLead
    ? 10
    : areAlertThresholdsDefault(t)
    ? 100
    : t.legionellaOrdinarioUfcL;
  const constraint = parseThresholdConstraintFromLimitString(limiteStr, fallback, isLead);

  if (v.startsWith('<')) {
    const numPart = v.replace(/^<=?|^≤/, '').trim();
    const match = numPart.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
    if (match) {
      const valNum = parseNumericTokenUfc(match[1]);
      if (constraint.hasLod && valNum > constraint.value) {
        return 'in_attesa';
      }
      return valNum <= constraint.value ? 'conforme' : 'superamento';
    }
    return 'conforme';
  }

  if (v.startsWith('>')) {
    const numPart = v.replace(/^>=?|^≥/, '').trim();
    const match = numPart.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
    if (match) {
      const valNum = parseNumericTokenUfc(match[1]);
      return valNum >= constraint.value ? 'superamento' : 'in_attesa';
    }
    return 'superamento';
  }

  const numMatch = v.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
  if (!numMatch) {
    return '';
  }

  const num = parseNumericTokenUfc(numMatch[1]);
  if (isLead) {
    return num > constraint.value ? 'superamento' : 'conforme';
  }

  if (constraint.hasLod && !/\d/.test(limiteStr || '')) {
    return num > 0 ? 'superamento' : 'conforme';
  }

  return constraint.operator === 'LTE'
    ? num > constraint.value
      ? 'superamento'
      : 'conforme'
    : num >= constraint.value
    ? 'superamento'
    : 'conforme';
}

export interface ParsedLegionellaSampleReading {
  row: LegionellaSamplingRow;
  status:
    | 'EMPTY'
    | 'IN_ATTESA'
    | 'VALID_ND'
    | 'VALID_LT'
    | 'VALID_EXACT'
    | 'VALID_GT'
    | 'VALID_QUALITATIVE_POSITIVE';
  numericValue: number | null;
  upperBoundUfcL: number | null;
  effectiveForBandUfcL: number | null;
  rawNormalized: string;
}

export function parseLegionellaSampleReading(row: LegionellaSamplingRow): ParsedLegionellaSampleReading {
  const raw = (row.valoreRilevato || '').trim();
  const v = raw.toLowerCase();

  if (!raw) {
    if (row.esitoConformita === 'superamento') {
      return {
        row,
        status: 'VALID_QUALITATIVE_POSITIVE',
        numericValue: null,
        upperBoundUfcL: null,
        effectiveForBandUfcL: null,
        rawNormalized: ''
      };
    }
    if (row.esitoConformita === 'conforme') {
      return {
        row,
        status: 'VALID_ND',
        numericValue: 0,
        upperBoundUfcL: 0,
        effectiveForBandUfcL: 0,
        rawNormalized: 'conforme'
      };
    }
    return {
      row,
      status: row.esitoConformita === 'in_attesa' ? 'IN_ATTESA' : 'EMPTY',
      numericValue: null,
      upperBoundUfcL: null,
      effectiveForBandUfcL: null,
      rawNormalized: ''
    };
  }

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
    return {
      row,
      status: 'IN_ATTESA',
      numericValue: null,
      upperBoundUfcL: null,
      effectiveForBandUfcL: null,
      rawNormalized: v
    };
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
    return {
      row,
      status: 'VALID_ND',
      numericValue: 0,
      upperBoundUfcL: 0,
      effectiveForBandUfcL: 0,
      rawNormalized: v
    };
  }

  if (
    v.includes('superamento') ||
    v.includes('non conforme') ||
    v.includes('positiv') ||
    v.includes('presente')
  ) {
    return {
      row,
      status: 'VALID_QUALITATIVE_POSITIVE',
      numericValue: null,
      upperBoundUfcL: null,
      effectiveForBandUfcL: null,
      rawNormalized: v
    };
  }

  if (v.startsWith('<') || v.startsWith('≤')) {
    const numPart = v.replace(/^<=?|^≤/, '').trim();
    const match = numPart.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
    if (match) {
      const val = parseNumericTokenUfc(match[1]);
      if (Number.isFinite(val)) {
        if (val <= 0) {
          return {
            row,
            status: 'VALID_ND',
            numericValue: 0,
            upperBoundUfcL: 0,
            effectiveForBandUfcL: 0,
            rawNormalized: v
          };
        }
        return {
          row,
          status: 'VALID_LT',
          numericValue: null,
          upperBoundUfcL: val,
          effectiveForBandUfcL: val,
          rawNormalized: v
        };
      }
    }
    return {
      row,
      status: 'VALID_ND',
      numericValue: 0,
      upperBoundUfcL: 0,
      effectiveForBandUfcL: 0,
      rawNormalized: v
    };
  }

  if (v.startsWith('>') || v.startsWith('≥')) {
    const isStrictGt = v.startsWith('>');
    const numPart = v.replace(/^>=?|^≥/, '').trim();
    const match = numPart.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
    if (match) {
      const val = parseNumericTokenUfc(match[1]);
      if (Number.isFinite(val)) {
        return {
          row,
          status: isStrictGt ? 'VALID_GT' : 'VALID_EXACT',
          numericValue: val,
          upperBoundUfcL: null,
          effectiveForBandUfcL: isStrictGt ? val + 1 : val,
          rawNormalized: v
        };
      }
    }
  }

  const numMatch = v.match(/(\d{1,3}(?:\.\d{3})+|\d+[.,]?\d*)/);
  if (numMatch) {
    const val = parseNumericTokenUfc(numMatch[1]);
    if (Number.isFinite(val)) {
      if (val <= 0) {
        return {
          row,
          status: 'VALID_ND',
          numericValue: 0,
          upperBoundUfcL: 0,
          effectiveForBandUfcL: 0,
          rawNormalized: v
        };
      }
      return {
        row,
        status: 'VALID_EXACT',
        numericValue: val,
        upperBoundUfcL: val,
        effectiveForBandUfcL: val,
        rawNormalized: v
      };
    }
  }

  return {
    row,
    status: row.esitoConformita === 'in_attesa' ? 'IN_ATTESA' : 'EMPTY',
    numericValue: null,
    upperBoundUfcL: null,
    effectiveForBandUfcL: null,
    rawNormalized: v
  };
}

function normalizeCasesArg(val?: AnalyticalCasesState | boolean): AnalyticalCasesState {
  if (val === true || val === 'SI') return 'SI';
  if (val === false || val === 'NO') return 'NO';
  return 'NON_VERIFICATO';
}

function normalizeConfirmationArg(val?: AnalyticalConfirmationState | boolean): AnalyticalConfirmationState {
  if (val === true || val === 'confermato') return 'confermato';
  if (val === false) return 'non_confermato';
  if (
    val === 'primo_rilievo' ||
    val === 'non_confermato' ||
    val === 'NON_SPECIFICATO'
  ) {
    return val;
  }
  return 'NON_SPECIFICATO';
}

function getActiveRows(rows: LegionellaSamplingRow[]): LegionellaSamplingRow[] {
  return (rows || []).filter(
    (r) =>
      (r.puntoPrelievo && r.puntoPrelievo.trim() !== '') ||
      (r.valoreRilevato && r.valoreRilevato.trim() !== '')
  );
}

/**
 * TABELLA 6 — Impianti idrici a rischio legionellosi (siti civili e industriali,
 * escluse strutture sanitarie, termali e impianti aeraulici).
 * Riferimento: Linee guida 7 maggio 2015, Pag. 36.
 */
export function evaluateTable6(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 6 — Impianti idrici a rischio legionellosi (siti civili e industriali)';
  const ref = 'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 6, pag. 36';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);

  const parsed = activeRows.map(parseLegionellaSampleReading);
  const inAttesa = parsed.filter((p) => p.status === 'IN_ATTESA' || p.status === 'EMPTY');
  const valid = parsed.filter((p) => p.status !== 'IN_ATTESA' && p.status !== 'EMPTY');

  const validCount = valid.length;
  if (validCount === 0) {
    return {
      tabellaApplicata: 'TABELLA_6',
      tabellaTitolo,
      fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
      fasciaLabel: 'Nessun risultato analitico valido disponibile',
      concentrazioneMassimaRilevataUfcL: null,
      numeroCampioniTotali: activeRows.length,
      numeroCampioniValidi: 0,
      numeroCampioniInAttesa: inAttesa.length,
      numeroCampioniPositivi: 0,
      percentualePositivita: 0,
      presenzaCasi,
      confermaRisultato: conferma,
      sogliaPrevalenzaRiferimento: 20,
      sogliaPrevalenzaSuperata: false,
      richiedeValutazioneManuale: false,
      esitoInterpretazione:
        activeRows.length > 0
          ? `Sono presenti ${activeRows.length} punti di prelievo in attesa di referto analitico valido.`
          : 'Nessun campione registrato per la valutazione ai sensi della Tabella 6.',
      severitaEsito: 'IN_ATTESA',
      azioniControllo: [],
      raccomandazioniTecniche: [
        'Mantenere la sorveglianza ordinaria delle temperature e dei flussaggi fino all\'acquisizione dei rapporti di prova.'
      ],
      avvertenze: [],
      riferimentoNormativo: ref
    };
  }

  let maxEffUfc: number | null = null;
  let positivesCount = 0;
  let hasQualitativeOnly = false;
  const distribuzioneFasce: Record<Table6BandId, number> = {
    SINO_100: 0,
    TRA_101_1000: 0,
    TRA_1001_10000: 0,
    OLTRE_10000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of valid) {
    if (p.status === 'VALID_QUALITATIVE_POSITIVE') {
      positivesCount++;
      hasQualitativeOnly = true;
      distribuzioneFasce.TRA_101_1000++;
      continue;
    }
    if (p.status === 'VALID_ND') {
      distribuzioneFasce.SINO_100++;
      if (maxEffUfc === null) maxEffUfc = 0;
      continue;
    }
    if (p.status === 'VALID_LT' && p.upperBoundUfcL !== null) {
      if (p.upperBoundUfcL <= 100) {
        distribuzioneFasce.SINO_100++;
      } else if (p.upperBoundUfcL <= 1000) {
        distribuzioneFasce.TRA_101_1000++;
        positivesCount++;
      } else if (p.upperBoundUfcL <= 10000) {
        distribuzioneFasce.TRA_1001_10000++;
        positivesCount++;
      } else {
        distribuzioneFasce.OLTRE_10000++;
        positivesCount++;
      }
      continue;
    }
    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 100) {
      distribuzioneFasce.SINO_100++;
    } else if (val <= 1000) {
      distribuzioneFasce.TRA_101_1000++;
      positivesCount++;
    } else if (val <= 10000) {
      distribuzioneFasce.TRA_1001_10000++;
      positivesCount++;
    } else {
      distribuzioneFasce.OLTRE_10000++;
      positivesCount++;
    }
  }

  let fascia: Table6BandId = 'SINO_100';
  let fasciaLabel = 'Fino a 100 UFC/L';
  if (distribuzioneFasce.OLTRE_10000 > 0) {
    fascia = 'OLTRE_10000';
    fasciaLabel = 'Oltre 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_1001_10000 > 0) {
    fascia = 'TRA_1001_10000';
    fasciaLabel = 'Da 1.001 a 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_101_1000 > 0) {
    fascia = 'TRA_101_1000';
    fasciaLabel = 'Da 101 a 1.000 UFC/L';
  }

  const perc = Math.round((positivesCount / validCount) * 1000) / 10;
  // Confronto esatto senza arrotondamenti: positivi / validi vs 20/100 (1/5)
  const exact20 = positivesCount * 5 === validCount;
  const gt20 = positivesCount * 5 > validCount;
  const lt20 = positivesCount * 5 < validCount;

  const azioni: string[] = [];
  const raccomandazioni: string[] = [];
  const avvertenze: string[] = [];
  let esitoInterpretazione = '';
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let sogliaSuperata = false;
  let richiedeValutazioneManuale = false;
  let motivoValutazioneManuale: string | undefined;

  if (inAttesa.length > 0) {
    avvertenze.push(
      `${inAttesa.length} campione/i su ${activeRows.length} risultano ancora in attesa di referto e sono esclusi dal denominatore di prevalenza (${validCount} campioni validi).`
    );
  }
  if (hasQualitativeOnly) {
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale =
      'Almeno un campione riporta esito positivo qualitativo senza valore numerico in UFC/L: inserire la concentrazione quantitativa dal rapporto di prova per collocare con certezza la fascia Tabella 6.';
    avvertenze.push(motivoValutazioneManuale);
  }
  if (
    (distribuzioneFasce.TRA_101_1000 > 0 || distribuzioneFasce.TRA_1001_10000 > 0 || distribuzioneFasce.OLTRE_10000 > 0) &&
    distribuzioneFasce.SINO_100 < validCount &&
    fascia === 'TRA_1001_10000' &&
    distribuzioneFasce.TRA_101_1000 > 0
  ) {
    avvertenze.push(
      `Campioni distribuiti su più fasce (${distribuzioneFasce.TRA_1001_10000} in fascia 1.001–10.000 UFC/L e ${distribuzioneFasce.TRA_101_1000} in fascia 101–1.000 UFC/L): la percentuale complessiva di positività (${perc}%) considera tutti i campioni > 100 UFC/L; il valutatore può verificare separatamente la quota nella sola fascia 1.001–10.000 UFC/L.`
    );
  }

  if (conferma === 'non_confermato' && fascia !== 'SINO_100') {
    avvertenze.push(
      'Il tecnico ha segnalato "Risultato non confermato al ricampionamento": verificare la continuità delle misure preventive ordinarie e programmare controllo periodico.'
    );
  }

  if (fascia === 'SINO_100') {
    if (presenzaCasi === 'SI') {
      severita = 'ATTENZIONE';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L ma in presenza di almeno un caso clinico segnalato: attivare approfondimento epidemiologico/ambientale e verifica mirata dei punti associati al caso.';
      azioni.push(
        'Eseguire verifica epidemiologica e ricampionamento mirato sui punti d\'uso esposti al caso segnalato.',
        'Valutare la revisione della valutazione del rischio alla luce della segnalazione clinica.'
      );
    } else {
      severita = 'CONFORME';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L in assenza di casi: non è richiesto alcun intervento specifico di bonifica.';
      raccomandazioni.push(
        'Proseguire le normali procedure di controllo, monitoraggio termico (ACS ≥ 50 °C, AFS ≤ 20 °C) e flussaggio ordinario.'
      );
    }
  } else if (fascia === 'TRA_101_1000') {
    if (presenzaCasi === 'SI') {
      severita = conferma === 'non_confermato' ? 'ATTENZIONE' : 'AZIONE_RICHIESTA';
      esitoInterpretazione =
        'Fascia 101–1.000 UFC/L in presenza di casi segnalati: ripetere il campionamento per conferma; se il risultato è confermato, eseguire revisione della valutazione del rischio e applicare idonee misure di controllo.';
      if (conferma === 'primo_rilievo' || conferma === 'NON_SPECIFICATO') {
        azioni.push(
          'Ripetere immediatamente il campionamento nei punti positivi e nei terminali correlati al caso per conferma analitica.',
          'Se la positività viene confermata, procedere alla revisione della valutazione del rischio e agli interventi correttivi/disinfezione tramite personale qualificato.'
        );
      } else if (conferma === 'confermato') {
        azioni.push(
          'Risultato confermato in presenza di casi: procedere alla revisione della valutazione del rischio.',
          'Applicare idonee misure di controllo e bonifica dell\'impianto idrico tramite personale tecnico qualificato e ripetere i controlli post-intervento.'
        );
      } else {
        azioni.push('Mantenere sorveglianza rafforzata a seguito di mancata conferma al ricampionamento, documentando l\'indagine sul caso.');
      }
    } else {
      severita = 'ATTENZIONE';
      if (presenzaCasi === 'NON_VERIFICATO') {
        richiedeValutazioneManuale = true;
        motivoValutazioneManuale =
          motivoValutazioneManuale ||
          'Fascia 101–1.000 UFC/L con stato "Presenza casi" non verificato: verificare in Sezione 7 (F6) o 8.8 se risultano casi clinici associati.';
        avvertenze.push(motivoValutazioneManuale);
      }
      esitoInterpretazione =
        'Fascia 101–1.000 UFC/L in assenza di casi: verificare se il risultato viene confermato da successive analisi e controllare le misure preventive di routine; in assenza di casi e criticità non è richiesta disinfezione sistematica immediata.';
      azioni.push(
        conferma === 'confermato'
          ? 'Positività confermata tra 101 e 1.000 UFC/L in assenza di casi: verificare condizioni termiche, flussaggi e stato dei terminali ed eseguire un riesame della valutazione del rischio qualora la colonizzazione persista.'
          : 'Programmare campionamento di conferma nei punti risultati positivi secondo la frequenza di sorveglianza.'
      );
      raccomandazioni.push(
        'Verificare il rispetto delle temperature di esercizio (accumulo ACS ≥ 60 °C, erogazione/ricircolo ≥ 50 °C, AFS ≤ 20 °C), decalcificare i terminali ed eliminare eventuali ristagni.'
      );
    }
  } else if (fascia === 'TRA_1001_10000') {
    if (presenzaCasi === 'SI') {
      severita = 'CRITICO';
      sogliaSuperata = true;
      esitoInterpretazione =
        'Fascia 1.001–10.000 UFC/L in presenza di almeno un caso: è necessaria la disinfezione dell\'impianto, la revisione della valutazione del rischio e il controllo analitico di verifica.';
      azioni.push(
        'Attivare senza ritardo la disinfezione dell\'impianto idrico tramite personale qualificato.',
        'Eseguire la revisione della valutazione del rischio (DVR Legionella / PSA) per individuare le cause della contaminazione.',
        'Ripetere i campionamenti post-intervento per verificare l\'efficacia delle misure adottate.'
      );
    } else {
      if (presenzaCasi === 'NON_VERIFICATO') {
        richiedeValutazioneManuale = true;
        motivoValutazioneManuale =
          motivoValutazioneManuale ||
          'Fascia 1.001–10.000 UFC/L con stato "Presenza casi" non verificato: Tabella 6 differenzia le azioni in base all\'assenza o presenza di casi.';
        avvertenze.push(motivoValutazioneManuale);
      }

      if (exact20) {
        richiedeValutazioneManuale = true;
        severita = 'VALUTAZIONE_MANUALE';
        motivoValutazioneManuale =
          `Prevalenza esattamente pari al 20% (${positivesCount}/${validCount} campioni positivi) in fascia 1.001–10.000 UFC/L: la Tabella 6 LG 2015 distingue esclusivamente "< 20%" e "> 20%" e non classifica automaticamente la parità esatta al 20%. È richiesta valutazione tecnica del professionista.`;
        esitoInterpretazione =
          `Fascia 1.001–10.000 UFC/L (assenza di casi) con prevalenza esattamente pari al 20% (${positivesCount}/${validCount}): caso di confine che richiede valutazione manuale del professionista.`;
        azioni.push(
          'Valutazione manuale richiesta: stabilire se applicare in via cautelativa la disinfezione estesa dell\'impianto (> 20%) o il ricampionamento di conferma sui punti positivi (< 20%) con immediata revisione della valutazione del rischio.',
          'Controllare le misure termiche, lo stato dei terminali e programmare campionamento di verifica.'
        );
      } else if (gt20) {
        sogliaSuperata = true;
        severita = 'CRITICO';
        esitoInterpretazione =
          `Fascia 1.001–10.000 UFC/L in assenza di casi con oltre il 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): è necessaria la disinfezione dell'impianto e la revisione della valutazione del rischio.`;
        azioni.push(
          'Eseguire la disinfezione dell\'impianto tramite personale tecnico qualificato.',
          'Effettuare la revisione completa della valutazione del rischio e delle misure di controllo in atto.',
          'Ripetere il campionamento a controllo dell\'efficacia degli interventi.'
        );
      } else if (lt20) {
        severita = 'AZIONE_RICHIESTA';
        esitoInterpretazione =
          `Fascia 1.001–10.000 UFC/L in assenza di casi con meno del 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento almeno nei punti positivi; se confermato, eseguire revisione della valutazione del rischio e attuare le necessarie misure di controllo.`;
        if (conferma === 'confermato') {
          azioni.push(
            'Risultato confermato su meno del 20% dei campioni: eseguire la revisione della valutazione del rischio per individuare le necessarie misure di controllo.',
            'Applicare interventi correttivi mirati sui circuiti/terminali interessati (eventuale disinfezione mirata tramite personale qualificato) e ripetere il controllo analitico.'
          );
        } else {
          azioni.push(
            'Ripetere il campionamento almeno nei punti risultati positivi per confermare o escludere il risultato.',
            'Qualora il risultato sia confermato, procedere alla revisione della valutazione del rischio e all\'applicazione delle necessarie misure di controllo.'
          );
        }
      }
    }
  } else {
    // OLTRE_10000
    sogliaSuperata = true;
    severita = 'CRITICO';
    esitoInterpretazione =
      'Concentrazione superiore a 10.000 UFC/L (sia in assenza che in presenza di casi): è necessaria la disinfezione immediata dell\'impianto e la revisione della valutazione del rischio.';
    azioni.push(
      'Eseguire immediatamente la disinfezione dell\'impianto e il risanamento/sostituzione dei terminali contaminati tramite personale qualificato.',
      'Effettuare la revisione urgente della valutazione del rischio e individuare le cause strutturali/gestionali.',
      'Ripetere il campionamento di controllo dopo la bonifica per verificare il rientro dei valori.'
    );
  }

  return {
    tabellaApplicata: 'TABELLA_6',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: inAttesa.length,
    numeroCampioniPositivi: positivesCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaRiferimento: 20,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    paritaEsattaSogliaPrevalenza: fascia === 'TRA_1001_10000' && presenzaCasi !== 'SI' ? exact20 : false,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce
  };
}

/**
 * TABELLA 7 — Torri evaporative e condensatori evaporativi.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 37.
 * Le indicazioni gestionali e di disinfezione sono espresse esclusivamente come indicazioni
 * per personale qualificato, senza ricette, dosaggi o procedure chimiche operative.
 */
export function evaluateTable7(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 7 — Torri evaporative e condensatori evaporativi';
  const ref = 'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 7, pag. 37';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);

  const parsed = activeRows.map(parseLegionellaSampleReading);
  const inAttesa = parsed.filter((p) => p.status === 'IN_ATTESA' || p.status === 'EMPTY');
  const valid = parsed.filter((p) => p.status !== 'IN_ATTESA' && p.status !== 'EMPTY');

  const validCount = valid.length;
  if (validCount === 0) {
    return {
      tabellaApplicata: 'TABELLA_7',
      tabellaTitolo,
      fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
      fasciaLabel: 'Nessun risultato analitico valido disponibile',
      concentrazioneMassimaRilevataUfcL: null,
      numeroCampioniTotali: activeRows.length,
      numeroCampioniValidi: 0,
      numeroCampioniInAttesa: inAttesa.length,
      numeroCampioniPositivi: 0,
      percentualePositivita: 0,
      presenzaCasi,
      confermaRisultato: conferma,
      sogliaPrevalenzaSuperata: false,
      richiedeValutazioneManuale: false,
      esitoInterpretazione:
        activeRows.length > 0
          ? `Sono presenti ${activeRows.length} campioni su torri evaporative/condensatori in attesa di esito valido.`
          : 'Nessun campione registrato per la valutazione ai sensi della Tabella 7.',
      severitaEsito: 'IN_ATTESA',
      azioniControllo: [],
      raccomandazioniTecniche: [
        'Proseguire i controlli ordinari su trattamento biocida, anti-corrosione/antincrostante e registro manutenzione tramite personale qualificato.'
      ],
      avvertenze: [],
      riferimentoNormativo: ref
    };
  }

  let maxEffUfc: number | null = null;
  let above1000Count = 0;
  let hasQualitativeOnly = false;
  const distribuzioneFasce: Record<Table7BandId, number> = {
    SINO_1000: 0,
    TRA_1001_10000: 0,
    TRA_10001_100000: 0,
    OLTRE_100000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of valid) {
    if (p.status === 'VALID_QUALITATIVE_POSITIVE') {
      above1000Count++;
      hasQualitativeOnly = true;
      distribuzioneFasce.TRA_1001_10000++;
      continue;
    }
    if (p.status === 'VALID_ND') {
      distribuzioneFasce.SINO_1000++;
      if (maxEffUfc === null) maxEffUfc = 0;
      continue;
    }
    if (p.status === 'VALID_LT' && p.upperBoundUfcL !== null) {
      if (p.upperBoundUfcL <= 1000) {
        distribuzioneFasce.SINO_1000++;
      } else if (p.upperBoundUfcL <= 10000) {
        distribuzioneFasce.TRA_1001_10000++;
        above1000Count++;
      } else if (p.upperBoundUfcL <= 100000) {
        distribuzioneFasce.TRA_10001_100000++;
        above1000Count++;
      } else {
        distribuzioneFasce.OLTRE_100000++;
        above1000Count++;
      }
      continue;
    }
    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 1000) {
      distribuzioneFasce.SINO_1000++;
    } else if (val <= 10000) {
      distribuzioneFasce.TRA_1001_10000++;
      above1000Count++;
    } else if (val <= 100000) {
      distribuzioneFasce.TRA_10001_100000++;
      above1000Count++;
    } else {
      distribuzioneFasce.OLTRE_100000++;
      above1000Count++;
    }
  }

  let fascia: Table7BandId = 'SINO_1000';
  let fasciaLabel = 'Fino a 1.000 UFC/L';
  if (distribuzioneFasce.OLTRE_100000 > 0) {
    fascia = 'OLTRE_100000';
    fasciaLabel = 'Oltre 100.000 UFC/L';
  } else if (distribuzioneFasce.TRA_10001_100000 > 0) {
    fascia = 'TRA_10001_100000';
    fasciaLabel = 'Da oltre 10.000 fino a 100.000 UFC/L';
  } else if (distribuzioneFasce.TRA_1001_10000 > 0) {
    fascia = 'TRA_1001_10000';
    fasciaLabel = 'Da 1.001 a 10.000 UFC/L';
  }

  const perc = Math.round((above1000Count / validCount) * 1000) / 10;
  const azioni: string[] = [];
  const raccomandazioni: string[] = [];
  const avvertenze: string[] = [];
  let esitoInterpretazione = '';
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let sogliaSuperata = false;
  const richiedeValutazioneManuale = hasQualitativeOnly;
  const motivoValutazioneManuale: string | undefined = hasQualitativeOnly
    ? 'Almeno un campione da torre evaporativa riporta esito positivo qualitativo senza valore numerico in UFC/L: inserire il valore quantitativo per applicare la fascia corretta di Tabella 7.'
    : undefined;

  if (inAttesa.length > 0) {
    avvertenze.push(`${inAttesa.length} campione/i in attesa di esito.`);
  }
  if (motivoValutazioneManuale) {
    avvertenze.push(motivoValutazioneManuale);
  }
  if (presenzaCasi === 'SI') {
    avvertenze.push(
      'Segnalata presenza di casi clinici: coordinare con l\'Autorità Sanitaria competente la valutazione epidemiologica dell\'area di ricaduta dell\'aerosol della torre/condensatore.'
    );
  }

  if (fascia === 'SINO_1000') {
    severita = 'CONFORME';
    esitoInterpretazione =
      'Concentrazione fino a 1.000 UFC/L: sistema sotto controllo secondo Tabella 7 LG 2015.';
    raccomandazioni.push(
      'Proseguire il normale programma di manutenzione ordinaria, controllo dei parametri chimico-fisici e gestione del programma di trattamento affidato a personale qualificato.'
    );
  } else if (fascia === 'TRA_1001_10000') {
    sogliaSuperata = true;
    severita = 'ATTENZIONE';
    esitoInterpretazione =
      'Fascia 1.001–10.000 UFC/L (Tabella 7): effettuare il ricampionamento dell\'acqua e la verifica delle procedure di manutenzione e trattamento dell\'impianto tramite personale qualificato.';
    azioni.push(
      'Ripetere il campionamento dell\'acqua della torre/condensatore per verifica di conferma.',
      'Verificare il programma di gestione, lo stato dei separatori di gocce, la pulizia meccanica e il funzionamento del trattamento tramite personale qualificato.',
      'Se la carica persiste nella fascia al ricampionamento, eseguire revisione della valutazione del rischio e adeguamento delle misure di controllo mediante personale qualificato.'
    );
  } else if (fascia === 'TRA_10001_100000') {
    sogliaSuperata = true;
    severita = 'AZIONE_RICHIESTA';
    esitoInterpretazione =
      'Fascia > 10.000–100.000 UFC/L (Tabella 7): effettuare ricampionamento immediato di conferma, revisione della valutazione del rischio e interventi correttivi/sanificazione tramite personale qualificato.';
    azioni.push(
      'Eseguire ricampionamento immediato di conferma e verifica approfondita dell\'efficacia del sistema di controllo e trattamento.',
      'Affidare a personale qualificato l\'intervento di disinfezione/sanificazione della torre o del condensatore evaporativo e la verifica delle procedure gestionali.',
      'Procedere alla revisione della valutazione del rischio dell\'impianto e ripetere il controllo analitico al termine dell\'intervento.'
    );
  } else {
    // OLTRE_100000
    sogliaSuperata = true;
    severita = 'CRITICO';
    esitoInterpretazione =
      'Concentrazione oltre 100.000 UFC/L (Tabella 7): fermo immediato dell\'impianto, pulizia e disinfezione straordinaria affidate a personale qualificato e revisione della valutazione del rischio; riavvio consentito solo al ripristino con esito < 1.000 UFC/L.';
    azioni.push(
      'Disporre l\'arresto immediato dell\'impianto (fermo ventilatori e sospensione della dispersione di aerosol).',
      'Affidare a personale qualificato la pulizia meccanica e la disinfezione straordinaria della torre/condensatore, senza applicazione di procedure improvvisate.',
      'Eseguire la revisione completa della valutazione del rischio e del programma di controllo.',
      'Ripristinare l\'esercizio solo al raggiungimento di risultati analitici < 1.000 UFC/L, eseguendo successivamente controlli a 48 ore, 1 mese, 3 mesi e 6 mesi.'
    );
  }

  return {
    tabellaApplicata: 'TABELLA_7',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: inAttesa.length,
    numeroCampioniPositivi: above1000Count,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce
  };
}

/**
 * TABELLA 8 — Vasche per idromassaggio.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 39.
 * Separa esplicitamente: verifica misure di controllo, ricampionamento,
 * revisione valutazione, sospensione utilizzo e gestione da personale qualificato.
 * Non inserisce dosaggi, concentrazioni operative o sequenze di trattamento chimico.
 */
export function evaluateTable8(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 8 — Vasche per idromassaggio';
  const ref = 'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 8, pag. 39';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);

  const parsed = activeRows.map(parseLegionellaSampleReading);
  const inAttesa = parsed.filter((p) => p.status === 'IN_ATTESA' || p.status === 'EMPTY');
  const valid = parsed.filter((p) => p.status !== 'IN_ATTESA' && p.status !== 'EMPTY');

  const validCount = valid.length;
  if (validCount === 0) {
    const emptyDettaglio: Table8SeparatedActions = {
      verificaMisureControllo: [
        'Mantenere il programma ordinario di verifica filtrazione, ricambio idrico e controllo dei parametri da parte di personale qualificato.'
      ],
      necessitaRicampionamento: {
        richiesto: false,
        dettaglio: 'In attesa dei rapporti di prova analitici per valutare la necessità di ricampionamento.'
      },
      necessitaRevisioneValutazione: {
        richiesto: false,
        dettaglio: 'Da determinare ad acquisizione dei risultati.'
      },
      sospensioneUtilizzoGestioneQualificata: {
        richiestaSospensioneImmediata: false,
        dettaglio: 'Verificare l\'idoneità all\'esercizio in base alle verifiche manutentive e igienico-sanitarie in attesa dei referti.'
      }
    };
    return {
      tabellaApplicata: 'TABELLA_8',
      tabellaTitolo,
      fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
      fasciaLabel: 'Nessun risultato analitico valido disponibile',
      concentrazioneMassimaRilevataUfcL: null,
      numeroCampioniTotali: activeRows.length,
      numeroCampioniValidi: 0,
      numeroCampioniInAttesa: inAttesa.length,
      numeroCampioniPositivi: 0,
      percentualePositivita: 0,
      presenzaCasi,
      confermaRisultato: conferma,
      sogliaPrevalenzaSuperata: false,
      richiedeValutazioneManuale: false,
      esitoInterpretazione:
        activeRows.length > 0
          ? `Sono presenti ${activeRows.length} campioni per vasca idromassaggio in attesa di referto valido.`
          : 'Nessun campione registrato per la valutazione ai sensi della Tabella 8.',
      severitaEsito: 'IN_ATTESA',
      azioniControllo: [],
      raccomandazioniTecniche: [],
      avvertenze: [],
      riferimentoNormativo: ref,
      vascaDettaglio: emptyDettaglio
    };
  }

  let maxEffUfc: number | null = null;
  let positivesCount = 0;
  let hasQualitativeOnly = false;
  const distribuzioneFasce: Record<Table8BandId, number> = {
    SINO_100: 0,
    TRA_101_1000: 0,
    OLTRE_1000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of valid) {
    if (p.status === 'VALID_QUALITATIVE_POSITIVE') {
      positivesCount++;
      hasQualitativeOnly = true;
      distribuzioneFasce.TRA_101_1000++;
      continue;
    }
    if (p.status === 'VALID_ND') {
      distribuzioneFasce.SINO_100++;
      if (maxEffUfc === null) maxEffUfc = 0;
      continue;
    }
    if (p.status === 'VALID_LT' && p.upperBoundUfcL !== null) {
      if (p.upperBoundUfcL <= 100) {
        distribuzioneFasce.SINO_100++;
      } else if (p.upperBoundUfcL <= 1000) {
        distribuzioneFasce.TRA_101_1000++;
        positivesCount++;
      } else {
        distribuzioneFasce.OLTRE_1000++;
        positivesCount++;
      }
      continue;
    }
    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 100) {
      distribuzioneFasce.SINO_100++;
    } else if (val <= 1000) {
      distribuzioneFasce.TRA_101_1000++;
      positivesCount++;
    } else {
      distribuzioneFasce.OLTRE_1000++;
      positivesCount++;
    }
  }

  let fascia: Table8BandId = 'SINO_100';
  let fasciaLabel = 'Fino a 100 UFC/L';
  if (distribuzioneFasce.OLTRE_1000 > 0) {
    fascia = 'OLTRE_1000';
    fasciaLabel = 'Oltre 1.000 UFC/L';
  } else if (distribuzioneFasce.TRA_101_1000 > 0) {
    fascia = 'TRA_101_1000';
    fasciaLabel = 'Da 101 a 1.000 UFC/L';
  }

  const perc = Math.round((positivesCount / validCount) * 1000) / 10;
  const avvertenze: string[] = [];
  const richiedeValutazioneManuale = hasQualitativeOnly;
  const motivoValutazioneManuale: string | undefined = hasQualitativeOnly
    ? 'Almeno un campione da vasca idromassaggio riporta positività qualitativa senza concentrazione numerica: verificare il referto per confermare l\'eventuale superamento di 1.000 UFC/L.'
    : undefined;

  if (inAttesa.length > 0) {
    avvertenze.push(`${inAttesa.length} campione/i in attesa di esito.`);
  }
  if (motivoValutazioneManuale) {
    avvertenze.push(motivoValutazioneManuale);
  }
  if (presenzaCasi === 'SI' && fascia !== 'OLTRE_1000') {
    avvertenze.push(
      'Segnalata presenza di casi associati alla struttura: valutare in via cautelativa con l\'Autorità Sanitaria e personale qualificato la sospensione temporanea della vasca anche sotto 1.000 UFC/L.'
    );
  }

  let vascaDettaglio: Table8SeparatedActions;
  let severita: AnalyticalTableEvaluation['severitaEsito'];
  let esitoInterpretazione = '';
  let sogliaSuperata = false;
  const azioni: string[] = [];
  const raccomandazioni: string[] = [];

  if (fascia === 'SINO_100') {
    severita = 'CONFORME';
    esitoInterpretazione =
      'Concentrazione fino a 100 UFC/L (Tabella 8): vasca sotto controllo; proseguire il normale esercizio e le misure di sorveglianza ordinaria.';
    vascaDettaglio = {
      verificaMisureControllo: [
        'Proseguire il programma ordinario di filtrazione, ricambio dell\'acqua e mantenimento delle condizioni di controllo tramite personale qualificato.'
      ],
      necessitaRicampionamento: {
        richiesto: false,
        dettaglio: 'Nessun ricampionamento straordinario richiesto; mantenere la frequenza periodica di autocontrollo.'
      },
      necessitaRevisioneValutazione: {
        richiesto: false,
        dettaglio: 'Nessuna revisione straordinaria della valutazione del rischio richiesta in assenza di criticità gestionali o casi clinici.'
      },
      sospensioneUtilizzoGestioneQualificata: {
        richiestaSospensioneImmediata: false,
        dettaglio: 'Esercizio consentito nelle normali condizioni di sorveglianza e manutenzione da parte di personale qualificato.'
      }
    };
    raccomandazioni.push(...vascaDettaglio.verificaMisureControllo);
  } else if (fascia === 'TRA_101_1000') {
    sogliaSuperata = true;
    severita = 'AZIONE_RICHIESTA';
    esitoInterpretazione =
      'Fascia 101–1.000 UFC/L in vasca idromassaggio (Tabella 8): verificare le misure di controllo, eseguire svuotamento/pulizia/sanificazione tramite personale qualificato, effettuare ricampionamento e rivedere la valutazione del rischio se persistente.';
    vascaDettaglio = {
      verificaMisureControllo: [
        'Verificare l\'efficacia delle misure di controllo, lo stato di filtri/tubazioni e la corretta gestione del ricambio idrico e del trattamento tramite personale qualificato.',
        'Eseguire lo svuotamento della vasca, la pulizia accurata e l\'intervento di sanificazione dei circuiti affidandone modalità e tempi esclusivamente a personale tecnico qualificato.'
      ],
      necessitaRicampionamento: {
        richiesto: true,
        dettaglio: 'Ricampionamento obbligatorio dell\'acqua della vasca per verificare il rientro entro la soglia ≤ 100 UFC/L dopo il ripristino.'
      },
      necessitaRevisioneValutazione: {
        richiesto: true,
        dettaglio: 'Revisione della valutazione del rischio necessaria qualora il superamento sia confermato o ricorrente al ricampionamento.'
      },
      sospensioneUtilizzoGestioneQualificata: {
        richiestaSospensioneImmediata: false,
        condizioniRiapertura: 'Riprendere il normale esercizio a valle dell\'intervento di pulizia/ripristino condotto da personale qualificato e con ricampionamento di verifica.',
        dettaglio: 'Interdire l\'accesso agli utenti durante le fasi tecniche di svuotamento e ripristino; tutte le attività operative sono riservate a personale qualificato.'
      }
    };
    azioni.push(
      ...vascaDettaglio.verificaMisureControllo,
      vascaDettaglio.necessitaRicampionamento.dettaglio,
      vascaDettaglio.necessitaRevisioneValutazione.dettaglio
    );
  } else {
    // OLTRE_1000
    sogliaSuperata = true;
    severita = 'CRITICO';
    esitoInterpretazione =
      'Concentrazione oltre 1.000 UFC/L in vasca idromassaggio (Tabella 8): sospensione immediata dell\'utilizzo della vasca, verifica misure di controllo, bonifica straordinaria da parte di personale qualificato, revisione della valutazione del rischio e ricampionamento prima della riapertura.';
    vascaDettaglio = {
      verificaMisureControllo: [
        'Verificare integralmente il sistema di filtrazione, le linee di ricircolo/insufflazione aria, l\'eventuale formazione di biofilm e l\'idoneità del programma di trattamento mediante personale qualificato.',
        'Eseguire svuotamento completo, pulizia meccanica accurata e disinfezione straordinaria della vasca e dei relativi circuiti esclusivamente a cura di personale tecnico qualificato.'
      ],
      necessitaRicampionamento: {
        richiesto: true,
        dettaglio: 'Ricampionamento obbligatorio di verifica post-intervento prima della riapertura e successivo monitoraggio ravvicinato di conferma.'
      },
      necessitaRevisioneValutazione: {
        richiesto: true,
        dettaglio: 'Revisione immediata della valutazione del rischio e aggiornamento delle procedure operative della vasca.'
      },
      sospensioneUtilizzoGestioneQualificata: {
        richiestaSospensioneImmediata: true,
        condizioniRiapertura:
          'Riapertura subordinata ad intervento completato da personale qualificato, revisione soddisfacente della valutazione del rischio ed esito analitico < 100 UFC/L.',
        dettaglio:
          'SOSPENSIONE IMMEDIATA DELL\'UTILIZZO (chiusura della vasca all\'utenza) e gestione completa da parte di personale qualificato fino a revisione soddisfacente della valutazione del rischio ed esito analitico conforme (< 100 UFC/L).'
      }
    };
    azioni.push(
      vascaDettaglio.sospensioneUtilizzoGestioneQualificata.dettaglio,
      ...vascaDettaglio.verificaMisureControllo,
      vascaDettaglio.necessitaRevisioneValutazione.dettaglio,
      vascaDettaglio.necessitaRicampionamento.dettaglio
    );
  }

  return {
    tabellaApplicata: 'TABELLA_8',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: inAttesa.length,
    numeroCampioniPositivi: positivesCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    vascaDettaglio,
    distribuzioneFasce
  };
}

/**
 * TABELLA 11 — Impianti idrici in strutture nosocomiali / sanitarie.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 47.
 * NOTA NORMATIVA: sono esclusi i reparti ospedalieri con pazienti a rischio molto elevato
 * e le vasche per parto in acqua (valutati con evaluateCriticalWardAndWaterBirth).
 */
export function evaluateTable11(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 11 — Impianti idrici in strutture nosocomiali / sanitarie';
  const ref = 'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 11, pag. 47';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);

  const parsed = activeRows.map(parseLegionellaSampleReading);
  const inAttesa = parsed.filter((p) => p.status === 'IN_ATTESA' || p.status === 'EMPTY');
  const valid = parsed.filter((p) => p.status !== 'IN_ATTESA' && p.status !== 'EMPTY');

  const validCount = valid.length;
  if (validCount === 0) {
    return {
      tabellaApplicata: 'TABELLA_11',
      tabellaTitolo,
      fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
      fasciaLabel: 'Nessun risultato analitico valido disponibile',
      concentrazioneMassimaRilevataUfcL: null,
      numeroCampioniTotali: activeRows.length,
      numeroCampioniValidi: 0,
      numeroCampioniInAttesa: inAttesa.length,
      numeroCampioniPositivi: 0,
      percentualePositivita: 0,
      presenzaCasi,
      confermaRisultato: conferma,
      sogliaPrevalenzaSuperata: false,
      richiedeValutazioneManuale: false,
      esitoInterpretazione:
        activeRows.length > 0
          ? `Sono presenti ${activeRows.length} punti di prelievo in struttura sanitaria in attesa di esito valido.`
          : 'Nessun campione registrato per la valutazione ai sensi della Tabella 11.',
      severitaEsito: 'IN_ATTESA',
      azioniControllo: [],
      raccomandazioniTecniche: [
        'Mantenere il monitoraggio di temperatura/disinfezione e il protocollo di sorveglianza sanitaria in attesa dei referti.'
      ],
      avvertenze: [
        'Esclusione normativa LG 2015 (pag. 46): la Tabella 11 non si applica ai reparti con pazienti a rischio molto elevato né alle vasche per parto in acqua (< LoD).'
      ],
      riferimentoNormativo: ref
    };
  }

  let maxEffUfc: number | null = null;
  let positivesCount = 0;
  let hasQualitativeOnly = false;
  const distribuzioneFasce: Record<Table11BandId, number> = {
    SINO_100: 0,
    TRA_101_1000: 0,
    TRA_1001_10000: 0,
    OLTRE_10000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of valid) {
    if (p.status === 'VALID_QUALITATIVE_POSITIVE') {
      positivesCount++;
      hasQualitativeOnly = true;
      distribuzioneFasce.TRA_101_1000++;
      continue;
    }
    if (p.status === 'VALID_ND') {
      distribuzioneFasce.SINO_100++;
      if (maxEffUfc === null) maxEffUfc = 0;
      continue;
    }
    if (p.status === 'VALID_LT' && p.upperBoundUfcL !== null) {
      if (p.upperBoundUfcL <= 100) {
        distribuzioneFasce.SINO_100++;
      } else if (p.upperBoundUfcL <= 1000) {
        distribuzioneFasce.TRA_101_1000++;
        positivesCount++;
      } else if (p.upperBoundUfcL <= 10000) {
        distribuzioneFasce.TRA_1001_10000++;
        positivesCount++;
      } else {
        distribuzioneFasce.OLTRE_10000++;
        positivesCount++;
      }
      continue;
    }
    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 100) {
      distribuzioneFasce.SINO_100++;
    } else if (val <= 1000) {
      distribuzioneFasce.TRA_101_1000++;
      positivesCount++;
    } else if (val <= 10000) {
      distribuzioneFasce.TRA_1001_10000++;
      positivesCount++;
    } else {
      distribuzioneFasce.OLTRE_10000++;
      positivesCount++;
    }
  }

  let fascia: Table11BandId = 'SINO_100';
  let fasciaLabel = 'Fino a 100 UFC/L';
  if (distribuzioneFasce.OLTRE_10000 > 0) {
    fascia = 'OLTRE_10000';
    fasciaLabel = 'Oltre 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_1001_10000 > 0) {
    fascia = 'TRA_1001_10000';
    fasciaLabel = 'Da 1.001 a 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_101_1000 > 0) {
    fascia = 'TRA_101_1000';
    fasciaLabel = 'Da 101 a 1.000 UFC/L';
  }

  const perc = Math.round((positivesCount / validCount) * 1000) / 10;
  // Confronti esatti senza arrotondamenti: 30% = 3/10, 20% = 1/5
  const exact30 = positivesCount * 10 === 3 * validCount;
  const gt30 = positivesCount * 10 > 3 * validCount;
  const lt30 = positivesCount * 10 < 3 * validCount;
  const exact20 = positivesCount * 5 === validCount;
  const gt20 = positivesCount * 5 > validCount;
  const lt20 = positivesCount * 5 < validCount;

  const azioni: string[] = [];
  const raccomandazioni: string[] = [];
  const avvertenze: string[] = [
    'Esclusione normativa LG 2015 (pag. 46): i reparti ospedalieri con pazienti a rischio molto elevato e le vasche per parto in acqua sono esclusi dalla Tabella 11 (richiesta assenza < LoD).'
  ];

  let sogliaRiferimento: number | undefined;
  let sogliaSuperata = false;
  let paritaEsatta = false;
  let richiedeValutazioneManuale = false;
  let motivoValutazioneManuale: string | undefined;
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let esitoInterpretazione = '';

  if (inAttesa.length > 0) {
    avvertenze.push(`${inAttesa.length} campione/i in attesa di referto esclusi dal denominatore di prevalenza.`);
  }
  if (hasQualitativeOnly) {
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale =
      'Almeno un campione riporta positività qualitativa senza valore numerico in UFC/L: inserire il risultato quantitativo per applicare le fasce della Tabella 11.';
    avvertenze.push(motivoValutazioneManuale);
  }
  if (conferma === 'non_confermato' && fascia !== 'SINO_100') {
    avvertenze.push(
      'Segnalato esito "Non confermato al ricampionamento": verificare con CIO/Direzione Sanitaria il mantenimento della sorveglianza potenziata.'
    );
  }

  if (fascia === 'SINO_100') {
    if (presenzaCasi === 'SI') {
      severita = 'ATTENZIONE';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L in struttura sanitaria ma in presenza di almeno un caso nosocomiale segnalato: attivare verifica epidemiologica/ambientale sui terminali e sorveglianza clinica secondo protocollo sanitario.';
      azioni.push(
        'Eseguire ricampionamento mirato sui terminali utilizzati dal paziente ed eventuale controllo sui punti a rischio molto elevato (< LoD).',
        'Valutare con il CIO / Direzione Sanitaria l\'eventuale aggiornamento della valutazione del rischio.'
      );
    } else {
      severita = 'CONFORME';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L in assenza di casi (reparti non molto critici): nessun intervento specifico di bonifica richiesto dalla Tabella 11.';
      raccomandazioni.push(
        'Mantenere il programma di sorveglianza ordinaria (controllo temperature, flussaggio e verifica disinfezione in continuo ove presente).'
      );
    }
  } else if (fascia === 'TRA_101_1000') {
    sogliaRiferimento = 30;
    if (presenzaCasi === 'SI') {
      sogliaSuperata = true;
      severita = 'CRITICO';
      esitoInterpretazione =
        'Fascia 101–1.000 UFC/L in struttura sanitaria con presenza di casi: richiesta disinfezione dell\'impianto, revisione della valutazione del rischio e sorveglianza clinica.';
      azioni.push(
        'Attivare misure immediate di disinfezione e protezione sui terminali esposti (inclusa valutazione filtri terminali 0,2 µm da parte di CIO/Direzione Sanitaria).',
        'Procedere alla revisione della valutazione del rischio della struttura sanitaria.',
        'Attivare/mantenere sorveglianza clinica sui pazienti e ricampionamento post-bonifica.'
      );
    } else {
      if (presenzaCasi === 'NON_VERIFICATO') {
        richiedeValutazioneManuale = true;
        motivoValutazioneManuale =
          motivoValutazioneManuale ||
          'Fascia 101–1.000 UFC/L (Tabella 11) con stato "Presenza casi" non verificato: accertare l\'assenza o presenza di casi nosocomiali.';
        avvertenze.push(motivoValutazioneManuale);
      }

      if (exact30) {
        paritaEsatta = true;
        richiedeValutazioneManuale = true;
        severita = 'VALUTAZIONE_MANUALE';
        motivoValutazioneManuale =
          `Prevalenza esattamente pari al 30% (${positivesCount}/${validCount} campioni positivi) in fascia 101–1.000 UFC/L (Tabella 11): le Linee Guida 2015 distinguono "< 30%" e "> 30%" senza assegnare automaticamente il valore esatto 30%. È richiesta decisione congiunta di professionista, CIO e Direzione Sanitaria.`;
        esitoInterpretazione =
          `Fascia 101–1.000 UFC/L in assenza di casi con prevalenza esattamente pari al 30% (${positivesCount}/${validCount}): richiesta valutazione manuale tecnico-sanitaria.`;
        azioni.push(
          'Ripetere immediatamente il campionamento per conferma analitica.',
          'Valutazione manuale richiesta (soglia 30%): decidere con il CIO / Direzione Sanitaria l\'attivazione immediata della disinfezione estesa e della revisione del DVR/PSA.'
        );
      } else if (gt30) {
        sogliaSuperata = true;
        severita = conferma === 'non_confermato' ? 'ATTENZIONE' : 'AZIONE_RICHIESTA';
        esitoInterpretazione =
          `Fascia 101–1.000 UFC/L in assenza di casi con oltre il 30% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento; se il risultato è confermato, eseguire disinfezione dell'impianto e revisione della valutazione del rischio.`;
        if (conferma === 'confermato') {
          severita = 'CRITICO';
          azioni.push(
            'Risultato confermato su oltre il 30% dei campioni: eseguire la disinfezione dell\'impianto tramite personale tecnico qualificato.',
            'Procedere alla revisione della valutazione del rischio (PSA/DVR sanitario).',
            'Ripetere il campionamento di controllo al termine delle operazioni di bonifica.'
          );
        } else {
          azioni.push(
            'Ripetere il campionamento su punti rappresentativi/positivi per verificare la conferma del risultato.',
            'Se il superamento è confermato, procedere alla disinfezione dell\'impianto e alla revisione della valutazione del rischio.'
          );
        }
      } else if (lt30) {
        severita = 'ATTENZIONE';
        esitoInterpretazione =
          `Fascia 101–1.000 UFC/L in assenza di casi con meno del 30% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento almeno nei punti positivi; se confermato, adottare idonee misure di controllo.`;
        if (conferma === 'confermato') {
          azioni.push(
            'Risultato confermato su meno del 30% dei campioni: adottare idonee misure di controllo (bonifica mirata punti positivi, verifica termica/biocida, flussaggi) e monitorare l\'andamento.'
          );
        } else {
          azioni.push(
            'Ripetere il campionamento almeno nei punti risultati positivi per conferma del dato analitico.',
            'Qualora confermato, applicare le misure correttive mirate definite con il CIO/responsabile impianto.'
          );
        }
      }
    }
  } else if (fascia === 'TRA_1001_10000') {
    sogliaRiferimento = 20;
    if (presenzaCasi === 'SI') {
      sogliaSuperata = true;
      severita = 'CRITICO';
      esitoInterpretazione =
        'Fascia 1.001–10.000 UFC/L in struttura sanitaria con presenza di casi: disinfezione immediata, revisione della valutazione del rischio, sorveglianza clinica e divieto/restrizione aerosol (docce).';
      azioni.push(
        'Eseguire la disinfezione immediata dell\'impianto tramite personale qualificato e ripetere il campionamento di controllo.',
        'Attivare o intensificare la sorveglianza clinica nei reparti coinvolti.',
        'Evitare l\'uso di docce o dispositivi generanti aerosol (ovvero installare filtrazione terminale assoluta secondo disposizione sanitaria) fino al rientro dei valori.',
        'Eseguire la revisione della valutazione del rischio.'
      );
    } else {
      if (presenzaCasi === 'NON_VERIFICATO') {
        richiedeValutazioneManuale = true;
        motivoValutazioneManuale =
          motivoValutazioneManuale ||
          'Fascia 1.001–10.000 UFC/L (Tabella 11) con stato "Presenza casi" non verificato: verificare in Sezione 7/8.8 l\'eventuale presenza di casi nosocomiali.';
        avvertenze.push(motivoValutazioneManuale);
      }

      if (exact20) {
        paritaEsatta = true;
        richiedeValutazioneManuale = true;
        severita = 'VALUTAZIONE_MANUALE';
        motivoValutazioneManuale =
          `Prevalenza esattamente pari al 20% (${positivesCount}/${validCount} campioni positivi) in fascia 1.001–10.000 UFC/L (Tabella 11): la linea guida distingue "< 20%" e "> 20%" senza classificare automaticamente la parità esatta. Richiesta decisione tecnica e sanitaria (CIO/Direzione Sanitaria).`;
        esitoInterpretazione =
          `Fascia 1.001–10.000 UFC/L in assenza di casi con prevalenza esattamente pari al 20% (${positivesCount}/${validCount}): valutazione manuale richiesta.`;
        azioni.push(
          'Valutazione manuale richiesta sulla soglia del 20% (CIO / Direzione Sanitaria / Professionista).',
          'In via cautelativa: eseguire ricampionamento immediato di conferma, disporre la disinfezione/revisione VR se la contaminazione risulta sistemica, attivare sorveglianza clinica e valutare restrizioni sulle docce.'
        );
      } else if (gt20) {
        sogliaSuperata = true;
        severita = 'CRITICO';
        esitoInterpretazione =
          `Fascia 1.001–10.000 UFC/L in assenza di casi con oltre il 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): disinfezione dell'impianto, revisione della valutazione del rischio, sorveglianza clinica e sospensione/cautela su docce e aerosol.`;
        azioni.push(
          'Eseguire la disinfezione dell\'impianto idrico tramite personale qualificato e ripetere il campionamento di controllo.',
          'Effettuare la revisione urgente della valutazione del rischio.',
          'Attivare la sorveglianza clinica sui pazienti dei reparti esposti.',
          'Sospendere l\'uso di docce o pratiche che generano aerosol (salvo installazione di idonei filtri terminali approvati dal CIO) fino a verifica del rientro analitico.'
        );
      } else if (lt20) {
        severita = conferma === 'confermato' ? 'CRITICO' : 'AZIONE_RICHIESTA';
        sogliaSuperata = conferma === 'confermato';
        esitoInterpretazione =
          `Fascia 1.001–10.000 UFC/L in assenza di casi con meno del 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento per conferma; se confermato, eseguire disinfezione e revisione della valutazione del rischio.`;
        if (conferma === 'confermato') {
          azioni.push(
            'Risultato confermato su meno del 20% dei campioni: procedere alla disinfezione dell\'impianto/settore interessato tramite personale qualificato.',
            'Eseguire la revisione della valutazione del rischio e verificare con ricampionamento l\'efficacia dell\'intervento.',
            'Valutare misure di protezione cautelativa sull\'erogazione ad aerosol (docce) nei locali risultati positivi fino a negativizzazione.'
          );
        } else {
          azioni.push(
            'Ripetere immediatamente il campionamento per confermare la colonizzazione nella fascia 1.001–10.000 UFC/L.',
            'Se il dato viene confermato, eseguire disinfezione e revisione della valutazione del rischio.'
          );
        }
      }
    }
  } else {
    // OLTRE_10000
    sogliaSuperata = true;
    severita = 'CRITICO';
    esitoInterpretazione =
      'Concentrazione oltre 10.000 UFC/L in struttura sanitaria (sia in assenza che in presenza di casi): disinfezione immediata, revisione urgente della valutazione del rischio, sorveglianza clinica e blocco dell\'esposizione ad aerosol (docce/abluzioni).';
    azioni.push(
      'Attivare immediatamente la disinfezione dell\'impianto tramite personale qualificato e ripetere i campionamenti post-bonifica.',
      'Eseguire la revisione urgente della valutazione del rischio e dell\'assetto impiantistico.',
      'Attivare la sorveglianza clinica attiva nei reparti interessati.',
      'Vietare l\'utilizzo di docce e terminali generanti aerosol (o installare idonei filtri terminali 0,2 µm su indicazione della Direzione Sanitaria) fino a esito conforme di verifica.'
    );
  }

  return {
    tabellaApplicata: 'TABELLA_11',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: inAttesa.length,
    numeroCampioniPositivi: positivesCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaRiferimento: sogliaRiferimento,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    paritaEsattaSogliaPrevalenza: paritaEsatta,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce
  };
}

/**
 * ESCLUSIONE TABELLA 11 — Reparti ospedalieri con pazienti a rischio molto elevato
 * e vasche per parto in acqua.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 46 e Pag. 48.
 * Criterio: assenza di Legionella inferiore al limite di rilevabilità del metodo analitico normato
 * (< LoD, e comunque sempre < 100 UFC/L), non assimilabile a una generica tolleranza di 100 UFC/L.
 */
export function evaluateCriticalWardAndWaterBirth(
  input: AnalyticalEvaluationInput
): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Esclusione Tabella 11 — Reparti a rischio molto elevato e vasche parto in acqua';
  const ref = 'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Esclusione Tabella 11, pag. 46 e pag. 48';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);
  const globalLod =
    typeof input.metodoLoDUfcL === 'number' && Number.isFinite(input.metodoLoDUfcL) && input.metodoLoDUfcL > 0
      ? Math.round(input.metodoLoDUfcL)
      : null;

  const parsed = activeRows.map(parseLegionellaSampleReading);
  const inAttesa = parsed.filter((p) => p.status === 'IN_ATTESA' || p.status === 'EMPTY');
  const valid = parsed.filter((p) => p.status !== 'IN_ATTESA' && p.status !== 'EMPTY');
  const validCount = valid.length;

  if (validCount === 0) {
    return {
      tabellaApplicata: 'CRITICI_PARTO_ACQUA',
      tabellaTitolo,
      fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
      fasciaLabel: 'Nessun risultato analitico valido disponibile',
      concentrazioneMassimaRilevataUfcL: null,
      numeroCampioniTotali: activeRows.length,
      numeroCampioniValidi: 0,
      numeroCampioniInAttesa: inAttesa.length,
      numeroCampioniPositivi: 0,
      percentualePositivita: 0,
      presenzaCasi,
      confermaRisultato: conferma,
      sogliaPrevalenzaRiferimento: 0,
      sogliaPrevalenzaSuperata: false,
      richiedeValutazioneManuale: false,
      esitoInterpretazione:
        activeRows.length > 0
          ? `Sono presenti ${activeRows.length} campioni di reparto molto critico/parto in acqua in attesa di referto valido (< LoD).`
          : 'Nessun campione registrato per la verifica di assenza (< LoD) nei reparti a rischio molto elevato / vasche parto in acqua.',
      severitaEsito: 'IN_ATTESA',
      azioniControllo: [],
      raccomandazioniTecniche: [
        'Verificare con il laboratorio accreditato il limite di rilevabilità (LoD) del metodo ISO 11731 adottato (comunque < 100 UFC/L).'
      ],
      avvertenze: [],
      riferimentoNormativo: ref
    };
  }

  let detectedCount = 0;
  let undeterminedLodCount = 0;
  let maxEffUfc: number | null = null;
  let missingExplicitLod = globalLod === null;
  const distribuzioneFasce: Record<CriticalLodBandId, number> = {
    NON_RILEVABILE_LT_LOD: 0,
    RILEVATA_GE_LOD: 0,
    LOD_NON_DETERMINATO: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of valid) {
    const rowLod =
      typeof p.row.metodoLoDUfcL === 'number' && Number.isFinite(p.row.metodoLoDUfcL) && p.row.metodoLoDUfcL > 0
        ? Math.round(p.row.metodoLoDUfcL)
        : globalLod;
    if (rowLod === null) {
      missingExplicitLod = true;
    }

    if (p.status === 'VALID_ND') {
      distribuzioneFasce.NON_RILEVABILE_LT_LOD++;
      if (maxEffUfc === null) maxEffUfc = 0;
      continue;
    }

    if (p.status === 'VALID_QUALITATIVE_POSITIVE') {
      detectedCount++;
      distribuzioneFasce.RILEVATA_GE_LOD++;
      continue;
    }

    if (p.status === 'VALID_LT' && p.upperBoundUfcL !== null) {
      const bound = p.upperBoundUfcL;
      const effectiveLodCap = rowLod ?? 100;
      if (bound > 100 || (rowLod !== null && bound > rowLod)) {
        undeterminedLodCount++;
        distribuzioneFasce.LOD_NON_DETERMINATO++;
      } else if (bound <= effectiveLodCap) {
        distribuzioneFasce.NON_RILEVABILE_LT_LOD++;
      }
      continue;
    }

    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val > 0) {
      // Qualsiasi carica rilevata (≥ LoD e comunque > 0 UFC/L) in reparto molto critico / parto in acqua è non conforme
      detectedCount++;
      distribuzioneFasce.RILEVATA_GE_LOD++;
    } else {
      distribuzioneFasce.NON_RILEVABILE_LT_LOD++;
    }
  }

  const perc = Math.round((detectedCount / validCount) * 1000) / 10;
  const avvertenze: string[] = [];
  if (missingExplicitLod) {
    avvertenze.push(
      'LoD analitico del laboratorio non specificato esplicitamente: nei reparti a rischio molto elevato e per le vasche parto in acqua l\'assenza di Legionella va verificata rispetto al LoD del metodo normato (< LoD, e comunque sempre < 100 UFC/L).'
    );
  }
  if (inAttesa.length > 0) {
    avvertenze.push(`${inAttesa.length} campione/i in attesa di referto.`);
  }

  let fascia: CriticalLodBandId = 'NON_RILEVABILE_LT_LOD';
  let fasciaLabel = globalLod
    ? `Non rilevabile (< LoD = ${globalLod} UFC/L)`
    : 'Assenza (< LoD del metodo; < 100 UFC/L)';
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let esitoInterpretazione = '';
  let richiedeValutazioneManuale = false;
  let motivoValutazioneManuale: string | undefined;
  const azioni: string[] = [];
  const raccomandazioni: string[] = [];

  if (detectedCount > 0) {
    fascia = 'RILEVATA_GE_LOD';
    fasciaLabel = 'Legionella rilevata (≥ LoD) — Non conforme al criterio di assenza';
    severita = 'CRITICO';
    esitoInterpretazione =
      `Rilevata presenza di Legionella in ${detectedCount}/${validCount} campioni (${perc}%) in reparto a rischio molto elevato / parto in acqua: esclusa applicazione della Tabella 11, richiesta assenza (< LoD) non rispettata.`;
    azioni.push(
      'Sospendere immediatamente l\'uso dell\'acqua tal quale per pazienti altamente vulnerabili o per vasche parto in acqua e garantire utilizzo di acqua sterile o dotata di filtrazione terminale assoluta (0,2 µm) su indicazione del CIO/Direzione Sanitaria.',
      'Eseguire bonifica/disinfezione mirata del circuito tramite personale tecnico qualificato e revisione urgente della valutazione del rischio.',
      'Ripetere il campionamento di verifica fino a documentata assenza inferiore al LoD del metodo (< LoD).'
    );
  } else if (undeterminedLodCount > 0) {
    fascia = 'LOD_NON_DETERMINATO';
    fasciaLabel = globalLod
      ? `Verifica LoD incompleta (valori "< X" superiori a LoD ${globalLod} UFC/L)`
      : 'Verifica LoD non conclusiva';
    severita = 'VALUTAZIONE_MANUALE';
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale =
      globalLod !== null
        ? `${undeterminedLodCount} campione/i riportano limite "< X" superiore al LoD impostato (${globalLod} UFC/L): il referto non dimostra l'assenza sotto il LoD del metodo.`
        : `${undeterminedLodCount} campione/i riportano un limite superiore a 100 UFC/L: non è dimostrato il criterio < LoD e < 100 UFC/L.`;
    esitoInterpretazione = motivoValutazioneManuale;
    azioni.push(
      'Verificare sul rapporto di prova originale il LoD esatto del laboratorio accreditato o ripetere l\'analisi con sensibilità adeguata (< LoD).'
    );
  } else {
    esitoInterpretazione =
      'Assenza di Legionella (< LoD del metodo analitico): condizione conforme per reparti a rischio molto elevato e vasche per parto in acqua.';
    raccomandazioni.push(
      'Mantenere il monitoraggio frequente dedicato, le barriere terminali previste dal PSA e il controllo rigoroso di temperature e disinfezione.'
    );
  }

  return {
    tabellaApplicata: 'CRITICI_PARTO_ACQUA',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: inAttesa.length,
    numeroCampioniPositivi: detectedCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaRiferimento: 0,
    sogliaPrevalenzaSuperata: detectedCount > 0,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce
  };
}

function evaluateByTableId(
  tableId: AnalyticalTableId,
  input: AnalyticalEvaluationInput
): AnalyticalTableEvaluation {
  switch (tableId) {
    case 'TABELLA_7':
      return evaluateTable7(input);
    case 'TABELLA_8':
      return evaluateTable8(input);
    case 'TABELLA_11':
      return evaluateTable11(input);
    case 'CRITICI_PARTO_ACQUA':
      return evaluateCriticalWardAndWaterBirth(input);
    case 'TABELLA_6':
    default:
      return evaluateTable6(input);
  }
}

export function evaluateAnalyticalResultsForSurvey(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): MultiPlantAnalyticalEvaluation {
  void thresholds;
  const s = data.structure || ({} as StructureIdentification);
  const activeRows = getActiveRows(data.legionellaRows || []);
  const primaryTable = resolveApplicableAnalyticalTable(data);
  const presenzaCasi = resolveCasesPresence(data);
  const confermaRisultato = resolveConfirmationState(data);
  const metodoLoDUfcL = s.legionellaMetodoLoDUfcL ?? null;

  const isSanitaria = isHealthcareFacility(data);
  const selectedRaw = normalizeAnalyticalTableId(s.tabellaRiferimento || primaryTable);

  // Controllo coerenza tra tipologia d'impianto/struttura reale e tabella selezionata
  let conflittoTabellaImpianto = false;
  const conflictNotes: string[] = [];

  if (selectedRaw === 'TABELLA_11' && s.tipologia && !isSanitaria && s.tipologia !== 'altro') {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: è stata selezionata la Tabella 11 (strutture nosocomiali/sanitarie), ma la struttura non è dichiarata sanitaria né presenta locali sanitari interni.'
    );
  }
  if (selectedRaw === 'TABELLA_6' && isSanitaria && s.repartiCriticiPartoAcqua !== 'SI') {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: la struttura è sanitaria/nosocomiale (o contiene locali sanitari), quindi per gli impianti idrici si applica la Tabella 11 LG 2015 e non la Tabella 6.'
    );
  }
  if (selectedRaw === 'TABELLA_7' && data.coolingTowers?.presente === 'NO') {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: selezionata Tabella 7 (torri evaporative), ma in Sezione 3 le torri evaporative risultano assenti.'
    );
  }
  if (
    selectedRaw === 'TABELLA_8' &&
    (data.otherPlantsPresence?.vasche === 'assente' || data.otherPlantsPresence?.vasche === 'na')
  ) {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: selezionata Tabella 8 (vasche idromassaggio), ma in Sezione 5 le vasche risultano assenti/N.A.'
    );
  }

  // Raggruppa campioni per ambito impiantistico specifico quando dichiarato nelle singole righe
  const rowsWithScope = activeRows.filter((r) => !!r.impiantoAssociato);
  const scopeGroups = new Map<AnalyticalTableId, LegionellaSamplingRow[]>();

  if (rowsWithScope.length > 0) {
    for (const r of activeRows) {
      const rowTable = r.impiantoAssociato
        ? resolveApplicableAnalyticalTable(data, r.impiantoAssociato)
        : primaryTable;
      const existing = scopeGroups.get(rowTable) || [];
      existing.push(r);
      scopeGroups.set(rowTable, existing);
    }
  } else {
    scopeGroups.set(primaryTable, activeRows);
  }

  const primaryRows = scopeGroups.get(primaryTable) || (rowsWithScope.length === 0 ? activeRows : []);
  const valutazionePrincipale = evaluateByTableId(primaryTable, {
    rows: primaryRows,
    presenzaCasi,
    confermaRisultato,
    metodoLoDUfcL
  });

  if (conflictNotes.length > 0) {
    valutazionePrincipale.avvertenze = [...conflictNotes, ...valutazionePrincipale.avvertenze];
  }

  const valutazioniSecondarie: AnalyticalTableEvaluation[] = [];
  for (const [tableId, groupRows] of scopeGroups.entries()) {
    if (tableId === primaryTable) continue;
    valutazioniSecondarie.push(
      evaluateByTableId(tableId, {
        rows: groupRows,
        presenzaCasi,
        confermaRisultato,
        metodoLoDUfcL
      })
    );
  }

  // Avviso se presenti torri o vasche o reparti critici nello stesso edificio ma non separati in righe con ambito specifico
  if (primaryTable === 'TABELLA_11' && s.repartiCriticiPartoAcqua === 'SI' && !scopeGroups.has('CRITICI_PARTO_ACQUA')) {
    valutazionePrincipale.avvertenze.push(
      'Reparti critici / vasche parto in acqua dichiarati "Sì": attribuire l\'ambito "Reparto critico / Parto in acqua (< LoD)" ai relativi campioni in Sezione 8.8 per valutarli separatamente rispetto alla Tabella 11.'
    );
  }
  if (primaryTable !== 'TABELLA_7' && data.coolingTowers?.presente === 'SI' && !scopeGroups.has('TABELLA_7')) {
    valutazionePrincipale.avvertenze.push(
      'Torri evaporative presenti nella struttura: gli eventuali campioni delle torri vanno associati all\'ambito "Torre evaporativa (Tab. 7)" per non confonderli con l\'impianto idrico.'
    );
  }
  if (primaryTable !== 'TABELLA_8' && data.otherPlantsPresence?.vasche === 'presente' && !scopeGroups.has('TABELLA_8')) {
    valutazionePrincipale.avvertenze.push(
      'Vasche idromassaggio presenti nella struttura: associare i relativi campioni all\'ambito "Vasca idromassaggio (Tab. 8)".'
    );
  }

  const notaSelezioneTabella =
    'La tabella di riferimento è determinata dalla tipologia reale dell\'impianto e del contesto espositivo (Tab. 6 impianti idrici civili/industriali, Tab. 7 torri/condensatori, Tab. 8 vasche idromassaggio, Tab. 11 strutture sanitarie, esclusione < LoD per reparti molto critici/parto in acqua), mai dalla sola classe di priorità Allegato VIII.';

  return {
    valutazionePrincipale,
    valutazioniSecondarie,
    notaSelezioneTabella,
    conflittoTabellaImpianto
  };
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

export interface CalculateLotPrevalenceOptions {
  presenzaCasi?: AnalyticalCasesState | boolean;
  confermaRisultato?: AnalyticalConfirmationState | boolean;
  repartiCriticiPartoAcqua?: FourState;
  metodoLoDUfcL?: number | null;
  isSanitaria?: boolean;
}

export function calculateLotPrevalence(
  rows: LegionellaSamplingRow[],
  tabellaRiferimento: string,
  _classePriorita?: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS,
  options?: CalculateLotPrevalenceOptions
): LotPrevalenceAssessment {
  const t = sanitizeAlertThresholds(thresholds);
  const normTable = normalizeAnalyticalTableId(tabellaRiferimento);
  const activeRows = getActiveRows(rows || []);

  // Nota: _classePriorita è mantenuto solo per retrocompatibilità della firma,
  // ma NON determina mai la tabella né la soglia di prevalenza (LG 2015 dipende dall'impianto/contesto reale).
  const evalInput: AnalyticalEvaluationInput = {
    rows: activeRows,
    presenzaCasi: options?.presenzaCasi ?? 'NON_VERIFICATO',
    confermaRisultato: options?.confermaRisultato ?? 'NON_SPECIFICATO',
    metodoLoDUfcL: options?.metodoLoDUfcL ?? null
  };

  const analytical = evaluateByTableId(normTable, evalInput);

  // Supporto a soglie di allerta interne personalizzate dall'utente nelle Impostazioni
  const isCustomThresholds = !areAlertThresholdsDefault(t);
  let customPositivesCount: number | null = null;
  if (isCustomThresholds && activeRows.length > 0) {
    const customFallbackLimit =
      normTable === 'CRITICI_PARTO_ACQUA' || normTable === 'TABELLA_8' || options?.repartiCriticiPartoAcqua === 'SI'
        ? formatLegionellaLimitLabel(t.legionellaCriticoUfcL)
        : formatLegionellaLimitLabel(t.legionellaOrdinarioUfcL);
    let cPos = 0;
    for (const r of activeRows) {
      const esito =
        evaluateSampleConformity(r.valoreRilevato || '', r.limiteRiferimento || customFallbackLimit, false, t) ||
        r.esitoConformita;
      if (esito === 'superamento') cPos++;
    }
    customPositivesCount = cPos;
  }

  const totali = analytical.numeroCampioniValidi > 0 ? analytical.numeroCampioniValidi : activeRows.length;
  const positivi = customPositivesCount !== null ? customPositivesCount : analytical.numeroCampioniPositivi;
  const perc = totali > 0 ? Math.round((positivi / totali) * 1000) / 10 : 0;

  let soglia = analytical.sogliaPrevalenzaRiferimento ?? 20;
  if (normTable === 'TABELLA_7') soglia = 0;
  if (normTable === 'TABELLA_8') soglia = 0;
  if (normTable === 'CRITICI_PARTO_ACQUA') soglia = 0;

  if (totali === 0) {
    return {
      totaleCampioni: 0,
      positiviConta: 0,
      percentualePositivi: 0,
      sogliaAttivazione: soglia,
      sogliaSuperata: false,
      tabellaApplicata: normTable,
      giudizioPrevalenza: analytical.esitoInterpretazione,
      azioniRichieste: [],
      richiedeValutazioneManuale: analytical.richiedeValutazioneManuale,
      analyticalEvaluation: analytical
    };
  }

  let giudizio = '';
  if (analytical.richiedeValutazioneManuale && analytical.paritaEsattaSogliaPrevalenza) {
    giudizio = `VALUTAZIONE MANUALE: Prevalenza esattamente pari a ${perc}% (${positivi}/${totali}) su soglia ${soglia}% (${analytical.fasciaLabel})`;
  } else if (analytical.sogliaPrevalenzaSuperata) {
    giudizio =
      normTable === 'CRITICI_PARTO_ACQUA'
        ? `NON CONFORME (< LoD): ${positivi} campione/i rilevati su ${totali} (${perc}%)`
        : `AZIONE / CRITICITÀ (${analytical.fasciaLabel}): ${positivi}/${totali} positivi (${perc}%)`;
  } else if (positivi > 0) {
    giudizio = `MONITORAGGIO (${analytical.fasciaLabel}): ${positivi}/${totali} (${perc}%) — ${analytical.esitoInterpretazione}`;
  } else {
    giudizio = `CONFORME (${analytical.fasciaLabel}): 0 positivi su ${totali} campioni`;
  }

  const azioniRichieste =
    analytical.azioniControllo.length > 0
      ? analytical.azioniControllo
      : analytical.raccomandazioniTecniche;

  return {
    totaleCampioni: totali,
    positiviConta: positivi,
    percentualePositivi: perc,
    sogliaAttivazione: soglia,
    sogliaSuperata: analytical.sogliaPrevalenzaSuperata,
    tabellaApplicata: normTable,
    giudizioPrevalenza: giudizio,
    azioniRichieste,
    richiedeValutazioneManuale: analytical.richiedeValutazioneManuale,
    analyticalEvaluation: analytical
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

export function getThreeStageRiskLevel(
  pOrScore: number | null | undefined,
  g?: number | null
): IstisanRiskLevel {
  if (typeof g === 'number') {
    return classifyIstisanMatrixCell(pOrScore, g);
  }
  return 'INCOMPLETO';
}

export function recalculateThreeStageNode(node: ThreeStageRiskNode): ThreeStageRiskNode {
  const sistemaInteressato = (node.sistemaInteressato || '').trim();
  const componente = (node.componente || '').trim();
  const pericolo = (node.pericolo || '').trim();
  const eventoPericoloso = (node.eventoPericoloso || node.descrizionePericolo || '').trim();
  const fontePericolo = (node.fontePericolo || '').trim();
  const modalitaEsposizione = (node.modalitaEsposizione || '').trim();
  const evidenzaIniziale = (node.evidenzaIniziale || '').trim();
  const motivazioneIniziale = (node.motivazioneIniziale || '').trim();

  const nomeNodo =
    (node.nomeNodo || '').trim() ||
    [sistemaInteressato, componente].filter(Boolean).join(' · ') ||
    'Evento pericoloso';
  const descrizionePericolo = eventoPericoloso || (node.descrizionePericolo || '').trim();

  // Fase 1 — Rischio iniziale P x G secondo matrice ISTISAN 22/32 Tabella 6
  const p0 = parseScore1to5(node.probabilitaIniziale);
  const g0 = parseScore1to5(node.gravitaIniziale);
  const rischioIniziale = p0 && g0 ? p0 * g0 : null;
  const livelloIniziale = classifyIstisanMatrixCell(p0, g0);

  // Fase 2 — Valutazione delle misure di controllo esistenti
  // Una misura NON può essere considerata efficace solo perché dichiarata presente.
  const misuraControllo = (node.misuraControllo || '').trim();
  const descrizioneMisura = (node.descrizioneMisura || '').trim();
  const evidenzaDocumentaleMisura = (node.evidenzaDocumentaleMisura || '').trim();
  const evidenzaStrumentaleMisura = (node.evidenzaStrumentaleMisura || '').trim();
  const ultimaVerificaMisura = (node.ultimaVerificaMisura || '').trim();
  const frequenzaMonitoraggioMisura = (node.frequenzaMonitoraggioMisura || '').trim();
  const responsabileMisura = (node.responsabileMisura || '').trim();
  const giudizioEfficaciaMisura: ControlMeasureEffectiveness =
    node.giudizioEfficaciaMisura === 'EFFICACE' ||
    node.giudizioEfficaciaMisura === 'PARZIALMENTE_EFFICACE' ||
    node.giudizioEfficaciaMisura === 'INEFFICACE' ||
    node.giudizioEfficaciaMisura === 'NON_VERIFICATA'
      ? node.giudizioEfficaciaMisura
      : 'NON_VERIFICATA';
  const motivazioneGiudizioMisura = (node.motivazioneGiudizioMisura || '').trim();

  const hasControlEvidence = Boolean(evidenzaDocumentaleMisura || evidenzaStrumentaleMisura);
  const efficaciaConEvidenza =
    giudizioEfficaciaMisura === 'EFFICACE' &&
    hasControlEvidence &&
    Boolean(ultimaVerificaMisura) &&
    Boolean(motivazioneGiudizioMisura);

  const misuraValidazioneAvvisi: string[] = [];
  if (giudizioEfficaciaMisura === 'EFFICACE' && !efficaciaConEvidenza) {
    misuraValidazioneAvvisi.push(
      'Misura dichiarata "Efficace" priva di evidenza documentale/strumentale, data ultima verifica o motivazione: l\'efficacia del controllo deve essere dimostrata attraverso evidenze.'
    );
  }

  // Fase 3A — Rivalutazione manuale del rischio dopo la verifica delle misure
  // Regola tassativa: NESSUNA riduzione automatica della probabilità in funzione del campo storico C (efficaciaControlloC).
  // Retrocompatibilità: preserva eventuali valori già salvati in vecchi sopralluoghi (probabilitaResidua + rischioResiduo).
  const hasLegacyResidual =
    node.probabilitaRivalutata === undefined &&
    parseScore1to5(node.probabilitaResidua) !== null &&
    (Boolean(node.motivazioneRivalutazione?.trim()) ||
      (typeof node.rischioResiduo === 'number' && node.rischioResiduo > 0));

  const rawPRiv =
    node.probabilitaRivalutata !== undefined
      ? node.probabilitaRivalutata
      : hasLegacyResidual
      ? node.probabilitaResidua
      : null;
  const rawGRiv =
    node.gravitaRivalutata !== undefined
      ? node.gravitaRivalutata
      : hasLegacyResidual && parseScore1to5(rawPRiv) !== null
      ? node.gravitaIniziale
      : null;

  const pRiv = parseScore1to5(rawPRiv);
  const gRiv = parseScore1to5(rawGRiv);
  const rischioRivalutato = pRiv && gRiv ? pRiv * gRiv : null;
  const livelloRivalutato = classifyIstisanMatrixCell(pRiv, gRiv);
  const motivazioneRivalutazione = (node.motivazioneRivalutazione || '').trim();
  const evidenzeRivalutazione = (node.evidenzeRivalutazione || '').trim();

  if (
    p0 !== null &&
    pRiv !== null &&
    pRiv < p0 &&
    (giudizioEfficaciaMisura === 'NON_VERIFICATA' || giudizioEfficaciaMisura === 'INEFFICACE')
  ) {
    misuraValidazioneAvvisi.push(
      'Riduzione della probabilità in Fase 3A non supportata: la misura di controllo risulta «Non verificata» o «Inefficace». Dimostrare prima l\'efficacia con evidenze.'
    );
  }

  // Fase 3B — Valutazione previsionale dopo azioni di miglioramento programmate (NESSUNA riduzione automatica)
  const azioneMiglioramento = (node.azioneMiglioramento || '').trim();
  const responsabileMiglioramento = (node.responsabileMiglioramento || '').trim();
  const scadenzaMiglioramento = (node.scadenzaMiglioramento || '').trim();
  const statoAttuazioneMiglioramento: ImprovementImplementationStatus =
    node.statoAttuazioneMiglioramento === 'PROGRAMMATA' ||
    node.statoAttuazioneMiglioramento === 'IN_CORSO' ||
    node.statoAttuazioneMiglioramento === 'REALIZZATA_VERIFICATA' ||
    node.statoAttuazioneMiglioramento === 'NON_PREVISTA'
      ? node.statoAttuazioneMiglioramento
      : 'PROGRAMMATA';

  const pAtt = parseScore1to5(node.probabilitaPostIntervento);
  const rawGAtt =
    node.gravitaPostIntervento !== undefined
      ? node.gravitaPostIntervento
      : pAtt !== null && typeof node.rischioPostIntervento === 'number' && node.rischioPostIntervento > 0
      ? node.gravitaIniziale
      : null;
  const gAtt = parseScore1to5(rawGAtt);
  const rischioPostIntervento = pAtt && gAtt ? pAtt * gAtt : null;
  const livelloPostIntervento = classifyIstisanMatrixCell(pAtt, gAtt);
  const rischioAttesoNonAncoraRaggiunto = statoAttuazioneMiglioramento !== 'REALIZZATA_VERIFICATA';

  // Controllo completezza per singolo evento
  const missing: string[] = [];
  if (!sistemaInteressato) missing.push('Sistema interessato');
  if (!componente) missing.push('Componente');
  if (!pericolo) missing.push('Pericolo');
  if (!eventoPericoloso) missing.push('Evento pericoloso');
  if (!fontePericolo) missing.push('Fonte del pericolo');
  if (!modalitaEsposizione) missing.push('Modalità di esposizione');
  if (!evidenzaIniziale) missing.push('Evidenza documentale/strumentale iniziale');
  if (!p0 || !g0) missing.push('Probabilità P e Gravità G iniziali');
  if (!motivazioneIniziale) missing.push('Motivazione punteggi iniziali');

  if (!misuraControllo) missing.push('Misura di controllo esistente');
  if (!descrizioneMisura) missing.push('Descrizione della misura di controllo');
  if (!hasControlEvidence) missing.push('Evidenza documentale o strumentale della misura');
  if (!ultimaVerificaMisura) missing.push('Data ultima verifica misura');
  if (!frequenzaMonitoraggioMisura) missing.push('Frequenza monitoraggio misura');
  if (!responsabileMisura) missing.push('Responsabile misura');
  if (giudizioEfficaciaMisura === 'NON_VERIFICATA') missing.push('Giudizio di efficacia misura');
  if (!motivazioneGiudizioMisura) missing.push('Motivazione giudizio efficacia misura');

  if (!pRiv || !gRiv) missing.push('P e G rivalutate dal tecnico');
  if (!motivazioneRivalutazione) missing.push('Motivazione della rivalutazione');
  if (!evidenzeRivalutazione) missing.push('Evidenze a supporto della rivalutazione');

  if (azioneMiglioramento && statoAttuazioneMiglioramento !== 'NON_PREVISTA') {
    if (!responsabileMiglioramento) missing.push('Responsabile azione di miglioramento');
    if (!scadenzaMiglioramento) missing.push('Scadenza azione di miglioramento');
    if (!pAtt || !gAtt) missing.push('P e G attese post-miglioramento');
  }

  const valutazioneCompleta = missing.length === 0 && misuraValidazioneAvvisi.length === 0;
  const etichettaCompletezza = valutazioneCompleta ? 'COMPLETA' : INCOMPLETE_EVALUATION_MESSAGE;

  return {
    ...node,
    sistemaInteressato,
    componente,
    pericolo,
    eventoPericoloso,
    fontePericolo,
    modalitaEsposizione,
    evidenzaIniziale,
    nomeNodo,
    descrizionePericolo,
    probabilitaIniziale: p0,
    gravitaIniziale: g0,
    motivazioneIniziale,
    rischioIniziale,
    livelloIniziale,
    misuraControllo,
    descrizioneMisura,
    evidenzaDocumentaleMisura,
    evidenzaStrumentaleMisura,
    ultimaVerificaMisura,
    frequenzaMonitoraggioMisura,
    responsabileMisura,
    giudizioEfficaciaMisura,
    motivazioneGiudizioMisura,
    efficaciaConEvidenza,
    misuraValidazioneAvvisi,
    probabilitaRivalutata: pRiv,
    gravitaRivalutata: gRiv,
    motivazioneRivalutazione,
    evidenzeRivalutazione,
    rischioRivalutato,
    livelloRivalutato,
    probabilitaResidua: pRiv,
    rischioResiduo: rischioRivalutato,
    livelloResiduo: livelloRivalutato,
    azioneMiglioramento,
    responsabileMiglioramento,
    scadenzaMiglioramento,
    statoAttuazioneMiglioramento,
    probabilitaPostIntervento: pAtt,
    gravitaPostIntervento: gAtt,
    motivazioneRischioAtteso: (node.motivazioneRischioAtteso || '').trim(),
    rischioPostIntervento,
    livelloPostIntervento,
    rischioAttesoNonAncoraRaggiunto,
    valutazioneCompleta,
    campiMancantiValutazione: missing,
    etichettaCompletezza
  };
}

/**
 * Crea un singolo nodo di rischio a tre stadi completamente vuoto,
 * privo di pericoli, punteggi, misure di controllo, giudizi o azioni precompilate.
 */
export function createEmptyThreeStageNode(nodoId?: string): ThreeStageRiskNode {
  return recalculateThreeStageNode({
    nodoId: nodoId || `evento-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    sistemaInteressato: '',
    componente: '',
    pericolo: '',
    eventoPericoloso: '',
    fontePericolo: '',
    modalitaEsposizione: '',
    evidenzaIniziale: '',
    nomeNodo: '',
    descrizionePericolo: '',
    probabilitaIniziale: null,
    gravitaIniziale: null,
    motivazioneIniziale: '',
    rischioIniziale: null,
    livelloIniziale: 'INCOMPLETO',
    misuraControllo: '',
    descrizioneMisura: '',
    evidenzaDocumentaleMisura: '',
    evidenzaStrumentaleMisura: '',
    ultimaVerificaMisura: '',
    frequenzaMonitoraggioMisura: '',
    responsabileMisura: '',
    giudizioEfficaciaMisura: 'NON_VERIFICATA',
    motivazioneGiudizioMisura: '',
    efficaciaConEvidenza: false,
    probabilitaRivalutata: null,
    gravitaRivalutata: null,
    motivazioneRivalutazione: '',
    evidenzeRivalutazione: '',
    rischioRivalutato: null,
    livelloRivalutato: 'INCOMPLETO',
    probabilitaResidua: null,
    rischioResiduo: null,
    livelloResiduo: 'INCOMPLETO',
    azioneMiglioramento: '',
    responsabileMiglioramento: '',
    scadenzaMiglioramento: '',
    statoAttuazioneMiglioramento: 'PROGRAMMATA',
    probabilitaPostIntervento: null,
    gravitaPostIntervento: null,
    motivazioneRischioAtteso: '',
    rischioPostIntervento: null,
    livelloPostIntervento: 'INCOMPLETO',
    rischioAttesoNonAncoraRaggiunto: true,
    isExample: false
  });
}

/**
 * Un nuovo sopralluogo non contiene nodi di rischio a tre stadi precompilati:
 * i nodi predefiniti sono vuoti (nessun pericolo, punteggio, misura, efficacia o azione generata automaticamente).
 * Per consultazione didattica utilizzare getDidacticExampleThreeStageNodes() nella sezione separata ESEMPI DIMOSTRATIVI.
 */
export function createDefaultThreeStageNodes(): ThreeStageRiskNode[] {
  return [];
}

/**
 * Esempi didattici ad esclusivo uso dimostrativo nella sezione separata ESEMPI DIMOSTRATIVI.
 * NON vengono mai inclusi nel sopralluogo predefinito, nel documento Word né nel DVR reale.
 */
export function getDidacticExampleThreeStageNodes(): ThreeStageRiskNode[] {
  return createDemoThreeStageNodes().map((node) => ({
    ...node,
    isExample: true
  }));
}

export function createDemoThreeStageNodes(): ThreeStageRiskNode[] {
  const demoNodes: ThreeStageRiskNode[] = [
    {
      nodoId: 'nodo-1',
      sistemaInteressato: 'Impianto Acqua Fredda Sanitaria (AFS)',
      componente: 'Punto di consegna, filtrazione e trattamento acqua',
      pericolo: 'Ingresso sedimenti o contaminazione locale addolcitore',
      eventoPericoloso: 'Accumulo di sedimenti su filtri e perdita efficacia disinfezione resine addolcitore.',
      fontePericolo: 'Acquedotto / locale trattamento idrico',
      modalitaEsposizione: 'Ingestione e aerosolizzazione ai terminali serviti',
      evidenzaIniziale: 'Rilievi Sez. 7 (A1-A11) e analisi cloro residuo al punto consegna (0,20 mg/L).',
      nomeNodo: 'Impianto AFS · Punto di consegna e filtrazione',
      descrizionePericolo: 'Accumulo di sedimenti su filtri e perdita efficacia disinfezione resine addolcitore.',
      probabilitaIniziale: 2,
      gravitaIniziale: 5,
      motivazioneIniziale: 'Struttura sanitaria RSA con utenza fragile (G=5); circuito potabile protetto da disconnettore (P=2).',
      rischioIniziale: 10,
      livelloIniziale: 'ALTO',
      misuraControllo: 'Filtro autopulente 50 µm, disconnettore e disinfezione automatica resine',
      descrizioneMisura: 'Pulizia/controlavaggio settimanale filtro e rigenerazione automatica con salamoia disinfettata.',
      evidenzaDocumentaleMisura: 'Schede manutenzione addolcitore e registro d\'igiene aggiornato al 2026-10-15.',
      evidenzaStrumentaleMisura: 'Cloro residuo rilevato 0,20 mg/L, temperatura AFS 14,8 °C.',
      ultimaVerificaMisura: '2026-10-27',
      frequenzaMonitoraggioMisura: 'Mensile / semestrale',
      responsabileMisura: 'Ing. Marco Rossi (Resp. Tecnico / GIDI)',
      giudizioEfficaciaMisura: 'EFFICACE',
      motivazioneGiudizioMisura: 'Evidenze documentali e strumentali regolari e coerenti con le frequenze previste.',
      probabilitaRivalutata: 1,
      gravitaRivalutata: 5,
      motivazioneRivalutazione: 'Misure verificate efficaci riducono la probabilità di ingresso/rilascio (P=1), fermo restando G=5 per utenza fragile.',
      evidenzeRivalutazione: 'Registro 2026-10-15, misura AFS 14,8 °C, conformità analisi ingresso.',
      rischioResiduo: 5,
      livelloResiduo: 'ALTO',
      azioneMiglioramento: 'Mantenimento sorveglianza ordinaria e teleallarme blocco rigenerazione.',
      responsabileMiglioramento: 'Ing. Marco Rossi',
      scadenzaMiglioramento: '2027-03-31',
      statoAttuazioneMiglioramento: 'PROGRAMMATA',
      probabilitaPostIntervento: 1,
      gravitaPostIntervento: 5,
      motivazioneRischioAtteso: 'Monitoraggio continuo dell\'allarme blocco riduce ulteriormente il tempo di risposta.',
      rischioPostIntervento: 5,
      livelloPostIntervento: 'ALTO'
    },
    {
      nodoId: 'nodo-2',
      sistemaInteressato: 'Impianto Acqua Calda Sanitaria (ACS)',
      componente: 'Centrale termica e accumuli/bollitori ACS',
      pericolo: 'Proliferazione Legionella spp. sul fondo dei bollitori ACS',
      eventoPericoloso: 'Stratificazione termica < 60 °C sul fondo bollitore con proliferazione batterica e rilascio in mandata.',
      fontePericolo: 'Bollitori ad accumulo ACS (Centrale Termica)',
      modalitaEsposizione: 'Inalazione di aerosol ai punti doccia/lavabo di degenza',
      evidenzaIniziale: 'Rilievi Sez. 7 (B1-B12), sonde temperatura centrale (mandata 61,5 °C) e rapporti di prova.',
      nomeNodo: 'Impianto ACS · Centrale termica e bollitori',
      descrizionePericolo: 'Stratificazione termica < 60 °C sul fondo bollitore con proliferazione batterica e rilascio in mandata.',
      probabilitaIniziale: 3,
      gravitaIniziale: 5,
      motivazioneIniziale: 'Accumulo verticale ACS in struttura sanitaria RSA con ospiti vulnerabili (G=5; P iniziale media=3).',
      rischioIniziale: 15,
      livelloIniziale: 'ELEVATO',
      misuraControllo: 'Mantenimento stoccaggio ≥ 60 °C, spurgo settimanale fondo e disinfezione termica/chimica',
      descrizioneMisura: 'Controllo sonda superiore/fondo bollitore, spurgo valvola di fondo e trattamento biossido di cloro in linea.',
      evidenzaDocumentaleMisura: 'Registro manutenzione centrale termica e schede spurghi settimanali.',
      evidenzaStrumentaleMisura: 'T mandata bollitori 61,5 °C, residuo ClO2 0,20 mg/L in centrale.',
      ultimaVerificaMisura: '2026-10-27',
      frequenzaMonitoraggioMisura: 'Settimanale (spurgo) / Mensile (T °C)',
      responsabileMisura: 'Ing. Marco Rossi (Resp. Tecnico / GIDI)',
      giudizioEfficaciaMisura: 'EFFICACE',
      motivazioneGiudizioMisura: 'Temperature di accumulo > 60 °C documentate e copertura biocida regolare.',
      probabilitaRivalutata: 2,
      gravitaRivalutata: 5,
      motivazioneRivalutazione: 'Controllo termico e biocida documentato contiene la probabilità a P=2; G rimane 5 per vulnerabilità degenti.',
      evidenzeRivalutazione: 'Misure strumentali centrale 2026-10-27 (61,5 °C; ClO2 0,20 mg/L) e registro spurghi.',
      rischioResiduo: 10,
      livelloResiduo: 'ALTO',
      azioneMiglioramento: 'Installazione pompa destratificatrice fondo-mandata su bollitore secondario e registrazione continua BMS.',
      responsabileMiglioramento: 'Ditta Manutenzione Impianti / GIDI',
      scadenzaMiglioramento: '2027-01-31',
      statoAttuazioneMiglioramento: 'PROGRAMMATA',
      probabilitaPostIntervento: 1,
      gravitaPostIntervento: 5,
      motivazioneRischioAtteso: 'La destratificazione continua elimina il gradiente termico sul fondo dell\'accumulo.',
      rischioPostIntervento: 5,
      livelloPostIntervento: 'ALTO'
    },
    {
      nodoId: 'nodo-3',
      sistemaInteressato: 'Rete di Distribuzione e Ricircolo ACS',
      componente: 'Colonne montanti Ala Est/Ovest e valvole di bilanciamento',
      pericolo: 'Perdita termica su ritorno ricircolo e crescita Legionella spp.',
      eventoPericoloso: 'Raffreddamento dell\'acqua calda < 50 °C sulla colonna di ritorno Ala Est con colonizzazione della rete.',
      fontePericolo: 'Colonne di ricircolo ACS',
      modalitaEsposizione: 'Inalazione aerosol in bagno/doccia delle camere di degenza',
      evidenzaIniziale: 'Rilievi Sez. 8.6 (ricircolo Ala Est 46,8 °C < 50 °C; campione positivo 1.800 UFC/L).',
      nomeNodo: 'Rete Ricircolo ACS · Colonne montanti e valvole bilanciamento',
      descrizionePericolo: 'Raffreddamento dell\'acqua calda < 50 °C sulla colonna di ritorno Ala Est con colonizzazione della rete.',
      probabilitaIniziale: 4,
      gravitaIniziale: 5,
      motivazioneIniziale: 'Anomalia termica accertata (46,8 °C su colonna 2) associata a positività analitica L. pneumophila sg 2-14 (1.800 UFC/L) in RSA.',
      rischioIniziale: 20,
      livelloIniziale: 'ELEVATO',
      misuraControllo: 'Pompa ricircolo continua H24 e valvole di taratura termostatica di colonna',
      descrizioneMisura: 'Ricircolo continuo con controllo mensile temperature ai collettori di ritorno.',
      evidenzaDocumentaleMisura: 'Schede rilievo mensile temperature ricircolo (evidenziata deriva su Colonna 2).',
      evidenzaStrumentaleMisura: 'T ritorno Colonna 2 = 46,8 °C; rapporto prova Legionella 1.800 UFC/L su Doccia 104.',
      ultimaVerificaMisura: '2026-10-27',
      frequenzaMonitoraggioMisura: 'Mensile (temperature) / Trimestrale (campionamento)',
      responsabileMisura: 'Ing. Marco Rossi (GIDI)',
      giudizioEfficaciaMisura: 'PARZIALMENTE_EFFICACE',
      motivazioneGiudizioMisura: 'La pompa è attiva ma la valvola di bilanciamento della Colonna 2 non garantisce ≥ 50 °C al ritorno.',
      probabilitaRivalutata: 4,
      gravitaRivalutata: 5,
      motivazioneRivalutazione: 'In attesa di riequilibrio idraulico della Colonna 2 e verifica di rientro analitico, la probabilità resta P=4.',
      evidenzeRivalutazione: 'Termometria Sez. 8.6 (46,8 °C) e rapporto di prova Sez. 8.8 (1.800 UFC/L).',
      rischioResiduo: 20,
      livelloResiduo: 'ELEVATO',
      azioneMiglioramento: 'Sostituzione/taratura valvola di bilanciamento Colonna 2, disinfezione mirata e ricampionamento di verifica.',
      responsabileMiglioramento: 'Termoidraulico qualificato / GIDI',
      scadenzaMiglioramento: '2026-11-30',
      statoAttuazioneMiglioramento: 'IN_CORSO',
      probabilitaPostIntervento: 2,
      gravitaPostIntervento: 5,
      motivazioneRischioAtteso: 'Ripristino ritorno ≥ 50 °C e negativizzazione analitica attesa dopo taratura e bonifica.',
      rischioPostIntervento: 10,
      livelloPostIntervento: 'ALTO'
    },
    {
      nodoId: 'nodo-4',
      sistemaInteressato: 'Rete Idrica Interna (AFS / ACS)',
      componente: 'Rami morti e terminali a scarso utilizzo',
      pericolo: 'Stagnazione idrica e proliferazione biofilm in tratti ciechi',
      eventoPericoloso: 'Ristagno in bagni di degenza temporaneamente non occupati o tratti sezionati parzialmente.',
      fontePericolo: 'Terminali poco usati / rami morti',
      modalitaEsposizione: 'Inalazione aerosol al primo utilizzo dopo fermo',
      evidenzaIniziale: 'Verifica Sez. 8.5 (flussaggio settimanale registrato; nessun ramo morto permanente attivo).',
      nomeNodo: 'Rete Idrica · Rami morti e terminali a scarso utilizzo',
      descrizionePericolo: 'Ristagno in bagni di degenza temporaneamente non occupati o tratti sezionati parzialmente.',
      probabilitaIniziale: 3,
      gravitaIniziale: 5,
      motivazioneIniziale: 'Presenza potenziale di camere temporaneamente vuote in RSA con ospiti fragili (G=5).',
      rischioIniziale: 15,
      livelloIniziale: 'ELEVATO',
      misuraControllo: 'Procedura settimanale di flussaggio 15–20 min con registrazione',
      descrizioneMisura: 'Flussaggio sistematico ACS/AFS dei terminali a scarso utilizzo con annotazione data e operatore.',
      evidenzaDocumentaleMisura: 'Registro flussaggi settimanali firmato fino al 2026-10-25.',
      evidenzaStrumentaleMisura: 'Verifica visiva e temperatura a scorrimento 53,2 °C sui terminali campionati.',
      ultimaVerificaMisura: '2026-10-27',
      frequenzaMonitoraggioMisura: 'Settimanale',
      responsabileMisura: 'Squadra Manutenzione Interna',
      giudizioEfficaciaMisura: 'EFFICACE',
      motivazioneGiudizioMisura: 'Procedura applicata con continuità settimanale e tracciabilità completa sul registro.',
      probabilitaRivalutata: 2,
      gravitaRivalutata: 5,
      motivazioneRivalutazione: 'Flussaggio regolare riduce il ristagno (P=2); G resta 5 per l\'utenza sanitaria.',
      evidenzeRivalutazione: 'Registro flussaggi 2026-10-25 e rilievi Sez. 8.5.',
      rischioResiduo: 10,
      livelloResiduo: 'ALTO',
      azioneMiglioramento: 'Installazione flussatori temporizzati automatici nelle camere di degenza di riserva.',
      responsabileMiglioramento: 'Ing. Marco Rossi (GIDI)',
      scadenzaMiglioramento: '2027-02-28',
      statoAttuazioneMiglioramento: 'PROGRAMMATA',
      probabilitaPostIntervento: 1,
      gravitaPostIntervento: 5,
      motivazioneRischioAtteso: 'L\'automazione del flussaggio elimina il rischio di omissioni umane nei periodi di fermo.',
      rischioPostIntervento: 5,
      livelloPostIntervento: 'ALTO'
    },
    {
      nodoId: 'nodo-5',
      sistemaInteressato: 'Terminali di Erogazione e Valvole TMV',
      componente: 'Docce, soffioni, rompigetto e gruppi termostatici (TMV)',
      pericolo: 'Incrostazioni sui diffusori e sviluppo microbico nel tratto miscelato',
      eventoPericoloso: 'Formazione di biofilm nei soffioni doccia o nel tratto tiepido a valle delle valvole TMV.',
      fontePericolo: 'Diffusori doccia, rompigetto e valvole TMV',
      modalitaEsposizione: 'Inalazione diretta aerosol durante l\'igiene assistita degli ospiti',
      evidenzaIniziale: 'Check-list Sez. 8-ter TMV (2 dispositivi censiti conformi, tratto < 1,5 m, fail-safe regolare).',
      nomeNodo: 'Terminali e TMV · Docce, rubinetti e miscelatori',
      descrizionePericolo: 'Formazione di biofilm nei soffioni doccia o nel tratto tiepido a valle delle valvole TMV.',
      probabilitaIniziale: 3,
      gravitaIniziale: 5,
      motivazioneIniziale: 'Esposizione diretta ad aerosol respirabile in utenza fragile (G=5; rischio intrinseco terminali P=3).',
      rischioIniziale: 15,
      livelloIniziale: 'ELEVATO',
      misuraControllo: 'Decalcificazione trimestrale terminali e manutenzione semestrale TMV',
      descrizioneMisura: 'Smontaggio, disincrostazione e sostituzione periodica filtri/soffioni; test fail-safe e taratura TMV a 40 °C.',
      evidenzaDocumentaleMisura: 'Schede manutenzione TMV e verbale sostituzione soffioni 2026-09-15.',
      evidenzaStrumentaleMisura: 'T miscelata rilevata 39,8–40,5 °C; tratto valle 0,4–1,1 m; test fail-safe Sì.',
      ultimaVerificaMisura: '2026-10-27',
      frequenzaMonitoraggioMisura: 'Trimestrale (terminali) / Semestrale (TMV)',
      responsabileMisura: 'Manutentore Qualificato / GIDI',
      giudizioEfficaciaMisura: 'EFFICACE',
      motivazioneGiudizioMisura: 'Check-list TMV interamente conforme con misure termiche e verifiche fail-safe documentate.',
      probabilitaRivalutata: 2,
      gravitaRivalutata: 5,
      motivazioneRivalutazione: 'Manutenzione TMV e decalcificazione regolari riducono la probabilità a P=2 (G=5 per RSA).',
      evidenzeRivalutazione: 'Audit Sez. 8-ter TMV (tutti i check SI) e rilievi T miscelata.',
      rischioResiduo: 10,
      livelloResiduo: 'ALTO',
      azioneMiglioramento: 'Mantenimento filtri terminali assoluti 0,2 µm sui punti di erogazione in area critica/immunodepressi.',
      responsabileMiglioramento: 'Direzione Sanitaria / GIDI',
      scadenzaMiglioramento: '2026-12-31',
      statoAttuazioneMiglioramento: 'PROGRAMMATA',
      probabilitaPostIntervento: 1,
      gravitaPostIntervento: 5,
      motivazioneRischioAtteso: 'Barriera fisica assoluta ai punti d\'uso critici.',
      rischioPostIntervento: 5,
      livelloPostIntervento: 'ALTO'
    },
    {
      nodoId: 'nodo-6',
      sistemaInteressato: 'Impianti Tecnologici / Speciali (UTA)',
      componente: 'Unità Trattamento Aria (UTA) senza umidificazione ad acqua liquida',
      pericolo: 'Contaminazione da condensa in vasche di raccolta UTA',
      eventoPericoloso: 'Ristagno di condensa sulle batterie fredde UTA con possibile sviluppo microbico.',
      fontePericolo: 'Vasche raccolta condensa UTA',
      modalitaEsposizione: 'Inalazione aerosol trasportato nei condotti aeraulici (rischio trascurabile in assenza di umidificazione ad acqua)',
      evidenzaIniziale: 'Ispezione Sez. 3.4 e Sez. 5 FR.IA (UTA senza umidificazione adiabatica ad acqua, scarichi sifonati).',
      nomeNodo: 'Impianti Speciali · UTA e trattamento aria',
      descrizionePericolo: 'Ristagno di condensa sulle batterie fredde UTA con possibile sviluppo microbico.',
      probabilitaIniziale: 2,
      gravitaIniziale: 3,
      motivazioneIniziale: 'UTA prive di umidificazione ad acqua liquida (solo scambio termico con scarico condensa sifonato).',
      rischioIniziale: 6,
      livelloIniziale: 'BASSO',
      misuraControllo: 'Pulizia e sanificazione semestrale vasche condensa e controllo sifoni',
      descrizioneMisura: 'Ispezione visiva semestrale delle vasche di raccolta condensa e pulizia filtri UTA.',
      evidenzaDocumentaleMisura: 'Rapporto manutenzione impianti aeraulici 2026-09-20.',
      evidenzaStrumentaleMisura: 'Ispezione Sez. 5 FR.IA (tutte le voci applicabili conformi).',
      ultimaVerificaMisura: '2026-10-27',
      frequenzaMonitoraggioMisura: 'Semestrale',
      responsabileMisura: 'Ditta Manutenzione Impianti HVAC',
      giudizioEfficaciaMisura: 'EFFICACE',
      motivazioneGiudizioMisura: 'Manutenzione semestrale documentata e scarichi liberi da ristagni.',
      probabilitaRivalutata: 1,
      gravitaRivalutata: 3,
      motivazioneRivalutazione: 'Assenza di umidificazione liquida e manutenzione regolare mantengono P=1, G=3.',
      evidenzeRivalutazione: 'Rapporto HVAC 2026-09-20 e rilievo Sez. 3.4.',
      rischioResiduo: 3,
      livelloResiduo: 'BASSO',
      azioneMiglioramento: 'Mantenimento ispezione semestrale e registrazione fotografica vasche condensa.',
      responsabileMiglioramento: 'Ditta HVAC / GIDI',
      scadenzaMiglioramento: '2027-03-31',
      statoAttuazioneMiglioramento: 'PROGRAMMATA',
      probabilitaPostIntervento: 1,
      gravitaPostIntervento: 3,
      motivazioneRischioAtteso: 'Conferma del presidio ordinario.',
      rischioPostIntervento: 3,
      livelloPostIntervento: 'BASSO'
    }
  ];

  return demoNodes.map(recalculateThreeStageNode);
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

  const defaultOrdLegLimit = getDefaultLegionellaLimit(
    data.structure?.tabellaRiferimento || 'TABELLA_6',
    data.structure?.repartiCriticiPartoAcqua,
    t,
    data.structure?.legionellaMetodoLoDUfcL
  );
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
        hint: 'Attivare misure correttive e verifica secondo la Tabella LG 2015 applicabile.'
      });
    }
  }

  // Diagnostica del motore analitico LG 2015 (parità esatte 20%/30%, conflitto tabella-impianto, casi clinici/LoD mancanti)
  const analyticalSummary = evaluateAnalyticalResultsForSurvey(data, t);
  if (analyticalSummary.conflittoTabellaImpianto) {
    for (const msg of analyticalSummary.valutazionePrincipale.avvertenze.filter((a) =>
      a.startsWith('Incongruenza impianto/tabella:')
    )) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 2 / 8.8',
        sectionId: 'sec-2',
        targetId: 'field-structure-tabella',
        code: 'CONFLITTO-TABELLA-IMPIANTO',
        message: msg,
        hint: 'Allineare la Tabella di riferimento in Sez. 2 alla tipologia reale dell\'impianto o associare l\'ambito specifico per ogni riga in Sez. 8.8.'
      });
    }
  }
  const allEvaluations = [
    analyticalSummary.valutazionePrincipale,
    ...analyticalSummary.valutazioniSecondarie
  ];
  for (const ev of allEvaluations) {
    if (ev.richiedeValutazioneManuale && ev.motivoValutazioneManuale) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 8.8',
        sectionId: 'sec-8',
        targetId: 'sec-8-legionella',
        code: ev.paritaEsattaSogliaPrevalenza ? 'PARITA-SOGLIA-PREVALENZA' : 'VALUTAZIONE-ANALITICA-MANUALE',
        message: `${ev.tabellaTitolo}: ${ev.motivoValutazioneManuale}`,
        hint: 'Esprimere la decisione tecnica professionale e verificare i dati di contesto (casi clinici, conferma o LoD).'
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

  // 8. Coerenza Classificazione Strutture Prioritarie (Allegato VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025)
  const normClassDiag = normalizePriorityClass(data.structure?.classePriorita);
  const isNormativeClassAD =
    normClassDiag === 'CLASSE_A' ||
    normClassDiag === 'CLASSE_B' ||
    normClassDiag === 'CLASSE_C' ||
    normClassDiag === 'CLASSE_D';

  if (isNormativeClassAD && (!data.general?.gidi?.denominazioneReferente || !data.general.gidi.denominazioneReferente.trim())) {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 1 / 2 (GIDI)',
      sectionId: 'sec-1',
      targetId: 'sec-1-gidi',
      code: 'GIDI-PRIORITARIO',
      message: `Struttura in ${normClassDiag.replace('CLASSE_', 'Classe ')} (Allegato VIII): l'identificazione del GIDI è prevista per tutte le classi A, B, C e D, ma il nominativo GIDI in Sezione 1 non risulta compilato.`,
      hint: 'Compilare l\'identificazione e il ruolo formale del Gestore della Distribuzione Idrica Interna (GIDI) in Sezione 1.'
    });
  }

  if (data.structure?.classePrioritaStorica === 'CLASSE_E' && !data.structure?.classePrioritaConfermata) {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 2 (Allegato VIII)',
      sectionId: 'sec-2',
      targetId: 'field-structure-priorita',
      code: 'MIGRAZIONE-CLASSE-E',
      message: 'Sopralluogo storico con valore "CLASSE_E": la Classe E non esiste nell\'Allegato VIII del D.Lgs. 18/2023 (mod. D.Lgs. 102/2025) ed è stata migrata allo stato interno NON_CLASSIFICATO.',
      hint: 'Verificare la tipologia effettiva della struttura in Sezione 2, confermare la classificazione corretta e registrare la motivazione.'
    });
  }

  if (normClassDiag && !data.structure?.classePrioritaConfermata) {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 2 (Allegato VIII)',
      sectionId: 'sec-2',
      targetId: 'field-structure-priorita',
      code: 'CLASSIFICAZIONE-NON-CONFERMATA',
      message: 'La classificazione Allegato VIII proposta/selezionata non risulta ancora confermata manualmente dal tecnico incaricato.',
      hint: 'Verificare tipologia, obblighi e raccomandazioni nella Sezione 2, inserire la motivazione e cliccare "Conferma classificazione".'
    });
  }

  const proposalDiag = proposePriorityClassForStructure(data.structure || {});
  if (
    normClassDiag &&
    proposalDiag.classeProposta &&
    normClassDiag !== proposalDiag.classeProposta &&
    (!data.structure?.classePrioritaMotivazione || !data.structure.classePrioritaMotivazione.trim())
  ) {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 2 (Allegato VIII)',
      sectionId: 'sec-2',
      targetId: 'field-structure-priorita',
      code: 'CLASSIFICAZIONE-SENZA-MOTIVAZIONE',
      message: `La classe selezionata (${normClassDiag}) differisce dalla classe proposta (${proposalDiag.classeProposta}) senza motivazione registrata.`,
      hint: 'Registrare nel campo "Motivazione della classificazione" le ragioni tecniche/normative della scelta.'
    });
  }

  // Verifica misure dichiarate EFFICACE o riduzioni P prive di evidenze/data/motivazione in Matrice ISTISAN
  for (const rawNode of (data.threeStageRiskNodes || []).filter((n) => !n.isExample)) {
    const evalNode = recalculateThreeStageNode(rawNode);
    for (const avviso of evalNode.misuraValidazioneAvvisi || []) {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 6 (Matrice ISTISAN 22/32)',
        sectionId: 'sec-6',
        targetId: 'istisan-risk-box',
        code: 'ISTISAN-MISURA-SENZA-EVIDENZA',
        message: `${evalNode.nomeNodo}: ${avviso}`,
        hint: 'Allegare evidenza documentale/strumentale, data di ultima verifica e motivazione tecnica del giudizio di efficacia.'
      });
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
      sottotipoPrioritario: '',
      classePrioritaProposta: '',
      classePrioritaConfermata: false,
      classePrioritaMotivazione: '',
      classePrioritaDataVerifica: '',
      classePrioritaStorica: '',
      penitenziarioDerogaClasseD: false,
      tabellaRiferimento: 'TABELLA_6',
      repartiCriticiPartoAcqua: 'NON_VERIFICATO',
      legionellaCasiSegnalati: 'NON_VERIFICATO',
      legionellaConfermaEsito: 'NON_SPECIFICATO',
      legionellaMetodoLoDUfcL: null,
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
      limiteRiferimento: '≤ 100 UFC/L',
      esitoConformita: '',
      impiantoAssociato: ''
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
    updated.structure.sottotipoPrioritario = 'sanitaria_con_ricovero';
    updated.structure.classePrioritaProposta = 'CLASSE_A';
    updated.structure.classePriorita = 'CLASSE_A';
    updated.structure.classePrioritaConfermata = true;
    updated.structure.classePrioritaMotivazione =
      'Struttura sanitaria/socio-assistenziale in regime di ricovero (RSA / lungodegenza) ai sensi del D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII Classe A.';
    updated.structure.penitenziarioDerogaClasseD = false;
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
      updated.descrizioneLiberaImpianto = 'Struttura sanitaria/socio-assistenziale con ricovero / RSA: allacciamento da rete idrica municipale. Centrale termica con bollitori ad accumulo coibentati, rete di ricircolo continuo con disinfezione chimica in linea. Edificio prioritario Classe A (Allegato VIII) soggetto a PSA interno e Tabella 11 LG 2015.';
    }
  } else if (templateType === 'recettivo_hotel') {
    updated.structure.tipologia = 'recettivo';
    updated.structure.sottotipoPrioritario = 'ricettiva_alberghiera';
    updated.structure.classePrioritaProposta = 'CLASSE_C';
    updated.structure.classePriorita = 'CLASSE_C';
    updated.structure.classePrioritaConfermata = true;
    updated.structure.classePrioritaMotivazione =
      'Struttura ricettiva alberghiera classificata in Classe C (D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII), indipendentemente dal numero di posti letto.';
    updated.structure.penitenziarioDerogaClasseD = false;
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
      updated.descrizioneLiberaImpianto = 'Struttura ricettiva alberghiera (Classe C Allegato VIII): rete ad anello con centrale termica a bollitori di accumulo ACS e anello di ricircolo continuo. Trattamento di addolcimento dell\'acqua sanitaria.';
    }
  } else if (templateType === 'terziario_uffici') {
    updated.structure.tipologia = 'collettivo';
    updated.structure.sottotipoPrioritario = 'altra_collettiva';
    updated.structure.classePrioritaProposta = 'CLASSE_D';
    updated.structure.classePriorita = 'CLASSE_D';
    updated.structure.classePrioritaConfermata = false;
    updated.structure.classePrioritaMotivazione =
      'Edificio direzionale ad uso collettivo: verificare se ricade tra le altre strutture ad uso collettivo (Classe D), se ospita mensa aziendale (Classe C) o se non prioritario ai sensi Allegato VIII.';
    updated.structure.penitenziarioDerogaClasseD = false;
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
    sottotipoPrioritario: 'sanitaria_con_ricovero',
    classePrioritaProposta: 'CLASSE_A',
    classePrioritaConfermata: true,
    classePrioritaMotivazione:
      'Residenza Sanitaria Assistenziale (RSA) in regime di ricovero con ospiti anziani fragili (D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII Classe A).',
    classePrioritaDataVerifica: '2026-10-27',
    classePrioritaStorica: '',
    penitenziarioDerogaClasseD: false,
    tabellaRiferimento: 'TABELLA_11',
    repartiCriticiPartoAcqua: 'SI',
    legionellaCasiSegnalati: 'NO',
    legionellaConfermaEsito: 'NON_SPECIFICATO',
    legionellaMetodoLoDUfcL: 100,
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
    limiteRiferimento: '< LoD (100 UFC/L)',
    esitoConformita: 'conforme',
    impiantoAssociato: 'REPARTO_CRITICO_PARTO',
    metodoLoDUfcL: 100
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
    limiteRiferimento: '≤ 100 UFC/L (Linee Guida 2015 Tab. 11)',
    esitoConformita: 'conforme',
    impiantoAssociato: 'IMPIANTO_IDRICO'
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
    limiteRiferimento: '≤ 100 UFC/L (Linee Guida 2015 Tab. 11)',
    esitoConformita: 'conforme',
    impiantoAssociato: 'IMPIANTO_IDRICO'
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
  data.threeStageRiskNodes = createDemoThreeStageNodes();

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
    t,
    data.structure?.legionellaMetodoLoDUfcL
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

  const prioritySummary = evaluateStructurePriorityClassification(data);
  const paragraphs: string[] = [
    `CAPITOLO 5 — DESCRIZIONE TECNICA DEGLI IMPIANTI IDRICI E AERAULICI (${g.denominazione || 'Struttura in esame'})`,
    `5.0 Inquadramento Struttura Prioritaria (${prioritySummary.riferimentoNormativo}): Tipologia "${prioritySummary.tipologiaStrutturaLabel}" — Classificazione: ${prioritySummary.classeLabel}. Obblighi applicabili: ${prioritySummary.obblighiApplicabili.join('; ') || 'Verifica ordinaria'}.${prioritySummary.raccomandazioni.length > 0 ? ` Raccomandazioni tecniche: ${prioritySummary.raccomandazioni.join('; ')}.` : ''}${prioritySummary.condizioniParticolari.length > 0 ? ` Condizioni particolari: ${prioritySummary.condizioniParticolari.join(' ')}` : ''} ${prioritySummary.notaDistinzioneRischio}`,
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
  if (isEmpty(normalizePriorityClass(s.classePriorita))) {
    items.push({
      id: 'anag-classe-priorita',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 2 · Identificazione',
      fieldLabel: 'Classe di priorità (Allegato VIII)',
      detail: 'Classificazione Allegato VIII (Classi A–D o stato Non prioritario) non selezionata.',
      step: 1,
      sectionId: 'sec-2',
      targetId: 'field-structure-priorita'
    });
  } else if (!s.classePrioritaConfermata) {
    items.push({
      id: 'anag-classe-priorita-conferma',
      category: 'anagrafica',
      categoryLabel: 'Anagrafica obbligatoria',
      sectionLabel: 'Sez. 2 · Identificazione',
      fieldLabel: 'Conferma tecnica Classificazione All. VIII',
      detail: 'La classificazione selezionata deve essere verificata, motivata e confermata manualmente dal tecnico.',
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
  if (hasLegionellaPos || istisan.livelloRischio === 'ALTO' || istisan.livelloRischio === 'ELEVATO') {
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
    numeroImpiantiAcs: 0,
    numeroBollitoriAcs: 0,
    reteRicircoloPresente: false,
    numeroColonneRicircolo: 0,
    numeroImpiantiAfs: 0,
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
    noteMetodologiche: '',
    puntiAggiuntiviTecnico: [],
    overridePuntiTecnico: {}
  };
}

function isLegionellaRowExecuted(row: LegionellaSamplingRow): boolean {
  if (!(row.puntoPrelievo || '').trim()) return false;
  if ((row.valoreRilevato || '').trim() !== '') return true;
  if ((row.tempPrelievo || '').trim() !== '') return true;
  if (row.esitoConformita === 'conforme' || row.esitoConformita === 'superamento') return true;
  return false;
}

interface DerivedSamplingInputsResult {
  inputs: SamplingCalculatorConfig;
  configurazioneIncompleta: boolean;
  campiConfigurazioneIncompleti: string[];
  acsAssente: boolean;
  afsAssente: boolean;
}

function deriveSamplingInputsWithDiagnostics(data: VracuChecklistData): DerivedSamplingInputsResult {
  const savedRaw: Partial<SamplingCalculatorConfig> = data.samplingCalculator || {};
  const saved: SamplingCalculatorConfig = {
    ...createDefaultSamplingCalculatorConfig(),
    ...savedRaw,
    puntiAggiuntiviTecnico: Array.isArray(savedRaw.puntiAggiuntiviTecnico)
      ? savedRaw.puntiAggiuntiviTecnico.map((p) => ({ ...p }))
      : [],
    overridePuntiTecnico: savedRaw.overridePuntiTecnico ? { ...savedRaw.overridePuntiTecnico } : {}
  };

  if (!saved.usaParametriAutomatici) {
    const manualInputs: SamplingCalculatorConfig = {
      ...saved,
      numeroImpiantiAcs: Math.max(0, Math.floor(saved.numeroImpiantiAcs || 0)),
      numeroBollitoriAcs: Math.max(0, Math.floor(saved.numeroBollitoriAcs || 0)),
      reteRicircoloPresente: Boolean(saved.reteRicircoloPresente),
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
    return {
      inputs: manualInputs,
      configurazioneIncompleta: false,
      campiConfigurazioneIncompleti: [],
      acsAssente: manualInputs.numeroImpiantiAcs === 0,
      afsAssente: manualInputs.numeroImpiantiAfs === 0
    };
  }

  const campiIncompleti: string[] = [];

  // --- 1. IMPIANTO ACS ---
  const compartiAttivi = (data.hotWater?.compartiGeneratori || []).filter(
    (g) => (g.compartoEdificio || '').trim() !== '' || (g.generatore || '').trim() !== '' || (g.utenzeServite || '').trim() !== ''
  ).length;
  const frAcIds = VRACU_SCHEMA.section5.find((p) => p.id === 'FR_AC')?.factors.map((f) => f.code) || [];
  const allFrAcNa = frAcIds.length > 0 && frAcIds.every((code) => data.frAnswers?.[code]?.risposta === 'NA');

  const hwProd = data.hotWater?.modalitaProduzione || '';
  const hwBoll = data.hotWater?.bollitoriAccumuloPresenti || '';
  const hwRec = data.hotWater?.reteRicircoloPresente || '';
  const hwFonte = (data.hotWater?.fonte || '').trim();

  const acsAssente =
    hwProd === 'NA' ||
    (allFrAcNa && compartiAttivi === 0 && isUnverifiedState(hwProd) && hwBoll !== 'SI' && hwRec !== 'SI');

  const acsConfermato =
    !acsAssente &&
    (!isUnverifiedState(hwProd) ||
      compartiAttivi > 0 ||
      hwBoll === 'SI' ||
      hwRec === 'SI' ||
      hwRec === 'NO' ||
      hwBoll === 'NO' ||
      hwFonte !== '');

  let numeroImpiantiAcs = 0;
  let numeroBollitoriAcs = 0;
  let reteRicircoloPresente = false;
  let numeroColonneRicircolo = 0;

  if (acsConfermato) {
    numeroImpiantiAcs = Math.max(1, compartiAttivi);

    if (isUnverifiedState(hwProd)) {
      campiIncompleti.push('ACS: modalità di produzione non ancora specificata (Sez. 3.B).');
    }

    if (hwBoll === 'SI') {
      numeroBollitoriAcs = Math.max(1, parsePositiveIntOrFallback(data.hotWater?.numeroBollitori, 1));
    } else if (hwBoll === 'NO' || hwBoll === 'NA' || hwProd === 'istantanea') {
      numeroBollitoriAcs = 0;
    } else {
      numeroBollitoriAcs = 0;
      campiIncompleti.push(
        'ACS: presenza bollitori/accumuli non verificata (Sez. 3.B) — il punto su fondo accumulo non è incluso automaticamente finché non confermato.'
      );
    }

    if (!data.ricircoloNonPresente && hwRec === 'SI') {
      reteRicircoloPresente = true;
      const colonneCompilate = (data.ricircoloRows || []).filter(
        (r) => (r.colonnaMontante || '').trim() !== '' || (r.tempMandata || '').trim() !== '' || (r.tempRitorno || '').trim() !== ''
      ).length;
      numeroColonneRicircolo = Math.max(1, colonneCompilate);
    } else if (data.ricircoloNonPresente || hwRec === 'NO' || hwRec === 'NA') {
      reteRicircoloPresente = false;
      numeroColonneRicircolo = 0;
    } else {
      reteRicircoloPresente = false;
      numeroColonneRicircolo = 0;
      campiIncompleti.push(
        'ACS: presenza rete di ricircolo non verificata (Sez. 3.B) — il punto di ritorno ricircolo non è incluso automaticamente finché non confermato.'
      );
    }
  } else if (!acsAssente) {
    campiIncompleti.push(
      'ACS: presenza e configurazione impianto acqua calda sanitaria non ancora verificate (Sez. 3.B).'
    );
  }

  // --- 2. IMPIANTO AFS ---
  const frAfIds = VRACU_SCHEMA.section5.find((p) => p.id === 'FR_AF')?.factors.map((f) => f.code) || [];
  const allFrAfNa = frAfIds.length > 0 && frAfIds.every((code) => data.frAnswers?.[code]?.risposta === 'NA');

  const cwSerb = data.coldWater?.serbatoiRaccolta || '';
  const cwFonte = (data.coldWater?.fonte || '').trim();
  const genCircuito = (data.general?.circuitoValutazione || '').trim();
  const cwFonteAttiva = cwFonte !== '' && cwFonte !== 'NA';

  const afsAssente =
    cwFonte === 'NA' ||
    (cwSerb === 'NA' && !cwFonteAttiva && !genCircuito) ||
    (allFrAfNa && !cwFonteAttiva && !genCircuito && (cwSerb === 'NA' || isUnverifiedState(cwSerb)));

  const afsConfermato =
    !afsAssente &&
    (cwFonteAttiva || genCircuito !== '' || (!isUnverifiedState(cwSerb) && cwSerb !== 'NA'));

  let numeroImpiantiAfs = 0;
  let numeroSerbatoiAfs = 0;

  if (afsConfermato) {
    numeroImpiantiAfs = 1;
    if (
      cwSerb === 'SI_MURATURA' ||
      cwSerb === 'SI_PREFABBRICATI' ||
      cwSerb === 'SI_CEMENTO' ||
      cwSerb === 'SI_ALTRO'
    ) {
      numeroSerbatoiAfs = Math.max(1, parsePositiveIntOrFallback(data.coldWater?.numeroSerbatoi, 1));
    } else if (cwSerb === 'NO' || cwSerb === 'NA') {
      numeroSerbatoiAfs = 0;
    } else {
      numeroSerbatoiAfs = 0;
      campiIncompleti.push(
        'AFS: presenza serbatoi di accumulo non verificata (Sez. 3.A) — il punto su fondo serbatoio non è incluso automaticamente finché non confermato.'
      );
    }
  } else if (!afsAssente) {
    campiIncompleti.push(
      'AFS: presenza e configurazione impianto acqua fredda sanitaria non ancora verificate (Sez. 3.A).'
    );
  }

  // --- 3. STRUTTURA, REPARTI CRITICI & IMPIANTI SPECIALI ---
  const normSamplingClass = normalizePriorityClass(data.structure?.classePriorita);
  const anySpecialPresent =
    data.coolingTowers?.presente === 'SI' ||
    (data.aeraulic?.presente === 'SI' && data.aeraulic?.umidificazioneAcquaLiquida === 'SI') ||
    data.otherPlantsPresence?.vasche === 'presente' ||
    data.otherPlantsPresence?.riuniti === 'presente' ||
    data.otherPlantsPresence?.piscine === 'presente' ||
    data.otherPlantsPresence?.fontane === 'presente';

  if (
    !(acsAssente && afsAssente && !anySpecialPresent) &&
    !data.structure?.tipologia &&
    (!normSamplingClass || normSamplingClass === 'NON_CLASSIFICATO')
  ) {
    campiIncompleti.push(
      'Struttura: tipologia edificio / classe di priorità D.Lgs. 18/2023 non ancora definita (Sez. 2).'
    );
  }

  const repartiCriticiPresenti =
    data.structure?.repartiCriticiPartoAcqua === 'SI' ||
    data.structure?.localiPrioritari === 'SI' ||
    data.structure?.utenzaFragile === 'SI' ||
    normSamplingClass === 'CLASSE_A';

  const numeroTorriEvaporative =
    data.coolingTowers?.presente === 'SI'
      ? Math.max(1, parsePositiveIntOrFallback(data.coolingTowers.numeroTorri, 1))
      : 0;

  let numeroUtaAcqua = 0;
  if (data.aeraulic?.presente === 'SI' && data.aeraulic?.umidificazioneAcquaLiquida === 'SI') {
    if (data.aeraulic.statoUmidificazione !== 'dismessa' && data.aeraulic.statoUmidificazione !== 'non_in_funzione') {
      numeroUtaAcqua = Math.max(1, parsePositiveIntOrFallback(data.aeraulic.numeroUta, 1));
      if (isUnverifiedState(data.aeraulic.statoUmidificazione)) {
        campiIncompleti.push(
          'Impianti aeraulici: stato di esercizio della sezione di umidificazione ad acqua non verificato (Sez. 3.D).'
        );
      }
    }
  }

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

  const derivedInputs: SamplingCalculatorConfig = {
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

  return {
    inputs: derivedInputs,
    configurazioneIncompleta: campiIncompleti.length > 0,
    campiConfigurazioneIncompleti: campiIncompleti,
    acsAssente,
    afsAssente
  };
}

export function deriveSamplingInputsFromSurvey(data: VracuChecklistData): SamplingCalculatorConfig {
  return deriveSamplingInputsWithDiagnostics(data).inputs;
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
  puntiAttivi: RecommendedSamplingPoint[],
  inputs: SamplingCalculatorConfig,
  puntiPiomboConsigliati: number,
  criticalLimit: string
): SamplingGlobalSummary {
  const vociRiepilogo: SamplingQuickSummaryItem[] = [];

  const centraleAcsPts = puntiAttivi.filter(
    (p) =>
      (p.id.startsWith('rec-acs-') && (p.id.endsWith('-mandata') || p.id.endsWith('-ricircolo') || p.id.endsWith('-fondo'))) ||
      p.id.startsWith('rec-acs-boiler-')
  );
  if (centraleAcsPts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-centrale-acs',
      zonaOPunto: 'Centrale Termica e Accumuli ACS',
      puntiElenco: centraleAcsPts.slice(0, 5).map((p) => p.etichettaPunto),
      regime: 'SOLO_ACS',
      regimeLabel: regimeDisplayLabel('SOLO_ACS'),
      puntiAcs: centraleAcsPts.length,
      puntiAfs: 0,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: centraleAcsPts.length,
      indicazioneOperativa: inputs.reteRicircoloPresente
        ? inputs.numeroBollitoriAcs > 0
          ? 'Prelevare SOLO acqua calda (ACS) su mandata centrale, collettore ritorno ricircolo e valvola di fondo bollitore. Non prelevare AFS.'
          : 'Prelevare SOLO acqua calda (ACS) su mandata centrale e collettore ritorno ricircolo (nessun bollitore di accumulo). Non prelevare AFS.'
        : inputs.numeroBollitoriAcs > 0
        ? 'Prelevare SOLO acqua calda (ACS) su mandata e valvola di fondo bollitore (rete di ricircolo assente). Non prelevare AFS.'
        : 'Prelevare SOLO acqua calda (ACS) su mandata di produzione (assenza di accumulo e ricircolo). Non prelevare AFS.'
    });
  }

  const centraleAfsPts = puntiAttivi.filter(
    (p) => (p.id.startsWith('rec-afs-') && p.id.endsWith('-fondo')) || p.id.startsWith('rec-afs-tank-')
  );
  if (centraleAfsPts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-centrale-afs',
      zonaOPunto: 'Centrale Idrica e Serbatoi di Accumulo AFS',
      puntiElenco: centraleAfsPts.slice(0, 5).map((p) => p.etichettaPunto),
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

  const terminaliDistaliPts = puntiAttivi.filter(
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

  const degenzaPlPts = puntiAttivi.filter(
    (p) => p.id.startsWith('rec-acs-pl-') || p.id.startsWith('rec-afs-pl-')
  );
  if (degenzaPlPts.length > 0) {
    const acsCount = degenzaPlPts.filter((p) => p.circuito === 'ACS').length;
    const afsCount = degenzaPlPts.filter((p) => p.circuito === 'AFS').length;
    const regime: SamplingRegime =
      acsCount > 0 && afsCount > 0 ? 'ACS_E_AFS' : acsCount > 0 ? 'SOLO_ACS' : 'SOLO_AFS';
    vociRiepilogo.push({
      id: 'sum-degenza-pl',
      zonaOPunto: `Degenza / Aree Aggiuntive Struttura Sanitaria (> 150 p.l.: ${inputs.postiLetto} p.l.)`,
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
          ? 'Nelle ali/degenze eccedenti i 150 posti letto prelevare SIA acqua calda (ACS) SIA acqua fredda (AFS) (+1 ACS e +1 AFS ogni 100 p.l., LG 2015 Cap. 4 / All. 3).'
          : regime === 'SOLO_ACS'
          ? 'Prelevare SOLO acqua calda (ACS) nei settori di degenza aggiuntivi.'
          : 'Prelevare SOLO acqua fredda (AFS) nei settori di degenza aggiuntivi.'
    });
  }

  const repartiCriticiPts = puntiAttivi.filter((p) => p.id.startsWith('rec-acs-crit-') || p.id.startsWith('rec-afs-crit-'));
  if (repartiCriticiPts.length > 0) {
    const acsCount = repartiCriticiPts.filter((p) => p.circuito === 'ACS').length;
    const afsCount = repartiCriticiPts.filter((p) => p.circuito === 'AFS').length;
    const regime: SamplingRegime =
      acsCount > 0 && afsCount > 0 ? 'ACS_E_AFS' : acsCount > 0 ? 'SOLO_ACS' : 'SOLO_AFS';
    vociRiepilogo.push({
      id: 'sum-reparti-critici',
      zonaOPunto: 'Reparti Critici / Utenza Vulnerabile (Sentinella Raccomandato)',
      puntiElenco: repartiCriticiPts.map((p) => p.etichettaPunto),
      regime,
      regimeLabel: regimeDisplayLabel(regime),
      puntiAcs: acsCount,
      puntiAfs: afsCount,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: repartiCriticiPts.length,
      indicazioneOperativa: `Sorveglianza raccomandata in area ad alta vulnerabilità (soglia restrittiva ${criticalLimit}). Integrare con punti aggiuntivi motivati per ogni reparto critico effettivo.`
    });
  }

  const colonnePts = puntiAttivi.filter((p) => p.id.startsWith('rec-acs-col-'));
  if (colonnePts.length > 0) {
    vociRiepilogo.push({
      id: 'sum-colonne-camere',
      zonaOPunto: 'Colonne Montanti ACS Aggiuntive (ISTISAN 22/32)',
      puntiElenco: colonnePts.slice(0, 4).map((p) => p.etichettaPunto),
      regime: 'SOLO_ACS',
      regimeLabel: regimeDisplayLabel('SOLO_ACS'),
      puntiAcs: colonnePts.length,
      puntiAfs: 0,
      puntiSpeciali: 0,
      puntiPb: 0,
      totalePunti: colonnePts.length,
      indicazioneOperativa:
        'Prelevare SOLO acqua calda (ACS) all’ultimo piano servito per coprire le colonne di ricircolo non coperte dai terminali base.'
    });
  }

  const critTermPts = puntiAttivi.filter((p) => p.id.startsWith('rec-crit-temp-'));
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

  const critDlPts = puntiAttivi.filter((p) => p.id.startsWith('rec-crit-dl-'));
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

  const specialiPts = puntiAttivi.filter((p) => p.categoria === 'IMPIANTI_SPECIALI' && !p.isCustomTecnico);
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
        'Prelievo dedicato direttamente su bacini di raccolta torri, vasche di compenso idromassaggio, umidificatori UTA in esercizio o apparecchiature speciali.'
    });
  }

  const customPts = puntiAttivi.filter((p) => p.isCustomTecnico);
  if (customPts.length > 0) {
    const acsCount = customPts.filter((p) => p.circuito === 'ACS').length;
    const afsCount = customPts.filter((p) => p.circuito === 'AFS').length;
    const specCount = customPts.filter((p) => !p.circuito).length;
    const regime: SamplingRegime =
      acsCount > 0 && afsCount > 0
        ? 'ACS_E_AFS'
        : acsCount > 0
        ? 'SOLO_ACS'
        : afsCount > 0
        ? 'SOLO_AFS'
        : 'SPECIALE';
    vociRiepilogo.push({
      id: 'sum-aggiuntivi-tecnico',
      zonaOPunto: 'Punti Aggiuntivi Individuati dal Tecnico (Valutazione Specifica)',
      puntiElenco: customPts.slice(0, 5).map((p) => p.etichettaPunto),
      regime,
      regimeLabel: regimeDisplayLabel(regime),
      puntiAcs: acsCount,
      puntiAfs: afsCount,
      puntiSpeciali: specCount,
      puntiPb: 0,
      totalePunti: customPts.length,
      indicazioneOperativa:
        'Punti integrativi aggiunti dal professionista sulla base della valutazione specifica dell’impianto e delle evidenze di sopralluogo.'
    });
  }

  if (puntiPiomboConsigliati > 0) {
    vociRiepilogo.push({
      id: 'sum-piombo-dls18',
      zonaOPunto: 'Monitoraggio Chimico Piombo (Pb) — D.Lgs. 18/2023 (Tab. 8.8.B)',
      puntiElenco: [
        'Punto di consegna acquedotto (contatore generale)',
        'Terminale potabile a uso umano distale (primo getto dopo ristagno / RDT)'
      ],
      regime: 'SOLO_AFS',
      regimeLabel: regimeDisplayLabel('SOLO_AFS'),
      puntiAcs: 0,
      puntiAfs: 0,
      puntiSpeciali: 0,
      puntiPb: puntiPiomboConsigliati,
      totalePunti: puntiPiomboConsigliati,
      indicazioneOperativa:
        'Prelevare SOLO acqua fredda potabile (AFS) a primo getto/RDT (analisi chimica Piombo separata da Legionella, limite 10 µg/L; numero definitivo definito nel PSA/piano di autocontrollo).'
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
  const puntiSpeciali = vociRiepilogo.reduce((acc, v) => acc + v.puntiSpeciali, 0);

  const totaleAcsAll = puntiSoloAcs + puntiEntrambiAcs;
  const totaleAfsAll = puntiSoloAfs + puntiEntrambiAfs;

  let regimeGlobale: SamplingGlobalSummary['regimeGlobale'] = 'NESSUNO';
  let titoloRegimeGlobale = 'NESSUNA RETE IDRICA ACS/AFS CONFIGURATA O CONFERMATA';
  let descrizioneRegimeGlobale =
    'Conferma gli impianti presenti in Sezione 3 (o imposta la modalità manuale) per generare il piano di campionamento.';

  if (totaleAcsAll > 0 && totaleAfsAll > 0) {
    regimeGlobale = 'ACS_E_AFS';
    titoloRegimeGlobale = 'PRELIEVI SU ENTRAMBE LE RETI: ACQUA CALDA (ACS) + ACQUA FREDDA (AFS)';
    descrizioneRegimeGlobale =
      `Sono pianificati ${totaleAcsAll} punti su Acqua Calda (ACS) e ${totaleAfsAll} punti su Acqua Fredda (AFS)` +
      (puntiSpeciali > 0 ? `, oltre a ${puntiSpeciali} su impianti speciali` : '') +
      (puntiSoloAfsPb > 0 ? ` e ${puntiSoloAfsPb} punti indicativi Piombo (Pb) su AFS potabile` : '') +
      '. Consulta la mappa sotto per sapere in ogni zona se prelevare solo calda, solo fredda o entrambe.';
  } else if (totaleAcsAll > 0) {
    regimeGlobale = 'SOLO_ACS';
    titoloRegimeGlobale = 'PRELIEVI SU SOLA ACQUA CALDA (ACS)';
    descrizioneRegimeGlobale =
      `Sono pianificati ${totaleAcsAll} punti esclusivamente su Acqua Calda (ACS) e nessun campione Legionella su rete fredda AFS` +
      (puntiSpeciali > 0 ? ` (+ ${puntiSpeciali} su impianti speciali)` : '') +
      (puntiSoloAfsPb > 0 ? `. Previsti inoltre ${puntiSoloAfsPb} punti indicativi Pb su AFS potabile` : '') +
      '.';
  } else if (totaleAfsAll > 0 || puntiSoloAfsPb > 0) {
    regimeGlobale = 'SOLO_AFS';
    titoloRegimeGlobale = 'PRELIEVI SU SOLA ACQUA FREDDA (AFS)';
    descrizioneRegimeGlobale =
      `Circuito ACS assente o non confermato: sono pianificati ${totaleAfsAll} punti Legionella su Acqua Fredda (AFS)` +
      (puntiSpeciali > 0 ? ` (+ ${puntiSpeciali} su impianti speciali)` : '') +
      (puntiSoloAfsPb > 0 ? ` e ${puntiSoloAfsPb} punti indicativi Piombo (Pb) su AFS potabile` : '') +
      '.';
  } else if (puntiSpeciali > 0) {
    regimeGlobale = 'NESSUNO';
    titoloRegimeGlobale = `PRELIEVI SU SOLI IMPIANTI SPECIALI (${puntiSpeciali} PUNTI)`;
    descrizioneRegimeGlobale = `Nessun circuito ACS/AFS configurato; previsti ${puntiSpeciali} punti su impianti speciali a rischio aerosol.`;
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
  const derived = deriveSamplingInputsWithDiagnostics(data);
  const inputs = derived.inputs;

  const normClass = normalizePriorityClass(data.structure?.classePriorita);
  const isHealthcareInpatient =
    isHealthcareFacility(data) || normClass === 'CLASSE_A';
  const isSanitarioOrPrioritario =
    isHealthcareInpatient || inputs.repartiCriticiPresenti;

  const tabellaApplicata =
    data.structure?.tabellaRiferimento || (isSanitarioOrPrioritario ? 'TABELLA_11' : 'TABELLA_6');
  const defaultLimit = getDefaultLegionellaLimit(
    tabellaApplicata,
    inputs.repartiCriticiPresenti ? 'SI' : data.structure?.repartiCriticiPartoAcqua || 'NO',
    t,
    data.structure?.legionellaMetodoLoDUfcL
  );
  const criticalLimit = getDefaultLegionellaLimit(
    'CRITICI_PARTO_ACQUA',
    'SI',
    t,
    data.structure?.legionellaMetodoLoDUfcL
  );
  const ordinaryLimit = getDefaultLegionellaLimit(
    tabellaApplicata,
    'NO',
    t,
    data.structure?.legionellaMetodoLoDUfcL
  );

  const vociCalcolo: SamplingCalculationLine[] = [];
  const rawPoints: RecommendedSamplingPoint[] = [];
  const avvertenzeNormative: string[] = [];

  if (derived.configurazioneIncompleta) {
    avvertenzeNormative.push(
      `Configurazione impiantistica incompleta (${derived.campiConfigurazioneIncompleti.length} campi non verificati): il piano calcolato è provvisorio e considera esclusivamente i circuiti e i componenti effettivamente confermati, senza assumere automaticamente ricircoli o serbatoi non verificati.`
    );
  }

  // --------------------------------------------------------------------------
  // 1. IMPIANTI ACS — Configurazione reale (LG 7 maggio 2015 Cap. 4 & All. 3)
  //    - 1 mandata per impianto (minimo d'impianto)
  //    - 1 ricircolo per impianto SOLO SE reteRicircoloPresente === true (NESSUNA sostituzione automatica!)
  //    - 1 fondo bollitore per impianto coperto da accumulo reale (fino a min(impianti, bollitori))
  //    - 3 terminali rappresentativi / sentinella per impianto (minimo sentinella)
  // --------------------------------------------------------------------------
  let minimoTeoricoAcs = 0;

  if (inputs.numeroImpiantiAcs > 0) {
    const compNames = (data.hotWater?.compartiGeneratori || [])
      .map((g) => g.compartoEdificio?.trim())
      .filter(Boolean);

    const mandateCount = inputs.numeroImpiantiAcs;
    const ricircoliCount = inputs.reteRicircoloPresente ? inputs.numeroImpiantiAcs : 0;
    const fondiBaseCount = Math.min(inputs.numeroImpiantiAcs, inputs.numeroBollitoriAcs);
    const terminaliBaseCount = inputs.numeroImpiantiAcs * 3;
    minimoTeoricoAcs = mandateCount + ricircoliCount + fondiBaseCount + terminaliBaseCount;

    const formulaParts: string[] = [`${mandateCount} mandata/e`];
    if (ricircoliCount > 0) formulaParts.push(`${ricircoliCount} ricircolo/i`);
    if (fondiBaseCount > 0) formulaParts.push(`${fondiBaseCount} fondo/i accumulo`);
    formulaParts.push(`${terminaliBaseCount} terminali sentinella (3 × ${inputs.numeroImpiantiAcs} imp.)`);

    vociCalcolo.push({
      id: 'calc-acs-base',
      categoria: 'ACS',
      categoriaPiano: 'minimo',
      titolo: `Impianto/i ACS — Minimo da fonte su configurazione reale (${inputs.numeroImpiantiAcs} ${inputs.numeroImpiantiAcs === 1 ? 'impianto' : 'impianti'})`,
      formula: formulaParts.join(' + '),
      punti: minimoTeoricoAcs,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3)',
      obbligatorio: true
    });

    if (!inputs.reteRicircoloPresente) {
      avvertenzeNormative.push(
        'Rete di ricircolo ACS assente (o non confermata): il campione sul ricircolo non è applicabile e non viene sostituito automaticamente con un terminale aggiuntivo. Se la rete presenta tratti distali critici privi di ricircolo, il tecnico può aggiungere punti dedicati nella categoria "Aggiuntivo".'
      );
    }

    if (inputs.numeroBollitoriAcs === 0) {
      avvertenzeNormative.push(
        'Nessun bollitore/serbatoio di accumulo ACS confermato (produzione istantanea o dato non verificato): il campione sul fondo serbatoio non è inserito nel minimo normativo.'
      );
    }

    for (let imp = 1; imp <= inputs.numeroImpiantiAcs; imp++) {
      const impLabel =
        compNames[imp - 1] || (inputs.numeroImpiantiAcs > 1 ? `Impianto ACS ${imp}` : 'Impianto ACS Centrale');

      rawPoints.push({
        id: `rec-acs-${imp}-mandata`,
        codice: `ACS-${imp}.1`,
        sistema: impLabel,
        ubicazione: 'Centrale Termica - Mandata ACS (rubinetto più vicino al generatore/accumulo)',
        categoria: 'ACS',
        categoriaLabel: 'Minimo impianto ACS',
        categoriaPiano: 'minimo',
        ruoloPunto: 'minimo_impianto',
        etichettaPunto: `${impLabel} - Centrale Termica - Mandata ACS (rubinetto più vicino al generatore/accumulo)`,
        circuito: 'ACS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: ordinaryLimit,
        obbligatorioNorma: true,
        motivazione: 'Verifica microbiologica e termica sull’acqua calda in uscita dalla centrale termica / produzione.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — Mandata ACS)',
        stato: 'programmato',
        noteTecnico: ''
      });

      if (inputs.reteRicircoloPresente) {
        rawPoints.push({
          id: `rec-acs-${imp}-ricircolo`,
          codice: `ACS-${imp}.2`,
          sistema: impLabel,
          ubicazione: 'Collettore di Ritorno - Rete di Ricircolo ACS',
          categoria: 'ACS',
          categoriaLabel: 'Minimo impianto ACS',
          categoriaPiano: 'minimo',
          ruoloPunto: 'minimo_impianto',
          etichettaPunto: `${impLabel} - Collettore di Ritorno - Rete di Ricircolo ACS`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: ordinaryLimit,
          obbligatorioNorma: true,
          motivazione: 'Controllo microbiologico sull’anello di ritorno del ricircolo ACS prima del rientro in centrale.',
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — Ricircolo ACS)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }

      if (imp <= inputs.numeroBollitoriAcs) {
        rawPoints.push({
          id: `rec-acs-${imp}-fondo`,
          codice: `ACS-${imp}.3`,
          sistema: impLabel,
          ubicazione: 'Centrale Termica - Fondo serbatoio / bollitore ACS (valvola di spurgo)',
          categoria: 'ACS',
          categoriaLabel: 'Minimo impianto ACS',
          categoriaPiano: 'minimo',
          ruoloPunto: 'minimo_impianto',
          etichettaPunto: `${impLabel} - Centrale Termica - Fondo serbatoio / bollitore ACS (valvola di spurgo)`,
          circuito: 'ACS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: ordinaryLimit,
          obbligatorioNorma: true,
          motivazione: 'Prelievo dal fondo dell’accumulo ACS dove tendono a concentrarsi sedimenti, fanghi e biofilm.',
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — Fondo del serbatoio/i)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }

      for (let tIdx = 1; tIdx <= 3; tIdx++) {
        const ubicazione =
          tIdx === 1
            ? 'Terminale sentinella 1 (erogatore più lontano nella rete di distribuzione)'
            : tIdx === 2
            ? 'Terminale sentinella 2 (erogatore con temperatura ACS più bassa)'
            : 'Terminale sentinella 3 (ramo/piano rappresentativo della rete)';
        rawPoints.push({
          id: `rec-acs-${imp}-term-${tIdx}`,
          codice: `ACS-${imp}.S${tIdx}`,
          sistema: impLabel,
          ubicazione,
          categoria: 'ACS',
          categoriaLabel: 'Sentinella ACS (Minimo)',
          categoriaPiano: 'minimo',
          ruoloPunto: 'sentinella',
          etichettaPunto: `${impLabel} - ${ubicazione}`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: inputs.repartiCriticiPresenti ? 'legionella_pneumophila_sg1' : 'legionella_spp',
          limiteRiferimento: inputs.repartiCriticiPresenti && tIdx === 1 ? criticalLimit : defaultLimit,
          obbligatorioNorma: true,
          motivazione: inputs.repartiCriticiPresenti && tIdx === 1
            ? 'Punto sentinella rappresentativo minimo (da posizionare prioritariamente nei locali con utenza vulnerabile/reparti critici).'
            : 'Almeno 3 punti terminali rappresentativi (sentinella: più distali e/o più freddi) per impianto ACS.',
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — Almeno 3 punti rappresentativi)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }
    }

    // Bollitori / accumuli ACS aggiuntivi oltre 1 per impianto -> RACCOMANDATO (LG 2015 All. 3: "fondo del serbatoio/i")
    if (inputs.numeroBollitoriAcs > inputs.numeroImpiantiAcs) {
      const extraBoilers = inputs.numeroBollitoriAcs - inputs.numeroImpiantiAcs;
      vociCalcolo.push({
        id: 'calc-acs-bollitori-extra',
        categoria: 'ACS',
        categoriaPiano: 'raccomandato',
        titolo: `Bollitori / accumuli ACS aggiuntivi (${inputs.numeroBollitoriAcs} accumuli su ${inputs.numeroImpiantiAcs} ${inputs.numeroImpiantiAcs === 1 ? 'impianto' : 'impianti'})`,
        formula: `+${extraBoilers} prelievo/i raccomandato/i sui bollitori di accumulo ulteriori`,
        punti: extraBoilers,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (All. 3 — fondo del serbatoio/i)',
        obbligatorio: false
      });
      for (let bIdx = inputs.numeroImpiantiAcs + 1; bIdx <= inputs.numeroBollitoriAcs; bIdx++) {
        const ubic = `Centrale Termica - Fondo bollitore / accumulo ACS aggiuntivo n. ${bIdx}`;
        rawPoints.push({
          id: `rec-acs-boiler-${bIdx}`,
          codice: `ACS-B${bIdx}`,
          sistema: 'Accumuli ACS',
          ubicazione: ubic,
          categoria: 'ACS',
          categoriaLabel: 'Accumulo ACS Raccomandato',
          categoriaPiano: 'raccomandato',
          ruoloPunto: 'minimo_impianto',
          etichettaPunto: `Accumuli ACS - ${ubic}`,
          circuito: 'ACS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: ordinaryLimit,
          obbligatorioNorma: false,
          motivazione: 'Campionamento raccomandato sui serbatoi/bollitori ACS multipli (specialmente se collegati in parallelo o con diversa temperatura di stratificazione).',
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (All. 3 — estensione a serbatoi multipli)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }
    }

    // Regola Strutture Sanitarie > 150 posti letto (confermata da LG 2015 Cap. 4 / All. 3: +1 ogni 100 p.l. in più)
    if (isHealthcareInpatient && inputs.postiLetto > 150) {
      const extraPlAcs = Math.ceil((inputs.postiLetto - 150) / 100);
      vociCalcolo.push({
        id: 'calc-acs-postiletto',
        categoria: 'ACS',
        categoriaPiano: 'minimo',
        titolo: `Estensione struttura sanitaria di ricovero (> 150 posti letto: ${inputs.postiLetto} p.l.)`,
        formula: `ceil((${inputs.postiLetto} - 150) / 100) = +${extraPlAcs} punto/i sentinella ACS`,
        punti: extraPlAcs,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — strutture sanitarie > 150 p.l.)',
        obbligatorio: true
      });
      for (let i = 1; i <= extraPlAcs; i++) {
        const ubic = `Degenza / Ala aggiuntiva ${i} - Erogatore doccia/lavabo (scaglione > 150 p.l.)`;
        rawPoints.push({
          id: `rec-acs-pl-${i}`,
          codice: `ACS-PL.${i}`,
          sistema: 'Impianto ACS (Degenza)',
          ubicazione: ubic,
          categoria: 'ACS',
          categoriaLabel: 'Sentinella > 150 p.l. (Minimo)',
          categoriaPiano: 'minimo',
          ruoloPunto: 'sentinella',
          etichettaPunto: `Impianto ACS - ${ubic}`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_pneumophila_sg1',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: true,
          motivazione: `Struttura sanitaria con ${inputs.postiLetto} posti letto (> 150): almeno +1 punto ACS ogni 100 posti letto eccedenti.`,
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — strutture sanitarie > 150 p.l.)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }
    } else if (!isHealthcareInpatient && inputs.postiLetto > 150) {
      avvertenzeNormative.push(
        `Inseriti ${inputs.postiLetto} posti letto in struttura non sanitaria di ricovero: la regola '+1 punto ogni 100 posti letto oltre 150' delle LG 2015 è riferita alle strutture sanitarie. Valutare l'aggiunta di punti motivati dal tecnico in base all'estensione reale delle reti.`
      );
    }

    // Reparti critici / utenza vulnerabile: NESSUNA aggiunta automatica obbligatoria di +2 punti!
    // Propone 1 punto sentinella RACCOMANDATO indicativo + avvertenza per dimensionamento tecnico per reparto reale.
    if (inputs.repartiCriticiPresenti) {
      vociCalcolo.push({
        id: 'calc-acs-reparti-critici',
        categoria: 'ACS',
        categoriaPiano: 'raccomandato',
        titolo: 'Sorveglianza dedicata reparti critici / utenza vulnerabile (indicativo)',
        formula: '+1 punto sentinella raccomandato (da integrare a cura del tecnico per ciascun reparto critico reale)',
        punti: 1,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.3 & Tab. 11) · ISTISAN 22/32',
        obbligatorio: false
      });
      rawPoints.push({
        id: 'rec-acs-crit-1',
        codice: 'ACS-CR.1',
        sistema: 'Reparti Critici / Utenza Fragile (ACS)',
        ubicazione: 'Reparto Critico / Degenza Protetta / Parto in acqua - Terminale sentinella dedicato',
        categoria: 'ACS',
        categoriaLabel: 'Sentinella Area Critica (Raccomandato)',
        categoriaPiano: 'raccomandato',
        ruoloPunto: 'sentinella',
        etichettaPunto: 'Reparto Critico / Degenza Protetta - Terminale sentinella ACS dedicato',
        circuito: 'ACS',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_pneumophila_sg1',
        limiteRiferimento: criticalLimit,
        obbligatorioNorma: false,
        motivazione: 'Sorveglianza mirata su locali ad alta vulnerabilità con soglia restrittiva; non costituisce una formula fissa automatica (+2), ma un presidio raccomandato da dimensionare per singolo reparto.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 3.3 & Tab. 11) · Valutazione tecnica dedicata',
        stato: 'programmato',
        noteTecnico: ''
      });
      avvertenzeNormative.push(
        'Presenza di reparti critici / utenza vulnerabile: le Linee Guida 2015 (Cap. 3.3 / Tab. 11) non impongono automaticamente "+2 campioni obbligatori", ma richiedono una sorveglianza mirata con soglia restrittiva e frequenza adeguata. È stato inserito 1 punto sentinella raccomandato: il tecnico/GIDI deve integrare punti "Aggiuntivi" motivati in funzione dei reparti critici effettivamente presenti.'
      );
    }

    // Copertura colonne montanti eccedenti i 3 terminali sentinella base per impianto -> RACCOMANDATO (ISTISAN 22/32)
    const baseTerminalCoverage = inputs.numeroImpiantiAcs * 3;
    if (inputs.copriTutteColonne && inputs.reteRicircoloPresente && inputs.numeroColonneRicircolo > baseTerminalCoverage) {
      const extraCol = inputs.numeroColonneRicircolo - baseTerminalCoverage;
      vociCalcolo.push({
        id: 'calc-acs-colonne',
        categoria: 'ACS',
        categoriaPiano: 'raccomandato',
        titolo: `Copertura colonne montanti ACS (${inputs.numeroColonneRicircolo} colonne rilevate)`,
        formula: `${inputs.numeroColonneRicircolo} colonne - ${baseTerminalCoverage} terminali sentinella base = +${extraCol} punto/i`,
        punti: extraCol,
        riferimentoNormativo: 'Rapporto ISTISAN 22/32 — rappresentatività idraulica colonne montanti',
        obbligatorio: false
      });
      for (let i = 1; i <= extraCol; i++) {
        const colIdx = baseTerminalCoverage + i;
        const ubic = `Colonna Montante ${colIdx} - Terminale sentinella ultimo piano servito`;
        rawPoints.push({
          id: `rec-acs-col-${colIdx}`,
          codice: `ACS-C${colIdx}`,
          sistema: 'Rete Distribuzione ACS',
          ubicazione: ubic,
          categoria: 'ACS',
          categoriaLabel: 'Sentinella Colonna (Raccomandato)',
          categoriaPiano: 'raccomandato',
          ruoloPunto: 'sentinella',
          etichettaPunto: `Rete ACS - ${ubic}`,
          circuito: 'ACS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: 'Estensione tecnica raccomandata per assicurare almeno un terminale sentinella campionato per ciascuna colonna montante.',
          fonteNormativaTecnica: 'Rapporto ISTISAN 22/32 — criterio tecnico di rappresentatività colonne',
          stato: 'programmato',
          noteTecnico: ''
        });
      }
    }

    // Nessuna soglia arbitraria sul numero di camere/piani: sola indicazione tecnica al professionista
    if (!isHealthcareInpatient && (inputs.numeroUnitaCamere >= 30 || inputs.numeroPiani >= 3)) {
      avvertenzeNormative.push(
        `Struttura con ${inputs.numeroUnitaCamere > 0 ? `${inputs.numeroUnitaCamere} camere/unità` : ''}${inputs.numeroUnitaCamere > 0 && inputs.numeroPiani > 0 ? ' e ' : ''}${inputs.numeroPiani > 0 ? `${inputs.numeroPiani} piani` : ''}: le LG 2015 non fissano una soglia numerica fissa per camera/piano, ma richiedono che il numero di campioni sia proporzionato alle dimensioni e alle diramazioni dell'impianto. Aggiungere eventuali punti per ali/blocchi come campioni "Aggiuntivi" motivati.`
      );
    }
  }

  // --------------------------------------------------------------------------
  // 2. IMPIANTI AFS — Configurazione reale (LG 7 maggio 2015 Cap. 4 & All. 3)
  //    - 1 fondo serbatoio per impianto coperto da serbatoio reale (fino a min(impianti, serbatoi))
  //    - 2 terminali rappresentativi / sentinella per impianto (più lontano + più caldo)
  // --------------------------------------------------------------------------
  if (inputs.numeroImpiantiAfs > 0) {
    const afsFondiBase = Math.min(inputs.numeroImpiantiAfs, inputs.numeroSerbatoiAfs);
    const afsTerminaliBase = inputs.numeroImpiantiAfs * 2;
    const minimoTeoricoAfs = afsFondiBase + afsTerminaliBase;
    const hasSerbatoi = afsFondiBase > 0;

    vociCalcolo.push({
      id: 'calc-afs-base',
      categoria: 'AFS',
      categoriaPiano: 'minimo',
      titolo: `Impianto/i AFS — Minimo da fonte (${hasSerbatoi ? 'con serbatoio di accumulo' : 'senza serbatoio di accumulo'})`,
      formula: hasSerbatoi
        ? `${afsFondiBase} fondo/i serbatoio + ${afsTerminaliBase} terminali sentinella (più lontano e più caldo)`
        : `${afsTerminaliBase} terminali sentinella (più lontano nella rete e più caldo)`,
      punti: minimoTeoricoAfs,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3)',
      obbligatorio: true
    });

    for (let imp = 1; imp <= inputs.numeroImpiantiAfs; imp++) {
      const afsPrefix = inputs.numeroImpiantiAfs > 1 ? `Impianto AFS ${imp}` : 'Rete AFS';
      if (imp <= inputs.numeroSerbatoiAfs) {
        const ubic = 'Centrale Idrica - Fondo serbatoio di accumulo AFS';
        rawPoints.push({
          id: `rec-afs-${imp}-fondo`,
          codice: `AFS-${imp}.1`,
          sistema: afsPrefix,
          ubicazione: ubic,
          categoria: 'AFS',
          categoriaLabel: 'Minimo impianto AFS',
          categoriaPiano: 'minimo',
          ruoloPunto: 'minimo_impianto',
          etichettaPunto: `${afsPrefix} - ${ubic}`,
          circuito: 'AFS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: true,
          motivazione: 'Prelievo sul fondo del serbatoio di accumulo acqua fredda (punto soggetto a ristagno e sedimentazione).',
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — Fondo serbatoio AFS)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }

      const ubicLontano = 'Terminale sentinella 1 (più lontano dalla consegna idrica / estremità rete)';
      rawPoints.push({
        id: `rec-afs-${imp}-lontano`,
        codice: `AFS-${imp}.S1`,
        sistema: afsPrefix,
        ubicazione: ubicLontano,
        categoria: 'AFS',
        categoriaLabel: 'Sentinella AFS (Minimo)',
        categoriaPiano: 'minimo',
        ruoloPunto: 'sentinella',
        etichettaPunto: `${afsPrefix} - ${ubicLontano}`,
        circuito: 'AFS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: defaultLimit,
        obbligatorioNorma: true,
        motivazione: 'Terminale AFS più distante dal punto di consegna dell’acquedotto/alimentazione.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — Almeno 2 punti rappresentativi AFS)',
        stato: 'programmato',
        noteTecnico: ''
      });

      const ubicCaldo = 'Terminale sentinella 2 (erogatore AFS più caldo / tratta esposta)';
      rawPoints.push({
        id: `rec-afs-${imp}-caldo`,
        codice: `AFS-${imp}.S2`,
        sistema: afsPrefix,
        ubicazione: ubicCaldo,
        categoria: 'AFS',
        categoriaLabel: 'Sentinella AFS (Minimo)',
        categoriaPiano: 'minimo',
        ruoloPunto: 'sentinella',
        etichettaPunto: `${afsPrefix} - ${ubicCaldo}`,
        circuito: 'AFS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: defaultLimit,
        obbligatorioNorma: true,
        motivazione: 'Terminale AFS con temperatura dell’acqua fredda più elevata (maggiore rischio di riscaldamento/proliferazione).',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — Almeno 2 punti rappresentativi AFS)',
        stato: 'programmato',
        noteTecnico: ''
      });
    }

    // Serbatoi AFS aggiuntivi oltre 1 per impianto -> RACCOMANDATO
    if (inputs.numeroSerbatoiAfs > inputs.numeroImpiantiAfs) {
      const extraTanks = inputs.numeroSerbatoiAfs - inputs.numeroImpiantiAfs;
      vociCalcolo.push({
        id: 'calc-afs-serbatoi-extra',
        categoria: 'AFS',
        categoriaPiano: 'raccomandato',
        titolo: `Serbatoi di accumulo AFS aggiuntivi (${inputs.numeroSerbatoiAfs} serbatoi censiti)`,
        formula: `+${extraTanks} prelievo/i raccomandato/i sui serbatoi AFS aggiuntivi`,
        punti: extraTanks,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (All. 3 — fondo del serbatoio/i)',
        obbligatorio: false
      });
      for (let sIdx = inputs.numeroImpiantiAfs + 1; sIdx <= inputs.numeroSerbatoiAfs; sIdx++) {
        const ubic = `Centrale Idrica - Fondo serbatoio AFS aggiuntivo n. ${sIdx}`;
        rawPoints.push({
          id: `rec-afs-tank-${sIdx}`,
          codice: `AFS-S${sIdx}`,
          sistema: 'Serbatoi AFS',
          ubicazione: ubic,
          categoria: 'AFS',
          categoriaLabel: 'Serbatoio AFS Raccomandato',
          categoriaPiano: 'raccomandato',
          ruoloPunto: 'minimo_impianto',
          etichettaPunto: `Rete AFS - ${ubic}`,
          circuito: 'AFS',
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'senza_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: 'Campionamento integrativo raccomandato su serbatoi di stoccaggio AFS multipli.',
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (All. 3 — serbatoi multipli)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }
    }

    // Regola Strutture Sanitarie > 150 posti letto anche su AFS (confermata da LG 2015 Cap. 4 / All. 3)
    if (isHealthcareInpatient && inputs.postiLetto > 150) {
      const extraPlAfs = Math.ceil((inputs.postiLetto - 150) / 100);
      vociCalcolo.push({
        id: 'calc-afs-postiletto',
        categoria: 'AFS',
        categoriaPiano: 'minimo',
        titolo: `Estensione AFS struttura sanitaria di ricovero (> 150 posti letto: ${inputs.postiLetto} p.l.)`,
        formula: `ceil((${inputs.postiLetto} - 150) / 100) = +${extraPlAfs} punto/i sentinella AFS`,
        punti: extraPlAfs,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — strutture sanitarie > 150 p.l.)',
        obbligatorio: true
      });
      for (let i = 1; i <= extraPlAfs; i++) {
        const ubic = `Degenza / Settore ${i} - Terminale sentinella AFS aggiuntivo (scaglione > 150 p.l.)`;
        rawPoints.push({
          id: `rec-afs-pl-${i}`,
          codice: `AFS-PL.${i}`,
          sistema: 'Rete AFS (Degenza)',
          ubicazione: ubic,
          categoria: 'AFS',
          categoriaLabel: 'Sentinella > 150 p.l. (Minimo)',
          categoriaPiano: 'minimo',
          ruoloPunto: 'sentinella',
          etichettaPunto: `Rete AFS - ${ubic}`,
          circuito: 'AFS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: true,
          motivazione: `Struttura sanitaria con ${inputs.postiLetto} posti letto (> 150): almeno +1 punto AFS ogni 100 posti letto eccedenti.`,
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 4 & All. 3 — strutture sanitarie > 150 p.l.)',
          stato: 'programmato',
          noteTecnico: ''
        });
      }
    }

    // Se solo AFS presente e reparti critici attivi (senza ACS), inserisci 1 sentinella raccomandato AFS
    if (inputs.numeroImpiantiAcs === 0 && inputs.repartiCriticiPresenti) {
      vociCalcolo.push({
        id: 'calc-afs-reparti-critici',
        categoria: 'AFS',
        categoriaPiano: 'raccomandato',
        titolo: 'Sorveglianza dedicata reparti critici su rete AFS (indicativo)',
        formula: '+1 punto sentinella AFS raccomandato (da integrare per singolo reparto critico)',
        punti: 1,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.3 & Tab. 11)',
        obbligatorio: false
      });
      rawPoints.push({
        id: 'rec-afs-crit-1',
        codice: 'AFS-CR.1',
        sistema: 'Reparti Critici / Utenza Fragile (AFS)',
        ubicazione: 'Reparto Critico / Degenza Protetta - Terminale sentinella AFS dedicato',
        categoria: 'AFS',
        categoriaLabel: 'Sentinella Area Critica (Raccomandato)',
        categoriaPiano: 'raccomandato',
        ruoloPunto: 'sentinella',
        etichettaPunto: 'Reparto Critico / Degenza Protetta - Terminale sentinella AFS dedicato',
        circuito: 'AFS',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_pneumophila_sg1',
        limiteRiferimento: criticalLimit,
        obbligatorioNorma: false,
        motivazione: 'Sorveglianza raccomandata in area con utenza vulnerabile su circuito freddo (ACS assente).',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 3.3 & Tab. 11)',
        stato: 'programmato',
        noteTecnico: ''
      });
    }

    // Check if AFS temperatures measured in Sec. 8.1 are all <= afsMaxC
    const afsReadings = (data.temperatureRows || [])
      .map((r) => parseFloat((r.tempAfs || '').replace(',', '.')))
      .filter((v) => !Number.isNaN(v));
    if (afsReadings.length > 0 && afsReadings.every((v) => v <= t.afsMaxC)) {
      avvertenzeNormative.push(
        `All. 3 LG 2015: le temperature AFS misurate risultano tutte ≤ ${t.afsMaxC} °C (max ${Math.max(...afsReadings).toFixed(1)} °C). Il tecnico può valutare l'eventuale riduzione motivata dei punti AFS nel piano di autocontrollo tramite l'apposita funzione di esclusione motivata.`
      );
    }
  }

  // --------------------------------------------------------------------------
  // 3. ALTRI IMPIANTI A RISCHIO AEROSOL (Torri, Vasche, UTA, Riuniti/Piscine)
  // --------------------------------------------------------------------------
  if (inputs.numeroTorriEvaporative > 0) {
    vociCalcolo.push({
      id: 'calc-spec-torri',
      categoria: 'IMPIANTI_SPECIALI',
      categoriaPiano: 'minimo',
      titolo: `Torri evaporative / Condensatori evaporativi (${inputs.numeroTorriEvaporative} unità)`,
      formula: `${inputs.numeroTorriEvaporative} unità × 1 campione bacino di raccolta / ritorno caldo`,
      punti: inputs.numeroTorriEvaporative,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.4 & All. 3)',
      obbligatorio: true
    });
    for (let i = 1; i <= inputs.numeroTorriEvaporative; i++) {
      const ubic = 'Vasca di raccolta / ritorno acqua calda';
      rawPoints.push({
        id: `rec-spec-torre-${i}`,
        codice: `TC-${i}`,
        sistema: `Torre Evaporativa ${i}`,
        ubicazione: ubic,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Torre Evaporativa (Minimo)',
        categoriaPiano: 'minimo',
        ruoloPunto: 'speciale',
        etichettaPunto: `Torre Evaporativa ${i} - ${ubic}`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: '< 1000 UFC/L',
        obbligatorioNorma: true,
        motivazione: 'Prelievo minimo previsto dal bacino o linea di ritorno di ciascuna torre / condensatore evaporativo.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 3.4, Tab. 7 & All. 3)',
        stato: 'programmato',
        noteTecnico: ''
      });
    }
  }

  if (inputs.numeroVascheIdromassaggio > 0) {
    const vaschePts = inputs.numeroVascheIdromassaggio * 2;
    vociCalcolo.push({
      id: 'calc-spec-vasche',
      categoria: 'IMPIANTI_SPECIALI',
      categoriaPiano: 'minimo',
      titolo: `Vasche idromassaggio ad uso collettivo (${inputs.numeroVascheIdromassaggio} vasche)`,
      formula: `${inputs.numeroVascheIdromassaggio} × 2 punti (1 acqua in vasca + 1 vasca di compenso)`,
      punti: vaschePts,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.1.2, Tab. 8 & All. 3)',
      obbligatorio: true
    });
    for (let i = 1; i <= inputs.numeroVascheIdromassaggio; i++) {
      rawPoints.push({
        id: `rec-spec-vasca-${i}-a`,
        codice: `VI-${i}.1`,
        sistema: `Vasca Idromassaggio ${i}`,
        ubicazione: 'Prelievo acqua in vasca (1 L)',
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Idromassaggio (Minimo)',
        categoriaPiano: 'minimo',
        ruoloPunto: 'speciale',
        etichettaPunto: `Vasca Idromassaggio ${i} - Prelievo acqua in vasca (1 L)`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: 'Assente (0 UFC/L)',
        obbligatorioNorma: true,
        motivazione: 'Controllo trimestrale su acqua in vasca idromassaggio ad uso collettivo.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 3.1.2, Tab. 8 & All. 3)',
        stato: 'programmato',
        noteTecnico: ''
      });
      rawPoints.push({
        id: `rec-spec-vasca-${i}-b`,
        codice: `VI-${i}.2`,
        sistema: `Vasca Idromassaggio ${i}`,
        ubicazione: 'Vasca di compenso / circuito filtrazione',
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Idromassaggio (Minimo)',
        categoriaPiano: 'minimo',
        ruoloPunto: 'speciale',
        etichettaPunto: `Vasca Idromassaggio ${i} - Vasca di compenso / circuito filtrazione`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: 'Assente (0 UFC/L)',
        obbligatorioNorma: true,
        motivazione: 'Controllo trimestrale nella vasca di compenso / circuito di ricircolo della vasca idromassaggio.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 3.1.2, Tab. 8 & All. 3)',
        stato: 'programmato',
        noteTecnico: ''
      });
    }
  }

  if (inputs.numeroUtaAcqua > 0) {
    vociCalcolo.push({
      id: 'calc-spec-uta',
      categoria: 'IMPIANTI_SPECIALI',
      categoriaPiano: 'raccomandato',
      titolo: `UTA con umidificazione ad acqua liquida in esercizio (${inputs.numeroUtaAcqua} unità)`,
      formula: `${inputs.numeroUtaAcqua} UTA × 1 campione vasca sezione umidificazione`,
      punti: inputs.numeroUtaAcqua,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.4 & All. 3)',
      obbligatorio: false
    });
    for (let i = 1; i <= inputs.numeroUtaAcqua; i++) {
      const ubic = 'Vasca sezione di umidificazione ad acqua liquida';
      rawPoints.push({
        id: `rec-spec-uta-${i}`,
        codice: `UTA-${i}`,
        sistema: `UTA ${i} (Impianto Aeraulico)`,
        ubicazione: ubic,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Impianto Aeraulico (Raccomandato)',
        categoriaPiano: 'raccomandato',
        ruoloPunto: 'speciale',
        etichettaPunto: `Centrale Trattamento Aria UTA ${i} - ${ubic}`,
        circuito: '',
        tipologiaPrelievo: 'primo_getto',
        configurazione: 'senza_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: '< 100 UFC/L',
        obbligatorioNorma: false,
        motivazione: 'Controllo raccomandato dell’acqua ricircolata/nebulizzata nelle sezioni di umidificazione adiabatica in esercizio.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 3.4 & All. 3)',
        stato: 'programmato',
        noteTecnico: ''
      });
    }
  }

  if (inputs.numeroRiunitiPiscineFontane > 0) {
    vociCalcolo.push({
      id: 'calc-spec-altri',
      categoria: 'IMPIANTI_SPECIALI',
      categoriaPiano: 'raccomandato',
      titolo: `Altri impianti a rischio aerosol (riuniti odontoiatrici / piscine / fontane)`,
      formula: `${inputs.numeroRiunitiPiscineFontane} impianti/apparecchiature × 1 punto mirato`,
      punti: inputs.numeroRiunitiPiscineFontane,
      riferimentoNormativo: 'Linee Guida 7 maggio 2015 (Cap. 3.5–3.6)',
      obbligatorio: false
    });
    for (let i = 1; i <= inputs.numeroRiunitiPiscineFontane; i++) {
      const ubic = 'Punto uscita acqua aerosolizzata / ugello';
      rawPoints.push({
        id: `rec-spec-altro-${i}`,
        codice: `SP-${i}`,
        sistema: `Apparecchiatura / Impianto speciale ${i}`,
        ubicazione: ubic,
        categoria: 'IMPIANTI_SPECIALI',
        categoriaLabel: 'Altro Impianto (Raccomandato)',
        categoriaPiano: 'raccomandato',
        ruoloPunto: 'speciale',
        etichettaPunto: `Apparecchiatura / Impianto speciale ${i} - ${ubic}`,
        circuito: 'AFS',
        tipologiaPrelievo: 'dopo_scorrimento',
        configurazione: 'con_terminale',
        parametroRicercato: 'legionella_spp',
        limiteRiferimento: defaultLimit,
        obbligatorioNorma: false,
        motivazione: 'Verifica microbiologica raccomandata su riuniti odontoiatrici, docce bordo piscina o fontane con generazione di aerosol.',
        fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (Cap. 3.5–3.6)',
        stato: 'programmato',
        noteTecnico: ''
      });
    }
  }

  // --------------------------------------------------------------------------
  // 4. PUNTI RACCOMANDATI DA CRITICITÀ RILEVATE IN CAMPO (Sez. 8.1 / Sez. 8.5)
  //    (Nessun tetto numerico arbitrario: tutti i rilievi reali fuori soglia/stagnanti)
  // --------------------------------------------------------------------------
  if (inputs.includiPuntiCriticiRilievi) {
    const outOfTempRows = (data.temperatureRows || []).filter((r) => {
      if (!(r.puntoControllo || '').trim()) return false;
      const tAcs = parseFloat((r.tempAcs || '').replace(',', '.'));
      const tAfs = parseFloat((r.tempAfs || '').replace(',', '.'));
      return (!Number.isNaN(tAcs) && tAcs < t.acsErogazioneMinC) || (!Number.isNaN(tAfs) && tAfs > t.afsMaxC);
    });

    const activeDeadLegs = (data.ramiMortiRows || []).filter(
      (r) =>
        (r.ubicazione || '').trim() !== '' &&
        (r.condizione === 'ramo_morto' || r.condizione === 'limitato_utilizzo' || r.condizione === 'linea_stagionale')
    );

    if (outOfTempRows.length > 0) {
      vociCalcolo.push({
        id: 'calc-crit-term',
        categoria: 'CRITICITA',
        categoriaPiano: 'raccomandato',
        titolo: `Anomalie termiche rilevate in Sez. 8.1 (${outOfTempRows.length} punti fuori target)`,
        formula: `+${outOfTempRows.length} punti sentinella raccomandati sui terminali con T ACS < ${t.acsErogazioneMinC} °C o T AFS > ${t.afsMaxC} °C`,
        punti: outOfTempRows.length,
        riferimentoNormativo: 'Linee Guida 7 maggio 2015 & ISTISAN 22/32 (scelta dei punti più critici)',
        obbligatorio: false
      });
      outOfTempRows.forEach((r, idx) => {
        const tAcs = parseFloat((r.tempAcs || '').replace(',', '.'));
        const isAcsCrit = !Number.isNaN(tAcs) && tAcs < t.acsErogazioneMinC;
        rawPoints.push({
          id: `rec-crit-temp-${r.id}`,
          codice: `CR-T${idx + 1}`,
          sistema: isAcsCrit ? 'Impianto ACS (Anomalia Termica)' : 'Rete AFS (Anomalia Termica)',
          ubicazione: `${r.puntoControllo} (verifica anomalia termica rilevata)`,
          categoria: 'CRITICITA',
          categoriaLabel: 'Criticità Termica (Raccomandato)',
          categoriaPiano: 'raccomandato',
          ruoloPunto: 'sentinella',
          etichettaPunto: `${r.puntoControllo} (verifica anomalia termica rilevata)`,
          circuito: isAcsCrit ? 'ACS' : 'AFS',
          tipologiaPrelievo: 'dopo_scorrimento',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: isAcsCrit
            ? `Temperatura ACS rilevata (${r.tempAcs} °C) inferiore alla soglia di ${t.acsErogazioneMinC} °C in Sez. 8.1.`
            : `Temperatura AFS rilevata (${r.tempAfs} °C) superiore alla soglia di ${t.afsMaxC} °C in Sez. 8.1.`,
          fonteNormativaTecnica: 'Linee Guida 7 maggio 2015 (All. 3 — scelta punti termicamente sfavorevoli)',
          stato: 'programmato',
          noteTecnico: ''
        });
      });
    }

    if (activeDeadLegs.length > 0) {
      vociCalcolo.push({
        id: 'calc-crit-ramimorti',
        categoria: 'CRITICITA',
        categoriaPiano: 'raccomandato',
        titolo: `Rami morti / linee a scarso utilizzo in Sez. 8.5 (${activeDeadLegs.length} tratti)`,
        formula: `+${activeDeadLegs.length} prelievi mirati raccomandati a valle dei tratti stagnanti censiti`,
        punti: activeDeadLegs.length,
        riferimentoNormativo: 'Rapporto ISTISAN 22/32 & Linee Guida 2015 (ristagno idrico)',
        obbligatorio: false
      });
      activeDeadLegs.forEach((dl, idx) => {
        const circuito = dl.linea === 'AFS' ? 'AFS' : 'ACS';
        rawPoints.push({
          id: `rec-crit-dl-${dl.id}`,
          codice: `CR-RM${idx + 1}`,
          sistema: circuito === 'AFS' ? 'Rete AFS (Ramo Morto / Stasi)' : 'Impianto ACS (Ramo Morto / Stasi)',
          ubicazione: `${dl.ubicazione} - Erogatore limitrofo a valle (${dl.condizione === 'ramo_morto' ? 'ramo morto' : dl.condizione === 'linea_stagionale' ? 'linea stagionale' : 'scarso utilizzo'})`,
          categoria: 'CRITICITA',
          categoriaLabel: 'Ramo Morto / Stasi (Raccomandato)',
          categoriaPiano: 'raccomandato',
          ruoloPunto: 'sentinella',
          etichettaPunto: `${dl.ubicazione} - Erogatore limitrofo a valle (${dl.condizione === 'ramo_morto' ? 'ramo morto' : dl.condizione === 'linea_stagionale' ? 'linea stagionale' : 'scarso utilizzo'})`,
          circuito,
          tipologiaPrelievo: 'primo_getto',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          limiteRiferimento: defaultLimit,
          obbligatorioNorma: false,
          motivazione: `Tratto critico censito in Sez. 8.5 (${dl.ubicazione}): campionamento mirato raccomandato per verificare eventuale rilascio di biofilm a valle.`,
          fonteNormativaTecnica: 'Rapporto ISTISAN 22/32 & Linee Guida 2015 (tratti a ristagno)',
          stato: 'programmato',
          noteTecnico: ''
        });
      });
    }
  }

  // --------------------------------------------------------------------------
  // 5. PUNTI AGGIUNTIVI INDIVIDUATI DAL TECNICO (Categoria 'aggiuntivo')
  // --------------------------------------------------------------------------
  const customTechnicianPoints = inputs.puntiAggiuntiviTecnico || [];
  if (customTechnicianPoints.length > 0) {
    customTechnicianPoints.forEach((cp, idx) => {
      const cat: RecommendedSamplingPoint['categoria'] =
        cp.sistema === 'ACS'
          ? 'ACS'
          : cp.sistema === 'AFS'
          ? 'AFS'
          : cp.sistema === 'IMPIANTI_SPECIALI'
          ? 'IMPIANTI_SPECIALI'
          : 'CRITICITA';
      const sistemaLabel =
        cp.sistema === 'ACS'
          ? 'Impianto ACS (Scelta Tecnico)'
          : cp.sistema === 'AFS'
          ? 'Rete AFS (Scelta Tecnico)'
          : cp.sistema === 'IMPIANTI_SPECIALI'
          ? 'Impianto Speciale (Scelta Tecnico)'
          : 'Altro Circuito (Scelta Tecnico)';
      const codice = (cp.codice || '').trim() || `TEC-${idx + 1}`;
      const ubicazione = (cp.ubicazione || '').trim() || `Punto aggiuntivo tecnico ${idx + 1}`;
      rawPoints.push({
        id: cp.id || `rec-custom-${idx + 1}`,
        codice,
        sistema: sistemaLabel,
        ubicazione,
        categoria: cat,
        categoriaLabel: 'Aggiuntivo del Tecnico',
        categoriaPiano: 'aggiuntivo',
        ruoloPunto: 'tecnico',
        etichettaPunto: `${sistemaLabel} - ${ubicazione}`,
        circuito: cp.circuito || (cp.sistema === 'ACS' ? 'ACS' : cp.sistema === 'AFS' ? 'AFS' : ''),
        tipologiaPrelievo: cp.tipologiaPrelievo || 'dopo_scorrimento',
        configurazione: cp.configurazione || 'con_terminale',
        parametroRicercato: cp.parametroRicercato || 'legionella_spp',
        limiteRiferimento: (cp.limiteRiferimento || '').trim() || defaultLimit,
        obbligatorioNorma: false,
        motivazione: (cp.motivazione || '').trim() || 'Punto aggiuntivo motivato dal professionista.',
        fonteNormativaTecnica:
          (cp.fonteNormativaTecnica || '').trim() || 'Valutazione specifica del tecnico / GIDI',
        stato: 'programmato',
        noteTecnico: (cp.noteTecnico || '').trim(),
        isCustomTecnico: true
      });
    });
  }

  // --------------------------------------------------------------------------
  // 6. PIOMBO (Pb) A PRIMO GETTO / RDT (D.Lgs. 18/2023 & ISTISAN 22/32) — SEPARATO
  //    (Nessuna formula arbitraria legata al numero di impianti ACS)
  // --------------------------------------------------------------------------
  let puntiPiomboConsigliati = 0;
  let motivazionePiombo = 'Nessun indizio di tubazioni in piombo: campionamento Pb non attivato automaticamente.';
  if (inputs.includiPiomboDls18) {
    puntiPiomboConsigliati = 2;
    motivazionePiombo =
      'Presenza/sospetto Piombo o edificio ante 1970: indicati 2 punti raccomandati indicativi (1 consegna acquedotto + 1 terminale potabile a uso umano a primo getto/RDT, limite 10 µg/L). Il numero definitivo di punti Pb deve essere definito dal tecnico/GIDI nel PSA o piano di autocontrollo (D.Lgs. 18/2023 e ISTISAN 22/32 non fissano una formula automatica rigida).';
    vociCalcolo.push({
      id: 'calc-pb-dls18',
      categoria: 'PIOMBO',
      categoriaPiano: 'raccomandato',
      titolo: 'Monitoraggio chimico Piombo (Pb) — Separato da Legionella (indicativo)',
      formula: '2 punti indicativi (consegna + terminale potabile a primo getto/RDT; numero definitivo a cura del tecnico/GIDI)',
      punti: puntiPiomboConsigliati,
      riferimentoNormativo: 'D.Lgs. 18/2023 (All. I Parte B, All. VIII) · ISTISAN 22/32',
      obbligatorio: false
    });
  }

  // --------------------------------------------------------------------------
  // 7. APPLICAZIONE OVERRIDE TECNICI (ESCLUSIONI MOTIVATE + NOTE) & STATO ESECUZIONE
  //    Distingue nettamente PIANO PROGRAMMATO vs CAMPIONI REALMENTE PRELEVATI
  // --------------------------------------------------------------------------
  const overrides = inputs.overridePuntiTecnico || {};
  const legRows = data.legionellaRows || [];
  const normalizeLabel = (s: string) => s.trim().toLowerCase();

  const puntiConsigliati: RecommendedSamplingPoint[] = rawPoints.map((pt) => {
    const ov = overrides[pt.id];
    const mergedNote = ov?.noteTecnico !== undefined ? ov.noteTecnico.trim() : pt.noteTecnico;

    const exclusionReason = (ov?.motivoEsclusione || '').trim();
    if (ov?.escluso && exclusionReason.length > 0) {
      return {
        ...pt,
        stato: 'escluso' as SamplingPointStatus,
        motivoEsclusione: exclusionReason,
        noteTecnico: mergedNote
      };
    }

    const matchedRow = legRows.find(
      (r) =>
        (r.planPointId && r.planPointId === pt.id) ||
        (r.puntoPrelievo &&
          (normalizeLabel(r.puntoPrelievo) === normalizeLabel(pt.etichettaPunto) ||
            normalizeLabel(r.puntoPrelievo) === normalizeLabel(pt.ubicazione)))
    );

    const stato: SamplingPointStatus =
      matchedRow && isLegionellaRowExecuted(matchedRow) ? 'eseguito' : 'programmato';

    return {
      ...pt,
      stato,
      motivoEsclusione: undefined,
      noteTecnico: mergedNote
    };
  });

  const activePoints = puntiConsigliati.filter((p) => p.stato !== 'escluso');
  const activeCustomCount = activePoints.filter((p) => p.categoriaPiano === 'aggiuntivo').length;
  if (activeCustomCount > 0) {
    vociCalcolo.push({
      id: 'calc-tecnico-aggiuntivi',
      categoria: 'CRITICITA',
      categoriaPiano: 'aggiuntivo',
      titolo: `Campioni aggiuntivi individuati dal tecnico (${activeCustomCount} attivi)`,
      formula: `+${activeCustomCount} punto/i aggiunto/i con motivazione professionale specifica`,
      punti: activeCustomCount,
      riferimentoNormativo: 'Valutazione specifica del tecnico / GIDI',
      obbligatorio: false
    });
  }

  // --------------------------------------------------------------------------
  // 8. TOTALI PER CATEGORIA (MINIMO / RACCOMANDATO / AGGIUNTIVO), RUOLI & ESECUZIONE
  // --------------------------------------------------------------------------
  const totaleMinimoFonteTeorico = puntiConsigliati.filter((p) => p.categoriaPiano === 'minimo').length;
  const totaleMinimoNormativo = activePoints.filter((p) => p.categoriaPiano === 'minimo').length;
  const totaleRaccomandatoAggiuntivo = activePoints.filter((p) => p.categoriaPiano === 'raccomandato').length;
  const totaleAggiuntiviTecnico = activeCustomCount;
  const totaleEsclusi = puntiConsigliati.filter((p) => p.stato === 'escluso').length;
  const totalePianificatiAttivi = activePoints.length;
  const totaleConsigliato = totalePianificatiAttivi;

  const totalePuntiMinimiImpianto = activePoints.filter((p) => p.ruoloPunto === 'minimo_impianto').length;
  const totalePuntiSentinella = activePoints.filter((p) => p.ruoloPunto === 'sentinella').length;

  const minimoNormativoAcs = activePoints.filter((p) => p.categoria === 'ACS' && p.categoriaPiano === 'minimo').length;
  const totaleAcs = activePoints.filter((p) => p.categoria === 'ACS').length;
  const estensioniDimensioneAcs = Math.max(0, totaleAcs - minimoNormativoAcs);

  const minimoNormativoAfs = activePoints.filter((p) => p.categoria === 'AFS' && p.categoriaPiano === 'minimo').length;
  const totaleAfs = activePoints.filter((p) => p.categoria === 'AFS').length;
  const estensioniDimensioneAfs = Math.max(0, totaleAfs - minimoNormativoAfs);

  const totaleImpiantiSpeciali = activePoints.filter((p) => p.categoria === 'IMPIANTI_SPECIALI').length;
  const totaleCriticitaRilievi = activePoints.filter((p) => p.categoria === 'CRITICITA').length;

  if (totaleMinimoNormativo < totaleMinimoFonteTeorico) {
    const excludedMinCount = totaleMinimoFonteTeorico - totaleMinimoNormativo;
    avvertenzeNormative.push(
      `Attenzione — Esclusione su punti minimi: il tecnico ha escluso ${excludedMinCount} punto/i della categoria "Minimo da fonte". Verificare che ogni esclusione sia adeguatamente motivata nel documento tecnico (es. punto non esistente o non pertinente alla reale configurazione).`
    );
  }

  const impiantiAssenti =
    inputs.numeroImpiantiAcs === 0 &&
    inputs.numeroImpiantiAfs === 0 &&
    inputs.numeroTorriEvaporative === 0 &&
    inputs.numeroUtaAcqua === 0 &&
    inputs.numeroVascheIdromassaggio === 0 &&
    inputs.numeroRiunitiPiscineFontane === 0;

  if (impiantiAssenti && !derived.configurazioneIncompleta) {
    avvertenzeNormative.push(
      'Nessun impianto idrico o speciale a rischio configurato/presente: il piano automatico prevede 0 punti di campionamento.'
    );
  }

  // Determine frequency according to LG 2015
  const lotPrev = calculateLotPrevalence(
    legRows,
    tabellaApplicata,
    data.structure?.classePriorita,
    t,
    {
      presenzaCasi: resolveCasesPresence(data),
      confermaRisultato: resolveConfirmationState(data),
      repartiCriticiPartoAcqua: data.structure?.repartiCriticiPartoAcqua,
      metodoLoDUfcL: data.structure?.legionellaMetodoLoDUfcL,
      isSanitaria: isSanitarioOrPrioritario
    }
  );

  let frequenzaMonitoraggio = 'Annuale (o pre-riapertura stagionale)';
  let motivazioneFrequenza = 'Struttura non sanitaria a funzionamento ordinario (LG 2015 Cap. 3.1 / 3.2: almeno annuale).';

  if (impiantiAssenti) {
    frequenzaMonitoraggio = derived.configurazioneIncompleta
      ? 'Da definire (configurazione incompleta)'
      : 'Non applicabile (impianti assenti)';
    motivazioneFrequenza = derived.configurazioneIncompleta
      ? 'Completare la configurazione degli impianti in Sezione 3 per determinare la frequenza di monitoraggio.'
      : 'Nessun impianto idrico o speciale a rischio presente nella configurazione corrente.';
  } else if (lotPrev.sogliaSuperata || lotPrev.positiviConta > 0) {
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
    motivazioneFrequenza = 'Esercizio stagionale: campionamento previsto prima della riapertura dopo periodo di chiusura.';
  }

  // Distinzione esplicita: righe in tabella 8.8 vs campioni REALMENTE prelevati/refertati
  const puntiInseritiSez88 = legRows.filter((r) => (r.puntoPrelievo || '').trim() !== '').length;
  const campioniRealmentePrelevati = legRows.filter(isLegionellaRowExecuted).length;
  const campioniConReferto = legRows.filter(
    (r) => (r.puntoPrelievo || '').trim() !== '' && (r.valoreRilevato || '').trim() !== ''
  ).length;
  const puntiPianoEseguiti = activePoints.filter((p) => p.stato === 'eseguito').length;
  const puntiPianoProgrammati = activePoints.filter((p) => p.stato === 'programmato').length;
  const puntiPiomboInseritiSez88 = (data.leadRows || []).filter((r) => (r.puntoPrelievo || '').trim() !== '').length;

  const coperturaPercentuale =
    totalePianificatiAttivi > 0
      ? Math.min(100, Math.round((puntiInseritiSez88 / totalePianificatiAttivi) * 100))
      : impiantiAssenti && !derived.configurazioneIncompleta
      ? 100
      : 0;

  const coperturaEseguitiPercentuale =
    totalePianificatiAttivi > 0
      ? Math.min(100, Math.round((campioniRealmentePrelevati / totalePianificatiAttivi) * 100))
      : 0;

  if (lotPrev.sogliaSuperata) {
    avvertenzeNormative.push(
      `Attenzione — Prevalenza lotto superata in Sez. 8.8 (${lotPrev.percentualePositivi}%): ai sensi delle LG 2015, in caso di contaminazione diffusa è necessario ampliare/intensificare il campionamento nella verifica successiva.`
    );
  }

  const riepilogoRapido = buildSamplingQuickSummary(
    activePoints,
    inputs,
    puntiPiomboConsigliati,
    criticalLimit
  );

  return {
    effectiveInputs: inputs,
    configurazioneIncompleta: derived.configurazioneIncompleta,
    campiConfigurazioneIncompleti: derived.campiConfigurazioneIncompleti,
    impiantiAssenti,
    minimoNormativoAcs,
    estensioniDimensioneAcs,
    totaleAcs,
    minimoNormativoAfs,
    estensioniDimensioneAfs,
    totaleAfs,
    totaleImpiantiSpeciali,
    totaleCriticitaRilievi,
    totaleMinimoNormativo,
    totaleMinimoFonteTeorico,
    totaleRaccomandatoAggiuntivo,
    totaleAggiuntiviTecnico,
    totaleEsclusi,
    totaleConsigliato,
    totalePianificatiAttivi,
    totalePuntiMinimiImpianto,
    totalePuntiSentinella,
    puntiPiomboConsigliati,
    motivazionePiombo,
    tabellaApplicata,
    frequenzaMonitoraggio,
    motivazioneFrequenza,
    puntiInseritiSez88,
    campioniRealmentePrelevati,
    campioniConReferto,
    puntiPianoEseguiti,
    puntiPianoProgrammati,
    puntiPiomboInseritiSez88,
    coperturaPercentuale,
    coperturaEseguitiPercentuale,
    scostamentoMinimo: puntiInseritiSez88 - totaleMinimoNormativo,
    scostamentoConsigliato: puntiInseritiSez88 - totalePianificatiAttivi,
    vociCalcolo,
    puntiConsigliati,
    avvertenzeNormative,
    riepilogoRapido
  };
}

export function syncRecommendedPointsToSection88(
  data: VracuChecklistData,
  plan: SamplingPointsPlan,
  mode: 'append_missing' | 'replace_empty' = 'append_missing',
  scope: 'all_active' | 'minimo_only' = 'all_active'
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
  const existingPlanIds = new Set(filledRows.map((r) => r.planPointId).filter((id): id is string => Boolean(id)));
  let addedLegionellaCount = 0;

  const eligiblePoints = plan.puntiConsigliati.filter((pt) => {
    if (pt.stato === 'escluso') return false;
    if (scope === 'minimo_only' && pt.categoriaPiano !== 'minimo') return false;
    return true;
  });

  for (const pt of eligiblePoints) {
    if (existingPlanIds.has(pt.id) || existingNames.has(normalizeLabel(pt.etichettaPunto))) {
      continue;
    }

    const newRow: LegionellaSamplingRow = {
      id: `leg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}-${pt.codice}`,
      planPointId: pt.id,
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
    existingPlanIds.add(pt.id);
    addedLegionellaCount++;
  }

  // Optionally sync Piombo points if recommended and not already present
  const existingLeadRows = (data.leadRows || []).map((r) => ({ ...r }));
  const filledLead = existingLeadRows.filter((r) => (r.puntoPrelievo || '').trim() !== '');
  const workingLead: LeadSamplingRow[] = mode === 'replace_empty' ? [...filledLead] : [...existingLeadRows];
  let addedLeadCount = 0;

  if (scope === 'all_active' && plan.puntiPiomboConsigliati > 0) {
    const leadTemplates = [
      'Centrale Idrica - Punto di consegna acquedotto (primo getto)',
      'Terminale potabile distale - Rubinetto acqua fredda (primo getto/RDT dopo ristagno)'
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
        hasHighSeverityNo = true;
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
      bioImpacts.push(`TMV critico (${dev.ubicazione}): ${dev.anomalie.join('; ')}`);
    } else if (dev.esito === 'ATTENZIONE') {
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

  // Regola ISTISAN 22/32: nessun incremento numerico automatico su P o G da check-list TMV
  const deltaProbPoints = 0;
  bumpGravityToFive = false;

  let rischioTmvLivello: TmvRiskLevel = 'BASSO';
  let rischioTmvLabel = 'Rischio TMV Basso (Manutenzione Conforme)';
  if (criticalDevices > 0 || noCount >= 3 || (hasHighSeverityNo && noCount >= 2)) {
    rischioTmvLivello = 'ALTO';
    rischioTmvLabel = `Rischio TMV Alto (${noCount} voci NO · ${criticalDevices} dispositivi critici)`;
  } else if (noCount > 0 || attentionDevices > 0) {
    rischioTmvLivello = 'MEDIO';
    rischioTmvLabel = `Rischio TMV Medio (${noCount} voci NO · ${attentionDevices} in attenzione)`;
  } else if (siCount === 0 && naCount === 0 && conformingDevices === 0) {
    rischioTmvLivello = 'NON_VERIFICATO';
    rischioTmvLabel = 'Verifica TMV parziale (voci ancora non verificate)';
  }

  const suggestedThreeStageP0 =
    rischioTmvLivello === 'ALTO'
      ? 5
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
      ? `Manutenzione TMV conforme (${siCount}/${checklistDefs.length} check Sì, ${conformingDevices} dispositivi regolari): nessuna non conformità TMV rilevata.`
      : rischioTmvLivello === 'NON_VERIFICATO'
      ? `TMV presenti in struttura: completare le ${unverifiedCount} verifiche ancora in "Non verificato" prima di attribuire o rivalutare P e G sui terminali.`
      : `Evidenze TMV critiche (${noCount} voci NO, ${criticalDevices} dispositivi critici): aggiornare le evidenze e rivalutare manualmente P e G dell'evento Terminali / TMV (Nodo 5).`;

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
  const existingNodes = (Array.isArray(data.threeStageRiskNodes) ? data.threeStageRiskNodes : [])
    .filter((n) => !n.isExample)
    .map((raw) => ({ ...raw }));

  const cleanTag = (text: string): string => {
    const idx = text.indexOf('[Correlazione TMV:');
    return idx >= 0 ? text.substring(0, idx).trim() : text.trim();
  };

  // Individua un eventuale nodo Terminali/TMV già censito; in assenza, crea SOLO il singolo nodo TMV
  // senza punteggi precompilati (non genera mai i 6 nodi predefiniti).
  let targetIndex = existingNodes.findIndex(
    (n) =>
      n.nodoId === 'nodo-5' ||
      `${n.sistemaInteressato || ''} ${n.componente || ''} ${n.nomeNodo || ''}`
        .toLowerCase()
        .includes('tmv')
  );

  if (targetIndex < 0) {
    const tmvNode = createEmptyThreeStageNode('nodo-5');
    tmvNode.sistemaInteressato = 'Terminali di Erogazione e Valvole TMV';
    tmvNode.componente = 'Valvole miscelatrici termostatiche (TMV) e terminali';
    tmvNode.nomeNodo = 'Terminali di Erogazione e Valvole TMV';
    existingNodes.push(tmvNode);
    targetIndex = existingNodes.length - 1;
  }

  return existingNodes.map((node, idx) => {
    if (idx !== targetIndex) {
      return recalculateThreeStageNode(node);
    }

    const baseHazard = cleanTag(node.eventoPericoloso || node.descrizionePericolo || '');
    const baseControl = cleanTag(node.misuraControllo || '');
    const baseAction = cleanTag(node.azioneMiglioramento || '');
    const baseEvidence = cleanTag(node.evidenzaStrumentaleMisura || '');

    let updatedHazard = baseHazard;
    let updatedControl = baseControl;
    let updatedAction = baseAction;
    let updatedInstrEvidence = baseEvidence;
    let updatedJudgment = node.giudizioEfficaciaMisura || 'NON_VERIFICATA';
    let updatedJudgmentReason = node.motivazioneGiudizioMisura || '';

    // Regola ISTISAN 22/32: non applica abbattimenti automatici né sostituisce P/G del tecnico;
    // trasferisce esclusivamente evidenze documentali/strumentali TMV raccolte in Sez. 8-ter.
    if (tmvEval.rischioTmvLivello === 'ALTO' || tmvEval.rischioTmvLivello === 'MEDIO') {
      const critLabel = [
        ...tmvEval.noCodes,
        ...tmvEval.deviceEvaluations.filter((d) => d.esito === 'CRITICO').map((d) => d.ubicazione)
      ]
        .slice(0, 4)
        .join(', ');
      updatedHazard = `${baseHazard} [Correlazione TMV: ${tmvEval.rischioTmvLivello}${critLabel ? ' — ' + critLabel : ''}]`.trim();
      updatedControl = `${baseControl} [Correlazione TMV: riscontrate criticità su valvole miscelatrici/TMV]`.trim();
      updatedInstrEvidence = [
        baseEvidence,
        `Audit Sez. 8-ter TMV: ${tmvEval.noCount} anomalie checklist, ${tmvEval.criticalDevices} dispositivi critici.`
      ]
        .filter(Boolean)
        .join(' ');
      updatedJudgment = tmvEval.rischioTmvLivello === 'ALTO' ? 'INEFFICACE' : 'PARZIALMENTE_EFFICACE';
      updatedJudgmentReason = `Esito Sez. 8-ter TMV (${tmvEval.rischioTmvLabel}): necessaria verifica/rivalutazione motivata di P e G da parte del tecnico.`;
      updatedAction = `${baseAction} [Correlazione TMV: taratura 38-43 °C, pulizia filtri, test fail-safe e tratto a valle <= 2 m]`.trim();
    } else if (tmvEval.rischioTmvLivello === 'BASSO') {
      updatedHazard = `${baseHazard} [Correlazione TMV: conforme (${tmvEval.siCount}/${tmvEval.totalChecklistItems} check)]`.trim();
      updatedControl = `${baseControl} [Correlazione TMV: manutenzione/taratura verificata]`.trim();
      updatedInstrEvidence = [
        baseEvidence,
        `Audit Sez. 8-ter TMV: ${tmvEval.siCount}/${tmvEval.totalChecklistItems} check regolari, ${tmvEval.conformingDevices} dispositivi conformi.`
      ]
        .filter(Boolean)
        .join(' ');
    }

    return recalculateThreeStageNode({
      ...node,
      eventoPericoloso: updatedHazard,
      descrizionePericolo: updatedHazard,
      misuraControllo: updatedControl,
      evidenzaStrumentaleMisura: updatedInstrEvidence,
      giudizioEfficaciaMisura: updatedJudgment,
      motivazioneGiudizioMisura: updatedJudgmentReason,
      azioneMiglioramento: updatedAction
    });
  });
}

// ============================================================================
// CLASSIFICAZIONE STRUTTURE PRIORITARIE — ALLEGATO VIII
// D.Lgs. 18/2023 come modificato dal D.Lgs. 102/2025
// ============================================================================

export function normalizePriorityClass(
  raw?: string | null
): NormativePriorityClass | InternalNonPriorityClass | '' {
  if (!raw) return '';
  const trimmed = raw.trim().toUpperCase();
  if (
    trimmed === 'CLASSE_A' ||
    trimmed === 'CLASSE_B' ||
    trimmed === 'CLASSE_C' ||
    trimmed === 'CLASSE_D' ||
    trimmed === 'NON_PRIORITARIO' ||
    trimmed === 'NON_CLASSIFICATO'
  ) {
    return trimmed;
  }
  if (trimmed === 'CLASSE_E') {
    return 'NON_CLASSIFICATO';
  }
  return '';
}

export function migrateLegacyStructureData(
  structure?: (Partial<Omit<StructureIdentification, 'classePriorita'>> & {
    classePriorita?: PriorityClass | string | null;
  }) | null
): StructureIdentification {
  const s = (structure || {}) as Partial<Omit<StructureIdentification, 'classePriorita'>> & {
    classePriorita?: string | null;
  };
  const rawClass = (s.classePriorita || '').trim().toUpperCase();
  const isLegacyClasseE = rawClass === 'CLASSE_E';
  const normalizedClass = normalizePriorityClass(rawClass);
  const storico = s.classePrioritaStorica || (isLegacyClasseE ? 'CLASSE_E' : '');

  return {
    tipologia: s.tipologia || '',
    tipologiaAltro: s.tipologiaAltro || '',
    classePriorita: normalizedClass,
    sottotipoPrioritario: s.sottotipoPrioritario || '',
    classePrioritaProposta: s.classePrioritaProposta || '',
    classePrioritaConfermata: isLegacyClasseE ? false : Boolean(s.classePrioritaConfermata),
    classePrioritaMotivazione:
      s.classePrioritaMotivazione ||
      (isLegacyClasseE
        ? 'Valore storico CLASSE_E migrato automaticamente allo stato interno NON_CLASSIFICATO (la Classe E non è prevista dall\'Allegato VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025).'
        : ''),
    classePrioritaDataVerifica: s.classePrioritaDataVerifica || '',
    classePrioritaStorica: storico,
    penitenziarioDerogaClasseD: Boolean(s.penitenziarioDerogaClasseD),
    tabellaRiferimento: s.tabellaRiferimento || 'TABELLA_6',
    repartiCriticiPartoAcqua: s.repartiCriticiPartoAcqua || 'NON_VERIFICATO',
    legionellaCasiSegnalati: s.legionellaCasiSegnalati || 'NON_VERIFICATO',
    legionellaConfermaEsito: s.legionellaConfermaEsito || 'NON_SPECIFICATO',
    legionellaMetodoLoDUfcL: s.legionellaMetodoLoDUfcL ?? null,
    remfa: s.remfa || {
      conformitaDm174: 'NON_VERIFICATO',
      tipoBiocida: '',
      archiviazione5Anni: 'NON_VERIFICATO',
      noteReMaF: ''
    },
    localiSanitariInImmobile: s.localiSanitariInImmobile || 'NON_VERIFICATO',
    localiSanitariQuali: s.localiSanitariQuali || '',
    confineFisicoRete: s.confineFisicoRete || '',
    periodoEsercizio: s.periodoEsercizio || 'NON_VERIFICATO',
    stagionaleDa: s.stagionaleDa || '',
    stagionaleA: s.stagionaleA || '',
    valutazioneEffettuata: s.valutazioneEffettuata || 'NON_VERIFICATO',
    dataUltimoDVRL: s.dataUltimoDVRL || '',
    pianoGestione: s.pianoGestione || 'NON_VERIFICATO',
    campionamentiEffettuati: s.campionamentiEffettuati || 'NON_VERIFICATO',
    registroIgiene: s.registroIgiene || 'NON_VERIFICATO',
    localiPrioritari: s.localiPrioritari || 'NON_VERIFICATO',
    localiPrioritariQuali: s.localiPrioritariQuali || '',
    utenzaFragile: s.utenzaFragile || 'NON_VERIFICATO',
    utenzaFragileQuale: s.utenzaFragileQuale || '',
    sistemaDisinfezione: s.sistemaDisinfezione || 'NON_VERIFICATO',
    schedaSicurezzaDisponibile: s.schedaSicurezzaDisponibile || 'NON_VERIFICATO',
    dosaggioDisinfezione: s.dosaggioDisinfezione || 'NON_VERIFICATO',
    controlloAutomaticoDisinfezione: s.controlloAutomaticoDisinfezione || 'NON_VERIFICATO'
  };
}

export function proposePriorityClassForStructure(
  structure: Partial<StructureIdentification>
): {
  classeProposta: NormativePriorityClass | 'NON_PRIORITARIO' | '';
  sottotipoSuggerito: PriorityStructureSubtype;
  tipologiaSuggeritaLabel: string;
  motivazioneAutomatica: string;
  riferimentoNormativo: string;
  condizioniParticolari: string[];
} {
  const subtypeId = structure.sottotipoPrioritario || '';
  if (subtypeId) {
    const def = PRIORITY_STRUCTURE_SUBTYPES.find((item) => item.id === subtypeId);
    if (def) {
      return {
        classeProposta: def.classeProposta,
        sottotipoSuggerito: def.id,
        tipologiaSuggeritaLabel: def.label,
        motivazioneAutomatica: def.noteClassificazione,
        riferimentoNormativo: def.riferimentoNormativo,
        condizioniParticolari: def.condizioniParticolari ? [def.condizioniParticolari] : []
      };
    }
  }

  // Fallback guidato solo dalla macro-tipologia (MAI in base ai soli posti letto)
  switch (structure.tipologia) {
    case 'nosocomiale': {
      const hasInpatientIndicators =
        structure.repartiCriticiPartoAcqua === 'SI' || structure.utenzaFragile === 'SI';
      if (hasInpatientIndicators) {
        return {
          classeProposta: 'CLASSE_A',
          sottotipoSuggerito: 'sanitaria_con_ricovero',
          tipologiaSuggeritaLabel:
            'Struttura sanitaria/socio-sanitaria (verificare regime di ricovero vs assenza di ricovero)',
          motivazioneAutomatica:
            'Proposta Classe A per indicatori di degenza/utenza fragile: confermare se la struttura opera in regime di ricovero (Classe A) o senza regime di ricovero (Classe B).',
          riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classi A e B',
          condizioniParticolari: []
        };
      }
      return {
        classeProposta: 'CLASSE_B',
        sottotipoSuggerito: 'sanitaria_senza_ricovero',
        tipologiaSuggeritaLabel:
          'Struttura sanitaria/socio-sanitaria (selezionare se con o senza regime di ricovero)',
        motivazioneAutomatica:
          'Proposta Classe B in attesa di conferma: se la struttura prevede regime di ricovero deve essere classificata in Classe A; se senza ricovero rientra in Classe B.',
        riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classi A e B',
        condizioniParticolari: []
      };
    }
    case 'recettivo':
      return {
        classeProposta: 'CLASSE_C',
        sottotipoSuggerito: 'ricettiva_alberghiera',
        tipologiaSuggeritaLabel: 'Struttura ricettiva alberghiera / campeggio (Allegato VIII Classe C)',
        motivazioneAutomatica:
          'Le strutture ricettive alberghiere e i campeggi rientrano in Classe C ai sensi dell\'Allegato VIII, indipendentemente dal numero di posti letto.',
        riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
        condizioniParticolari: []
      };
    case 'termale':
      return {
        classeProposta: 'CLASSE_D',
        sottotipoSuggerito: 'centro_benessere_spa',
        tipologiaSuggeritaLabel: 'Centro benessere / SPA / struttura termale (verificare eventuale inquadramento sanitario A/B)',
        motivazioneAutomatica:
          'Centri benessere, SPA e wellness rientrano in Classe D. Se la struttura eroga prestazioni sanitarie in regime ambulatoriale o di ricovero, verificare l\'inquadramento in Classe B o Classe A.',
        riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe D (o A/B se sanitaria)',
        condizioniParticolari: []
      };
    case 'collettivo':
      return {
        classeProposta: 'CLASSE_D',
        sottotipoSuggerito: 'altra_collettiva',
        tipologiaSuggeritaLabel: 'Edificio ad uso collettivo (selezionare la categoria specifica Allegato VIII)',
        motivazioneAutomatica:
          'Selezionare la sottocategoria specifica: istituti penitenziari, navi, stazioni, aeroporti, ristorazione e mense rientrano in Classe C; caserme, istruzione con sport, palestre, benessere/SPA e altre collettive rientrano in Classe D.',
        riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classi C / D',
        condizioniParticolari: []
      };
    case 'industriale':
      return {
        classeProposta: 'NON_PRIORITARIO',
        sottotipoSuggerito: 'non_prioritario',
        tipologiaSuggeritaLabel: 'Edificio / sito industriale (non prioritario salvo presenza mensa aziendale o locali collettivi)',
        motivazioneAutomatica:
          'Gli stabilimenti industriali in quanto tali non rientrano tra gli edifici prioritari A–D dell\'Allegato VIII, salvo presenza di mensa aziendale (Classe C) o locali ad uso collettivo.',
        riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025 — Fuori campo Allegato VIII (stato interno)',
        condizioniParticolari: []
      };
    default:
      return {
        classeProposta: '',
        sottotipoSuggerito: '',
        tipologiaSuggeritaLabel: structure.tipologiaAltro || 'Tipologia da specificare',
        motivazioneAutomatica:
          'Selezionare la tipologia specifica dell\'edificio ai sensi dell\'Allegato VIII per ottenere la proposta normativa e verificare obblighi e raccomandazioni.',
        riferimentoNormativo: 'D.Lgs. 18/2023 come modificato dal D.Lgs. 102/2025, Allegato VIII',
        condizioniParticolari: []
      };
  }
}

export function evaluateStructurePriorityClassification(
  data: VracuChecklistData
): PriorityClassificationSummary {
  const s = data?.structure || ({} as StructureIdentification);
  const rawClass = (s.classePriorita || '').trim().toUpperCase();
  const migrataDaStoricoClasseE =
    rawClass === 'CLASSE_E' || s.classePrioritaStorica === 'CLASSE_E';
  const classeNormativa = normalizePriorityClass(s.classePriorita);
  const proposal = proposePriorityClassForStructure(s);

  const subtypeId = s.sottotipoPrioritario || '';
  const subtypeDef = subtypeId
    ? PRIORITY_STRUCTURE_SUBTYPES.find((item) => item.id === subtypeId)
    : undefined;

  const macroLabels: Record<string, string> = {
    nosocomiale: 'Sanitaria / Socio-sanitaria / Nosocomiale',
    recettivo: 'Ricettiva / Turistica',
    collettivo: 'Edificio / Struttura ad uso collettivo',
    termale: 'Termale / Benessere / SPA',
    industriale: 'Industriale',
    altro: s.tipologiaAltro ? `Altro (${s.tipologiaAltro})` : 'Altro'
  };

  const tipologiaStrutturaLabel =
    subtypeDef?.label ||
    macroLabels[s.tipologia || ''] ||
    'Tipologia non ancora specificata';

  const classDef = PRIORITY_CLASSES_ALLEGATO_VIII.find((c) => c.id === classeNormativa);
  const internalDef = INTERNAL_NON_PRIORITY_CLASS_DEFS.find((c) => c.id === classeNormativa);

  const classeLabel =
    classDef?.title ||
    internalDef?.title ||
    'Da classificare (selezionare Classe A–D Allegato VIII o stato interno Non prioritario)';

  const proposalClassDef = PRIORITY_CLASSES_ALLEGATO_VIII.find(
    (c) => c.id === proposal.classeProposta
  );
  const proposalInternalDef = INTERNAL_NON_PRIORITY_CLASS_DEFS.find(
    (c) => c.id === proposal.classeProposta
  );
  const classePropostaLabel =
    proposalClassDef?.title || proposalInternalDef?.title || 'Nessuna proposta automatica';

  const isPrioritariaAllegatoVIII =
    classeNormativa === 'CLASSE_A' ||
    classeNormativa === 'CLASSE_B' ||
    classeNormativa === 'CLASSE_C' ||
    classeNormativa === 'CLASSE_D';

  const isPenitentiary =
    subtypeId === 'istituto_penitenziario' ||
    Boolean(s.penitenziarioDerogaClasseD);
  const penitenziarioDerogaClasseD = Boolean(isPenitentiary && s.penitenziarioDerogaClasseD && classeNormativa === 'CLASSE_C');

  let obblighiApplicabili: string[] = [];
  let raccomandazioni: string[] = [];
  let riferimentoNormativo =
    'D.Lgs. 18/2023 come modificato dal D.Lgs. 102/2025, Allegato VIII';
  const condizioniParticolari: string[] = [];

  if (classDef) {
    obblighiApplicabili = [...classDef.obblighiApplicabili];
    raccomandazioni = [...classDef.raccomandazioni];
    riferimentoNormativo = classDef.riferimentoNormativo;
  } else if (classeNormativa === 'NON_PRIORITARIO') {
    obblighiApplicabili = [
      'Edificio non ricadente nelle classi prioritarie A–D dell\'Allegato VIII: non si applicano gli obblighi specifici di classe A–D, fermo restando il rispetto dei requisiti generali di qualità dell\'acqua al punto di consegna / conformità (D.Lgs. 18/2023) e gli obblighi di sicurezza sul lavoro (D.Lgs. 81/2008) ove pertinenti.'
    ];
    raccomandazioni = [
      'Valutazione tecnica periodica dello stato manutentivo dell\'impianto idrico interno e registrazione degli interventi in coerenza con la valutazione del rischio del professionista.'
    ];
    riferimentoNormativo =
      'D.Lgs. 18/2023 mod. D.Lgs. 102/2025 — Fuori campo Allegato VIII (stato interno NON_PRIORITARIO)';
  } else if (classeNormativa === 'NON_CLASSIFICATO') {
    obblighiApplicabili = [];
    raccomandazioni = [
      'Completare la verifica tipologica per stabilire se l\'edificio rientra nelle Classi A, B, C o D dell\'Allegato VIII o nello stato interno NON_PRIORITARIO.'
    ];
    riferimentoNormativo =
      'D.Lgs. 18/2023 mod. D.Lgs. 102/2025 — Classificazione interna in attesa di verifica';
  }

  if (isPenitentiary) {
    condizioniParticolari.push(
      'Istituti penitenziari: sono classificati in Classe C. La nota dell\'Allegato VIII contempla la possibilità di applicare almeno le azioni previste per la Classe D quando quelle della Classe C non risultino sostenibili con mezzi appropriati.'
    );
    if (penitenziarioDerogaClasseD) {
      const classeDDef = PRIORITY_CLASSES_ALLEGATO_VIII.find((c) => c.id === 'CLASSE_D')!;
      obblighiApplicabili = [...classeDDef.obblighiApplicabili];
      raccomandazioni = [
        'Piano di autocontrollo degli impianti idrici interni (raccomandazione tecnica; applicate le azioni minime previste per la Classe D ai sensi della nota Allegato VIII per istituti penitenziari in quanto le azioni di Classe C non risultano sostenibili con mezzi appropriati).'
      ];
      condizioniParticolari.push(
        'Applicazione selezionata dal tecnico: mantenuta classificazione normativa in Classe C con adozione delle azioni minime previste per la Classe D (richiede adeguata motivazione tecnica e documentale).'
      );
    }
  } else if (classeNormativa === 'CLASSE_C' && classDef?.condizioniParticolari) {
    condizioniParticolari.push(classDef.condizioniParticolari);
  }

  if (migrataDaStoricoClasseE) {
    condizioniParticolari.push(
      'Compatibilità storico sopralluoghi: il precedente valore "CLASSE_E" non costituisce una classe prevista dall\'Allegato VIII ed è stato migrato automaticamente allo stato interno NON_CLASSIFICATO per verifica del professionista.'
    );
  }

  const classificazioneModificataManualmente = Boolean(
    classeNormativa && proposal.classeProposta && classeNormativa !== proposal.classeProposta
  );

  return {
    classeNormativa,
    classeLabel,
    isPrioritariaAllegatoVIII,
    sottotipoId: subtypeId,
    tipologiaStrutturaLabel,
    classeProposta: proposal.classeProposta,
    classePropostaLabel,
    propostaMotivazioneAutomatica: proposal.motivazioneAutomatica,
    confermataDaTecnico: Boolean(s.classePrioritaConfermata),
    classificazioneModificataManualmente,
    motivazioneRegistrata: s.classePrioritaMotivazione || '',
    obblighiApplicabili,
    raccomandazioni,
    riferimentoNormativo,
    condizioniParticolari,
    gidiRichiesto: isPrioritariaAllegatoVIII,
    penitenziarioDerogaClasseD,
    migrataDaStoricoClasseE,
    classePrioritaStorica: s.classePrioritaStorica || (rawClass === 'CLASSE_E' ? 'CLASSE_E' : ''),
    notaDistinzioneRischio:
      'La Classe di Priorità dell\'edificio (Allegato VIII D.Lgs. 18/2023 e D.Lgs. 102/2025) individua gli obblighi e le raccomandazioni gestionali della struttura, ma NON va confusa né sostituita con il livello di rischio effettivo dell\'impianto (Allegato 12 LG 2015 / matrice ISTISAN 22/32), che resta oggetto di valutazione tecnica del professionista.'
  };
}






import { monitoringFrequency } from './vracu.frequencies';
import { formatFourStateLabel, plantLabel } from './vracu.labels';
import {
  NETWORK_LABELS,
  ZONE_USE_LABELS,
  columnLabel,
  hasPlantSurveyData,
  pointsOfUseText,
  zoneLabel
} from './vracu.plant-survey';
import {
  AlertThresholdsPreferences,
  ControlMeasureEffectiveness,
  CorrectiveActionCatalogItem,
  CrossConsistencyCheckResult,
  CrossConsistencyReport,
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
  LeadSamplingRow,
  LegionellaSamplingRow,
  MaterialBiocideCompatibilityItem,
  NormativePriorityClass,
  PlantPresenceFourState,
  PriorityClass,
  PriorityClassificationSummary,
  PriorityStructureSubtype,
  RecommendedSamplingPoint,
  ReviewTarget,
  RiskEvaluation,
  SamplingCalculationLine,
  SamplingCalculatorConfig,
  SamplingGlobalSummary,
  SamplingPointsPlan,
  SamplingPointStatus,
  SamplingQuickSummaryItem,
  SamplingRegime,
  Section11RowCongruenceResult,
  SelectedCorrectiveAction,
  Sez11MatrixRowDef,
  StructureIdentification,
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
import { surveyEvidenceForComponent, type SurveyEvidence } from './vracu.survey-evidence';
import { fieldPlanCoverage, fieldPointLabel, terminalFindings } from './vracu.field-points';
import {
  CORRECTIVE_ACTIONS_CATALOG,
  DEFAULT_ALERT_THRESHOLDS,
  INTERNAL_NON_PRIORITY_CLASS_DEFS,
  PRIORITY_CLASSES_ALLEGATO_VIII,
  PRIORITY_STRUCTURE_SUBTYPES,
  VRACU_SCHEMA
} from './vracu.constants';
import {
  calculateLeadAssessment,
  classifyBandForReading,
  evaluateLegionellaInternalAlerts,
  evaluateSampleConformity,
  getDefaultLegionellaLimit,
  getInternalLegionellaAlertLimit,
  parseAnalyticalReading,
  parseLegionellaSampleReading,
  parseStrictNumericLiteral,
  parseThresholdConstraintFromLimitString,
  resolveLeadNormativeCriterion
} from './vracu.analytical';
import {
  calculateLotPrevalence,
  evaluateAnalyticalResultsForSurvey,
  evaluateCriticalWardAndWaterBirth,
  evaluateTable11,
  evaluateTable6,
  evaluateTable7,
  evaluateTable8,
  isHealthcareFacility,
  normalizeAnalyticalTableId,
  resolveApplicableAnalyticalTable,
  resolveApplicableAnalyticalTableWithDiagnostics,
  resolveCasesPresence,
  resolveConfirmationState
} from './vracu.analytical-tables';

export type { ParseAnalyticalReadingOptions } from './vracu.analytical';
export type { CalculateLotPrevalenceOptions } from './vracu.analytical-tables';
export type { ParsedLegionellaSampleReading, ParsedAnalyticalReading } from './vracu.types';
export {
  calculateLeadAssessment,
  calculateLotPrevalence,
  classifyBandForReading,
  evaluateAnalyticalResultsForSurvey,
  evaluateCriticalWardAndWaterBirth,
  evaluateLegionellaInternalAlerts,
  evaluateSampleConformity,
  evaluateTable11,
  evaluateTable6,
  evaluateTable7,
  evaluateTable8,
  getDefaultLegionellaLimit,
  getInternalLegionellaAlertLimit,
  isHealthcareFacility,
  normalizeAnalyticalTableId,
  parseAnalyticalReading,
  parseLegionellaSampleReading,
  parseStrictNumericLiteral,
  parseThresholdConstraintFromLimitString,
  resolveApplicableAnalyticalTable,
  resolveApplicableAnalyticalTableWithDiagnostics,
  resolveCasesPresence,
  resolveConfirmationState,
  resolveLeadNormativeCriterion
};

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
  const leadAssessment = calculateLeadAssessment(data.leadRows || [], {
    referenceDate: data.general?.dataSopralluogo
  });
  const leadSamplingExceeded = leadAssessment.campioniSuperamento > 0;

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
  const legionellaRows = (data.legionellaRows || []).filter(
    (r) => (r.puntoPrelievo && r.puntoPrelievo.trim() !== '') || (r.valoreRilevato && r.valoreRilevato.trim() !== '')
  );
  const legionellaExceededCount = legionellaRows.filter((r) => {
    const esito = evaluateSampleConformity(
      r.valoreRilevato || '',
      r.limiteRiferimento || defaultOrdLimit,
      false,
      t,
      { lod: r.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null }
    );
    return esito === 'superamento';
  }).length;
  const multiPlantEval = evaluateAnalyticalResultsForSurvey(data, t);
  const mainAnalytical = multiPlantEval.valutazionePrincipale;
  const hasAnalyticalPositive =
    legionellaExceededCount > 0 ||
    mainAnalytical.numeroCampioniPositivi > 0 ||
    mainAnalytical.numeroCampioniQualitativiPositivi > 0;
  if (hasAnalyticalPositive) {
    const critPtsCount = Math.max(
      legionellaExceededCount,
      mainAnalytical.numeroCampioniPositivi + mainAnalytical.numeroCampioniQualitativiPositivi
    );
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
    criticalPointsChim.push('Materiali a contatto non conformi (D.M. 174/2004 · art. 10 D.Lgs. 18/2023, rischio cessione)');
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
      title: 'Pericolo Chimico e Cessione Materiali (D.Lgs. 18/2023 All. I Parti B e D)',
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

// Motore analitico centralizzato, valutatori Tabelle LG 2015 (6, 7, 8, 11, Reparti critici),
// Piombo (D.Lgs. 18/2023 & D.Lgs. 102/2025) e prevalenza lotto definiti in
// ./vracu.analytical.ts e ./vracu.analytical-tables.ts (riesportati in testa al file).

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

  // Proposta automatica (vracu.istisan-auto.ts): la conferma del tecnico è obbligatoria
  // (ISTISAN 22/32 pag. 66) e decade se i valori confermati vengono modificati.
  const proposta = node.propostaAutomatica;
  const conferma = node.confermaTecnico;
  const scostamentiProposta: string[] = [];
  let statoConfermaProposta: ThreeStageRiskNode['statoConfermaProposta'] = 'NESSUNA_PROPOSTA';
  if (proposta) {
    if (p0 !== proposta.p0) scostamentiProposta.push('P iniziale');
    if (g0 !== proposta.g0) scostamentiProposta.push('G iniziale');
    if (giudizioEfficaciaMisura !== proposta.giudizioEfficaciaMisura) scostamentiProposta.push('Giudizio di efficacia');
    if (pRiv !== proposta.pRiv) scostamentiProposta.push('P rivalutata');
    if (gRiv !== proposta.gRiv) scostamentiProposta.push('G rivalutata');
    const confermaValida =
      !!conferma &&
      !!conferma.confermataIl &&
      conferma.p0 === p0 &&
      conferma.g0 === g0 &&
      conferma.giudizioEfficaciaMisura === giudizioEfficaciaMisura &&
      conferma.pRiv === pRiv &&
      conferma.gRiv === gRiv;
    statoConfermaProposta = confermaValida ? 'CONFERMATA' : 'DA_CONFERMARE';
    if (!confermaValida) {
      missing.push('Conferma del tecnico sui punteggi proposti dai dati raccolti');
    } else if (scostamentiProposta.length > 0 && !(conferma?.motivazioneScostamento || '').trim()) {
      missing.push('Motivazione dello scostamento dalla proposta automatica');
    }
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
    etichettaCompletezza,
    ...(proposta ? { statoConfermaProposta, scostamentiProposta } : {})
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

function parseMeasuredTemperature(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(',', '.').replace(/°\s*c$/i, '').trim();
  if (!cleaned) return null;
  const match = cleaned.match(/^-?\d+(?:\.\d+)?$/);
  if (!match) return null;
  const val = Number.parseFloat(match[0]);
  return Number.isFinite(val) ? val : null;
}

function reviewTarget(sectionId: string, targetId: string, label: string): ReviewTarget {
  return { sectionId, targetId, label };
}

const reviewFr = (code: string) => reviewTarget('sec-5', `fr-${code}`, code);
const reviewSez7 = (code: string) => reviewTarget('sec-7', `sez7-${code}`, `Rilievo ${code}`);

/**
 * Motore automatico di coerenza incrociata pre-consegna (Sezione 11 — Matrice di Congruenza & Diagnostica).
 * Verifica in modo deterministico e trasparente le contraddizioni tra:
 * - Classificazione Allegato VIII (Classe A–D) e designazione referente GIDI (blocco consegna in Classe A)
 * - Misure strumentali di temperatura (Sez. 8.1, 8.6, 8.7) e risposte FR / Sez. 7 (FR.AC.3, FR.AC.6, FR.AC.7, FR.AF.5, B5, B6, B8)
 * - Rami morti / linee a limitato utilizzo censiti in Sez. 8.5 e risposte FR (FR.AC.3, FR.AF.2, FR.AC.4, FR.AF.3)
 * - Presenza impianti dichiarata in Sez. 3 e coerenza con Sez. 5 FR (Torri / UTA)
 * - Contesto sanitario / reparti critici vs Tabella LG 2015 applicata e coerenza campionamenti / piano d'intervento
 *
 * Non altera in alcun modo le formule dell'Allegato 12 LG 2015, la matrice ISTISAN 22/32 o le Tabelle 6/7/8/11.
 */
export function evaluateCrossConsistencyChecks(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): CrossConsistencyReport {
  const t = sanitizeAlertThresholds(thresholds);
  const checks: CrossConsistencyCheckResult[] = [];

  const normClass = normalizePriorityClass(data.structure?.classePriorita);
  const gidiName = (data.general?.gidi?.denominazioneReferente || '').trim();
  const isClassAD =
    normClass === 'CLASSE_A' ||
    normClass === 'CLASSE_B' ||
    normClass === 'CLASSE_C' ||
    normClass === 'CLASSE_D';

  // 1. Governance / GIDI vs Classe Prioritaria (Allegato VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025)
  if (normClass === 'CLASSE_A') {
    if (!gidiName) {
      checks.push({
        id: 'cross-classe-a-gidi',
        code: 'GIDI-PRIORITARIO',
        title: 'Struttura in Classe A senza referente GIDI (Blocco consegna)',
        category: 'Governance / GIDI',
        status: 'BLOCCO',
        blocking: true,
        message:
          'BLOCCO CONSEGNA — Struttura in Classe A (Allegato VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025): manca l’identificazione del referente GIDI in Sezione 1. Compilare il nominativo del GIDI prima della consegna del documento.',
        hint: 'Apri la Sezione 1 e inserisci nominativo, ruolo e recapito del Gestore della Distribuzione Idrica Interna (GIDI).',
        sectionsInvolved: 'Sez. 1 (GIDI) ↔ Sez. 2 (Allegato VIII)',
        matrixComponents: ['Gestione e documentazione'],
        sectionId: 'sec-1',
        targetId: 'sec-1-gidi',
        reviewTargets: [reviewTarget('sec-1', 'cross-gidi-nome', 'Denominazione referente GIDI'), reviewTarget('sec-2', 'field-structure-priorita', 'Classe di priorità')]
      });
    } else {
      checks.push({
        id: 'cross-classe-a-gidi',
        code: 'GIDI-PRIORITARIO',
        title: 'Referente GIDI identificato per struttura in Classe A',
        category: 'Governance / GIDI',
        status: 'CONFORME',
        blocking: false,
        message: `Struttura in Classe A coerente: referente GIDI registrato (${gidiName}).`,
        sectionsInvolved: 'Sez. 1 (GIDI) ↔ Sez. 2 (Allegato VIII)',
        matrixComponents: ['Gestione e documentazione'],
        sectionId: 'sec-1',
        targetId: 'sec-1-gidi'
      });
    }
  } else if (isClassAD) {
    if (!gidiName) {
      checks.push({
        id: 'cross-classe-ad-gidi',
        code: 'GIDI-PRIORITARIO',
        title: `Struttura in ${normClass.replace('CLASSE_', 'Classe ')} senza referente GIDI`,
        category: 'Governance / GIDI',
        status: 'INCOERENZA',
        blocking: false,
        message: `Struttura in ${normClass.replace('CLASSE_', 'Classe ')} (Allegato VIII): l'identificazione del GIDI è prevista per tutte le classi A, B, C e D, ma il nominativo GIDI in Sezione 1 non risulta compilato.`,
        hint: 'Compilare l’identificazione e il ruolo formale del Gestore della Distribuzione Idrica Interna (GIDI) in Sezione 1.',
        sectionsInvolved: 'Sez. 1 (GIDI) ↔ Sez. 2 (Allegato VIII)',
        matrixComponents: ['Gestione e documentazione'],
        sectionId: 'sec-1',
        targetId: 'sec-1-gidi',
        reviewTargets: [reviewTarget('sec-1', 'cross-gidi-nome', 'Denominazione referente GIDI'), reviewTarget('sec-2', 'field-structure-priorita', 'Classe di priorità')]
      });
    } else {
      checks.push({
        id: 'cross-classe-ad-gidi',
        code: 'GIDI-PRIORITARIO',
        title: `Referente GIDI identificato per ${normClass.replace('CLASSE_', 'Classe ')}`,
        category: 'Governance / GIDI',
        status: 'CONFORME',
        blocking: false,
        message: `Referente GIDI registrato (${gidiName}) per struttura in ${normClass.replace('CLASSE_', 'Classe ')}.`,
        sectionsInvolved: 'Sez. 1 (GIDI) ↔ Sez. 2 (Allegato VIII)',
        matrixComponents: ['Gestione e documentazione'],
        sectionId: 'sec-1',
        targetId: 'sec-1-gidi'
      });
    }
  } else {
    checks.push({
      id: 'cross-classe-a-gidi',
      code: 'GIDI-PRIORITARIO',
      title: 'Coerenza Classe Prioritaria Allegato VIII ↔ Referente GIDI',
      category: 'Governance / GIDI',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'Nessuna classe prioritaria A–D selezionata in Sezione 2.',
      sectionsInvolved: 'Sez. 1 (GIDI) ↔ Sez. 2 (Allegato VIII)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-2',
      targetId: 'field-structure-priorita'
    });
  }

  // Raccolta misure strumentali reali di temperatura (Sez. 8.1 erogazione ACS/AFS, Sez. 8.6 ritorno ricircolo, Sez. 8.7 fondo accumulo)
  const acsLow81: string[] = [];
  const afsHigh81: string[] = [];
  const acsTargets81: ReviewTarget[] = [];
  const afsTargets81: ReviewTarget[] = [];
  const acsTargets86: ReviewTarget[] = [];
  let hasAnyAcs81 = false;
  let hasAnyAfs81 = false;

  for (const row of data.temperatureRows || []) {
    const label = (row.puntoControllo || '').trim() || 'Punto Sez. 8.1';
    const valAcs = parseMeasuredTemperature(row.tempAcs);
    if (valAcs !== null) {
      hasAnyAcs81 = true;
      if (valAcs < 50) {
        acsLow81.push(`${label}: ${valAcs.toFixed(1).replace(/\.0$/, '')} °C`);
        acsTargets81.push(reviewTarget('sec-8', `cross-temp-acs-${row.id}`, `8.1 · ACS · ${label}`));
      }
    }
    const valAfs = parseMeasuredTemperature(row.tempAfs);
    if (valAfs !== null) {
      hasAnyAfs81 = true;
      if (valAfs > 20) {
        afsHigh81.push(`${label}: ${valAfs.toFixed(1).replace(/\.0$/, '')} °C`);
        afsTargets81.push(reviewTarget('sec-8', `cross-temp-afs-${row.id}`, `8.1 · AFS · ${label}`));
      }
    }
  }

  const acsLow86: string[] = [];
  let hasAnyAcs86 = false;
  if (!data.ricircoloNonPresente) {
    for (const row of data.ricircoloRows || []) {
      const label = (row.colonnaMontante || '').trim() || 'Colonna Sez. 8.6';
      const valRit = parseMeasuredTemperature(row.tempRitorno);
      if (valRit !== null) {
        hasAnyAcs86 = true;
        if (valRit < 50) {
          acsLow86.push(`${label} (ritorno): ${valRit.toFixed(1).replace(/\.0$/, '')} °C`);
          acsTargets86.push(reviewTarget('sec-8', `cross-ritorno-${row.id}`, `8.6 · Ritorno · ${label}`));
        }
      }
    }
  }

  const allAcsLowPoints = [...acsLow81, ...acsLow86];
  const hasAnyAcsTemp = hasAnyAcs81 || hasAnyAcs86;
  const frAc3 = data.frAnswers?.['FR.AC.3']?.risposta;
  const frAc6 = data.frAnswers?.['FR.AC.6']?.risposta;
  const frAc7 = data.frAnswers?.['FR.AC.7']?.risposta;
  const frAf5 = data.frAnswers?.['FR.AF.5']?.risposta;

  // 2. Temperatura ACS < 50 °C vs FR.AC.3 = "SI" (segnalazione incoerenza termica / assenza rami morti ACS)
  if (allAcsLowPoints.length > 0 && frAc3 === 'SI') {
    checks.push({
      id: 'cross-acs-frac3',
      code: 'COERENZA-ACS-FRAC3',
      title: 'Temperatura ACS < 50 °C con FR.AC.3 = «SÌ» (incoerenza)',
      category: 'Temperature / FR',
      status: 'INCOERENZA',
      blocking: false,
      message: `Incoerenza rilevata: risultano temperature ACS < 50 °C (${allAcsLowPoints.join('; ')}) mentre FR.AC.3 ("Assenza di rami morti ACS", criterio ISTISAN 22/32 per prevenire zone < 50 °C) è impostato su «SÌ». Verificare la presenza di tratti stagnanti/rami morti e l'allineamento con FR.AC.6.`,
      hint: 'Controllare i tratti con T ACS < 50 °C, verificare se FR.AC.3 debba essere rivalutato in Sezione 5 e accertarsi che FR.AC.6 rifletta il rilievo termico.',
      sectionsInvolved: 'Sez. 8.1 / 8.6 (Temperature ACS) ↔ Sez. 5 (FR.AC.3)',
      matrixComponents: ['Temperature', 'Rami morti e linee a limitato utilizzo', 'Rete di ricircolo ACS'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AC.3',
      reviewTargets: [reviewFr('FR.AC.3'), ...acsTargets81, ...acsTargets86]
    });
  } else if (hasAnyAcsTemp && !isUnverifiedState(frAc3)) {
    checks.push({
      id: 'cross-acs-frac3',
      code: 'COERENZA-ACS-FRAC3',
      title: 'Coerenza temperatura ACS (< 50 °C) ↔ FR.AC.3',
      category: 'Temperature / FR',
      status: 'CONFORME',
      blocking: false,
      message:
        allAcsLowPoints.length === 0
          ? 'Tutte le temperature ACS misurate risultano ≥ 50 °C, coerenti con FR.AC.3.'
          : `Temperature ACS < 50 °C coerenti con la segnalazione FR.AC.3 = «${frAc3}».`,
      sectionsInvolved: 'Sez. 8.1 / 8.6 (Temperature ACS) ↔ Sez. 5 (FR.AC.3)',
      matrixComponents: ['Temperature', 'Rami morti e linee a limitato utilizzo'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AC.3'
    });
  } else {
    checks.push({
      id: 'cross-acs-frac3',
      code: 'COERENZA-ACS-FRAC3',
      title: 'Coerenza temperatura ACS (< 50 °C) ↔ FR.AC.3',
      category: 'Temperature / FR',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'In attesa di misure di temperatura ACS (Sez. 8.1/8.6) e risposta FR.AC.3 in Sez. 5.',
      sectionsInvolved: 'Sez. 8.1 / 8.6 (Temperature ACS) ↔ Sez. 5 (FR.AC.3)',
      matrixComponents: ['Temperature', 'Rami morti e linee a limitato utilizzo'],
      sectionId: 'sec-8',
      targetId: 'sec-8-temperature'
    });
  }

  // 3. Temperatura ACS < 50 °C vs FR.AC.6 = "SI" (contraddizione diretta su erogazione ACS > 50 °C -> BLOCCO)
  if (allAcsLowPoints.length > 0 && frAc6 === 'SI') {
    checks.push({
      id: 'cross-acs-frac6',
      code: 'COERENZA-ACS-FRAC6',
      title: 'Temperatura ACS < 50 °C in contraddizione con FR.AC.6 = «SÌ»',
      category: 'Temperature / FR',
      status: 'BLOCCO',
      blocking: true,
      message: `BLOCCO CONSEGNA — Contraddizione diretta: in Sez. 8.1/8.6 sono rilevate temperature ACS < 50 °C (${allAcsLowPoints.join('; ')}), ma FR.AC.6 ("tutte le temperature d'erogazione ACS > 50 °C") è dichiarato «SÌ».`,
      hint: 'Aggiornare FR.AC.6 a «NO» in Sezione 5 con relativa nota tecnica oppure verificare la correttezza delle temperature inserite in Sezione 8.1 / 8.6.',
      sectionsInvolved: 'Sez. 8.1 / 8.6 (Temperature ACS) ↔ Sez. 5 (FR.AC.6)',
      matrixComponents: ['Temperature', 'Rete di ricircolo ACS'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AC.6',
      reviewTargets: [reviewFr('FR.AC.6'), ...acsTargets81, ...acsTargets86]
    });
  } else if (hasAnyAcsTemp && !isUnverifiedState(frAc6)) {
    checks.push({
      id: 'cross-acs-frac6',
      code: 'COERENZA-ACS-FRAC6',
      title: 'Coerenza temperatura ACS (< 50 °C) ↔ FR.AC.6',
      category: 'Temperature / FR',
      status: 'CONFORME',
      blocking: false,
      message:
        allAcsLowPoints.length === 0
          ? 'Tutte le temperature ACS rilevate sono ≥ 50 °C, coerenti con FR.AC.6.'
          : `Temperature ACS < 50 °C correttamente riflesse in FR.AC.6 = «${frAc6}».`,
      sectionsInvolved: 'Sez. 8.1 / 8.6 (Temperature ACS) ↔ Sez. 5 (FR.AC.6)',
      matrixComponents: ['Temperature', 'Rete di ricircolo ACS'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AC.6'
    });
  } else {
    checks.push({
      id: 'cross-acs-frac6',
      code: 'COERENZA-ACS-FRAC6',
      title: 'Coerenza temperatura ACS (< 50 °C) ↔ FR.AC.6',
      category: 'Temperature / FR',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'In attesa di misure ACS in Sez. 8.1/8.6 e risposta FR.AC.6 in Sez. 5.',
      sectionsInvolved: 'Sez. 8.1 / 8.6 (Temperature ACS) ↔ Sez. 5 (FR.AC.6)',
      matrixComponents: ['Temperature', 'Rete di ricircolo ACS'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AC.6'
    });
  }

  // 4. Temperatura ACS < 50 °C vs Sez. 7 B6 / B8 = "SI"
  const b6Ans = data.sez7Answers?.['B6']?.risposta;
  const b8Ans = data.sez7Answers?.['B8']?.risposta;
  const b6Mismatch = acsLow81.length > 0 && b6Ans === 'SI';
  const b8Mismatch = acsLow86.length > 0 && b8Ans === 'SI';
  if (b6Mismatch || b8Mismatch) {
    const parts: string[] = [];
    if (b6Mismatch) parts.push(`Sez. 8.1 (${acsLow81.join(', ')}) vs B6 = «SÌ»`);
    if (b8Mismatch) parts.push(`Sez. 8.6 (${acsLow86.join(', ')}) vs B8 = «SÌ»`);
    checks.push({
      id: 'cross-acs-sez7',
      code: 'COERENZA-ACS-SEZ7',
      title: 'Temperature ACS < 50 °C in contraddizione con Sez. 7 (B6 / B8 = «SÌ»)',
      category: 'Temperature / FR',
      status: 'BLOCCO',
      blocking: true,
      message: `BLOCCO CONSEGNA — Discordanza tra misure strumentali ACS < 50 °C e check-list ispettiva Sez. 7: ${parts.join(' · ')}.`,
      hint: 'Impostare B6 e/o B8 a «NO» in Sezione 7 indicando i punti fuori soglia nel campo Rilievo / Stato di fatto.',
      sectionsInvolved: 'Sez. 8.1 / 8.6 ↔ Sez. 7 (B6, B8)',
      matrixComponents: ['Temperature', 'Rete di ricircolo ACS'],
      sectionId: 'sec-7',
      targetId: b6Mismatch ? 'sez7-B6' : 'sez7-B8',
      reviewTargets: [
        ...(b6Mismatch ? [reviewSez7('B6'), ...acsTargets81] : []),
        ...(b8Mismatch ? [reviewSez7('B8'), ...acsTargets86] : [])
      ]
    });
  } else if (hasAnyAcsTemp && (!isUnverifiedState(b6Ans) || !isUnverifiedState(b8Ans))) {
    checks.push({
      id: 'cross-acs-sez7',
      code: 'COERENZA-ACS-SEZ7',
      title: 'Coerenza misure ACS (8.1/8.6) ↔ Rilievi Sez. 7 (B6 / B8)',
      category: 'Temperature / FR',
      status: 'CONFORME',
      blocking: false,
      message: 'Rilievi ispettivi B6/B8 coerenti con le temperature ACS registrate in Sez. 8.1 e 8.6.',
      sectionsInvolved: 'Sez. 8.1 / 8.6 ↔ Sez. 7 (B6, B8)',
      matrixComponents: ['Temperature', 'Rete di ricircolo ACS'],
      sectionId: 'sec-7',
      targetId: 'sez7-B6'
    });
  } else {
    checks.push({
      id: 'cross-acs-sez7',
      code: 'COERENZA-ACS-SEZ7',
      title: 'Coerenza misure ACS (8.1/8.6) ↔ Rilievi Sez. 7 (B6 / B8)',
      category: 'Temperature / FR',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'In attesa di misure ACS in Sez. 8.1/8.6 e compilazione di B6/B8 in Sez. 7.',
      sectionsInvolved: 'Sez. 8.1 / 8.6 ↔ Sez. 7 (B6, B8)',
      matrixComponents: ['Temperature', 'Rete di ricircolo ACS'],
      sectionId: 'sec-7',
      targetId: 'sez7-B6'
    });
  }

  // 5. Temperatura AFS > 20 °C vs FR.AF.5 = "SI"
  if (afsHigh81.length > 0 && frAf5 === 'SI') {
    checks.push({
      id: 'cross-afs-fraf5',
      code: 'COERENZA-AFS-FRAF5',
      title: 'Temperatura AFS > 20 °C in contraddizione con FR.AF.5 = «SÌ»',
      category: 'Temperature / FR',
      status: 'BLOCCO',
      blocking: true,
      message: `BLOCCO CONSEGNA — In Sez. 8.1 risultano temperature AFS > 20 °C (${afsHigh81.join('; ')}), ma FR.AF.5 ("tutte le temperature d'erogazione AFS < 20 °C") è impostato su «SÌ».`,
      hint: 'Impostare FR.AF.5 a «NO» in Sezione 5 motivando i punti AFS oltre 20 °C, oppure correggere la misura in Sez. 8.1.',
      sectionsInvolved: 'Sez. 8.1 (Temperature AFS) ↔ Sez. 5 (FR.AF.5)',
      matrixComponents: ['Temperature'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AF.5',
      reviewTargets: [reviewFr('FR.AF.5'), ...afsTargets81]
    });
  } else if (hasAnyAfs81 && !isUnverifiedState(frAf5)) {
    checks.push({
      id: 'cross-afs-fraf5',
      code: 'COERENZA-AFS-FRAF5',
      title: 'Coerenza temperatura AFS (> 20 °C) ↔ FR.AF.5',
      category: 'Temperature / FR',
      status: 'CONFORME',
      blocking: false,
      message:
        afsHigh81.length === 0
          ? 'Tutte le temperature AFS rilevate risultano ≤ 20 °C, coerenti con FR.AF.5.'
          : `Temperature AFS > 20 °C correttamente riflesse in FR.AF.5 = «${frAf5}».`,
      sectionsInvolved: 'Sez. 8.1 (Temperature AFS) ↔ Sez. 5 (FR.AF.5)',
      matrixComponents: ['Temperature'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AF.5'
    });
  } else {
    checks.push({
      id: 'cross-afs-fraf5',
      code: 'COERENZA-AFS-FRAF5',
      title: 'Coerenza temperatura AFS (> 20 °C) ↔ FR.AF.5',
      category: 'Temperature / FR',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'In attesa di misure AFS in Sez. 8.1 e risposta FR.AF.5 in Sez. 5.',
      sectionsInvolved: 'Sez. 8.1 (Temperature AFS) ↔ Sez. 5 (FR.AF.5)',
      matrixComponents: ['Temperature'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AF.5'
    });
  }

  // 6. Temperatura fondo accumulo ACS < 60 °C (Sez. 8.7) vs FR.AC.7 = "SI" / B5 = "SI"
  const accumuloRows = !data.altreMisureNonPresente
    ? (data.altreMisureRows || []).map((row, index) => ({ row, index })).filter(({ row }) => {
        const g = (row.grandezza || '').toLowerCase();
        return g.includes('fondo dell') && g.includes('accumulo');
      })
    : [];
  const accumuloMeasurements = accumuloRows.flatMap(({ row, index }) => {
    const value = parseMeasuredTemperature(row.valoreRilevato);
    return value === null ? [] : [{ value, point: row.puntoNote || 'Punto senza nome', id: index }];
  });
  const accumuloLow = accumuloMeasurements.filter(({ value }) => value < 60);
  const formatAccumulo = ({ point, value }: { point: string; value: number }) => `${point}: ${value} °C`;
  const b5Ans = data.sez7Answers?.['B5']?.risposta;

  if (accumuloLow.length > 0 && (frAc7 === 'SI' || b5Ans === 'SI')) {
    const conflicts: string[] = [];
    if (frAc7 === 'SI') conflicts.push('FR.AC.7 = «SÌ»');
    if (b5Ans === 'SI') conflicts.push('Sez. 7 B5 = «SÌ»');
    checks.push({
      id: 'cross-accumulo-frac7',
      code: 'COERENZA-ACCUMULO-FRAC7',
      title: 'Temperatura fondo accumulo ACS < 60 °C vs FR.AC.7 / B5 = «SÌ»',
      category: 'Temperature / FR',
      status: 'BLOCCO',
      blocking: true,
      message: `BLOCCO CONSEGNA — In Sez. 8.7 risultano temperature al fondo degli accumuli ACS < 60 °C (${accumuloLow.map(formatAccumulo).join(' · ')}), in contraddizione con ${conflicts.join(' e ')}.`,
      hint: 'Allineare FR.AC.7 (Sez. 5) e B5 (Sez. 7) a «NO» con motivazione tecnica o verificare il dato in Sezione 8.7.',
      sectionsInvolved: 'Sez. 8.7 (Fondo accumulo) ↔ Sez. 5 (FR.AC.7) & Sez. 7 (B5)',
      matrixComponents: ['Accumuli ACS', 'Temperature'],
      sectionId: frAc7 === 'SI' ? 'sec-5' : 'sec-7',
      targetId: frAc7 === 'SI' ? 'fr-FR.AC.7' : 'sez7-B5',
      reviewTargets: [
        ...(frAc7 === 'SI' ? [reviewFr('FR.AC.7')] : []),
        ...(b5Ans === 'SI' ? [reviewSez7('B5')] : []),
        ...accumuloLow.map(row => reviewTarget('sec-8', `cross-accumulo-${row.id}`, `8.7 · ${row.point} · ${row.value} °C`))
      ]
    });
  } else if (accumuloMeasurements.length > 0 && accumuloMeasurements.length === accumuloRows.length && (!isUnverifiedState(frAc7) || !isUnverifiedState(b5Ans))) {
    checks.push({
      id: 'cross-accumulo-frac7',
      code: 'COERENZA-ACCUMULO-FRAC7',
      title: 'Coerenza fondo accumulo ACS (≥ 60 °C) ↔ FR.AC.7 / B5',
      category: 'Temperature / FR',
      status: 'CONFORME',
      blocking: false,
      message: `Misure fondo accumulo: ${accumuloMeasurements.map(formatAccumulo).join(' · ')}. Nessuna discordanza rilevata con le risposte compilate FR.AC.7/B5.`,
      sectionsInvolved: 'Sez. 8.7 (Fondo accumulo) ↔ Sez. 5 (FR.AC.7) & Sez. 7 (B5)',
      matrixComponents: ['Accumuli ACS', 'Temperature'],
      sectionId: 'sec-5',
      targetId: 'fr-FR.AC.7'
    });
  } else {
    checks.push({
      id: 'cross-accumulo-frac7',
      code: 'COERENZA-ACCUMULO-FRAC7',
      title: 'Coerenza fondo accumulo ACS (≥ 60 °C) ↔ FR.AC.7 / B5',
      category: 'Temperature / FR',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'Nessuna temperatura di fondo accumulo registrata in Sezione 8.7.',
      sectionsInvolved: 'Sez. 8.7 (Fondo accumulo) ↔ Sez. 5 (FR.AC.7) & Sez. 7 (B5)',
      matrixComponents: ['Accumuli ACS', 'Temperature'],
      sectionId: 'sec-8',
      targetId: 'sec-8-altre'
    });
  }

  // 7. Rami morti / linee a limitato utilizzo censiti in Sez. 8.5 vs FR.AC.3 / FR.AF.2 / FR.AC.4 / FR.AF.3 = "SI"
  const populatedDeadRows = (data.ramiMortiRows || []).filter((r) => Boolean(r.condizione));
  const deadLegConflicts: { code: string; detail: string; targetId: string }[] = [];
  const hasAcsDead = populatedDeadRows.some((r) => r.condizione === 'ramo_morto' && r.linea === 'ACS');
  const hasAfsDead = populatedDeadRows.some((r) => r.condizione === 'ramo_morto' && r.linea === 'AFS');
  const hasAcsLimited = populatedDeadRows.some(
    (r) => (r.condizione === 'limitato_utilizzo' || r.condizione === 'linea_stagionale') && r.linea === 'ACS'
  );
  const hasAfsLimited = populatedDeadRows.some(
    (r) => (r.condizione === 'limitato_utilizzo' || r.condizione === 'linea_stagionale') && r.linea === 'AFS'
  );

  if (hasAcsDead && frAc3 === 'SI') {
    deadLegConflicts.push({ code: 'FR.AC.3', detail: 'ramo morto ACS censito in Sez. 8.5 con FR.AC.3 = «SÌ»', targetId: 'fr-FR.AC.3' });
  }
  if (hasAfsDead && data.frAnswers?.['FR.AF.2']?.risposta === 'SI') {
    deadLegConflicts.push({ code: 'FR.AF.2', detail: 'ramo morto AFS censito in Sez. 8.5 con FR.AF.2 = «SÌ»', targetId: 'fr-FR.AF.2' });
  }
  if (hasAcsLimited && data.frAnswers?.['FR.AC.4']?.risposta === 'SI') {
    deadLegConflicts.push({ code: 'FR.AC.4', detail: 'linea ACS a limitato utilizzo in Sez. 8.5 con FR.AC.4 = «SÌ»', targetId: 'fr-FR.AC.4' });
  }
  if (hasAfsLimited && data.frAnswers?.['FR.AF.3']?.risposta === 'SI') {
    deadLegConflicts.push({ code: 'FR.AF.3', detail: 'linea AFS a limitato utilizzo in Sez. 8.5 con FR.AF.3 = «SÌ»', targetId: 'fr-FR.AF.3' });
  }

  if (deadLegConflicts.length > 0) {
    checks.push({
      id: 'cross-rami-morti-fr',
      code: 'COERENZA-RAMI-MORTI',
      title: 'Rami morti / linee stagnanti in Sez. 8.5 vs fattori FR = «SÌ»',
      category: 'Rami Morti / Reti',
      status: 'BLOCCO',
      blocking: true,
      message: `BLOCCO CONSEGNA — Contraddizione tra censimento Sez. 8.5 e Sezione 5: ${deadLegConflicts.map((c) => c.detail).join('; ')}.`,
      hint: 'Impostare a «NO» i fattori FR interessati in Sezione 5 (es. FR.AC.3 / FR.AF.2 / FR.AC.4 / FR.AF.3) oppure aggiornare il censimento in Sezione 8.5.',
      sectionsInvolved: 'Sez. 8.5 (Rami morti) ↔ Sez. 5 (FR.AC.3 / FR.AF.2 / FR.AC.4 / FR.AF.3)',
      matrixComponents: ['Rami morti e linee a limitato utilizzo', 'Flussaggi'],
      sectionId: 'sec-5',
      targetId: deadLegConflicts[0].targetId,
      reviewTargets: [
        ...deadLegConflicts.map(({ code }) => reviewFr(code)),
        ...populatedDeadRows.filter(row => {
          const code = row.linea === 'ACS'
            ? (row.condizione === 'ramo_morto' ? 'FR.AC.3' : 'FR.AC.4')
            : (row.condizione === 'ramo_morto' ? 'FR.AF.2' : 'FR.AF.3');
          return (row.linea === 'ACS' || row.linea === 'AFS') &&
            (row.condizione === 'ramo_morto' || row.condizione === 'limitato_utilizzo' || row.condizione === 'linea_stagionale') &&
            deadLegConflicts.some(conflict => conflict.code === code);
        }).map(row => reviewTarget('sec-8', `cross-ramo-${row.id}`, `8.5 · ${row.ubicazione || row.linea}`))
      ]
    });
  } else if (populatedDeadRows.length > 0) {
    checks.push({
      id: 'cross-rami-morti-fr',
      code: 'COERENZA-RAMI-MORTI',
      title: 'Coerenza rami morti / limitato utilizzo (Sez. 8.5) ↔ Sez. 5 FR',
      category: 'Rami Morti / Reti',
      status: 'CONFORME',
      blocking: false,
      message: `${populatedDeadRows.length} tratto/i censito/i in Sez. 8.5 coerente/i con i fattori FR in Sezione 5.`,
      sectionsInvolved: 'Sez. 8.5 (Rami morti) ↔ Sez. 5 (FR.AC.3 / FR.AF.2 / FR.AC.4 / FR.AF.3)',
      matrixComponents: ['Rami morti e linee a limitato utilizzo', 'Flussaggi'],
      sectionId: 'sec-8',
      targetId: 'sec-8-ramimorti'
    });
  } else {
    checks.push({
      id: 'cross-rami-morti-fr',
      code: 'COERENZA-RAMI-MORTI',
      title: 'Coerenza rami morti / limitato utilizzo (Sez. 8.5) ↔ Sez. 5 FR',
      category: 'Rami Morti / Reti',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'Nessun ramo morto o linea a limitato utilizzo censito in Sezione 8.5.',
      sectionsInvolved: 'Sez. 8.5 (Rami morti) ↔ Sez. 5 (FR.AC.3 / FR.AF.2 / FR.AC.4 / FR.AF.3)',
      matrixComponents: ['Rami morti e linee a limitato utilizzo'],
      sectionId: 'sec-8',
      targetId: 'sec-8-ramimorti'
    });
  }

  // 8. Coerenza presenza impianti Sez. 3 (Torri evaporative / Impianti aeraulici UTA) vs Sez. 5 FR
  const plantPresenceConflicts: { detail: string; targetId: string; comp: string; reviewTargets: ReviewTarget[] }[] = [];
  if (data.coolingTowers?.presente === 'NO' || data.coolingTowers?.presente === 'NA') {
    const activeTc = ['FR.TC.1', 'FR.TC.2', 'FR.TC.3'].filter((c) => {
      const r = data.frAnswers?.[c]?.risposta;
      return r === 'SI' || r === 'NO';
    });
    if (activeTc.length > 0) {
      plantPresenceConflicts.push({
        detail: `Torri evaporative dichiarate "${data.coolingTowers.presente === 'NO' ? 'Assenti' : 'N.A.'}" in Sez. 3 ma ${activeTc.join(', ')} risultano compilati come SÌ/NO`,
        targetId: `fr-${activeTc[0]}`,
        comp: 'Torri evaporative',
        reviewTargets: [reviewTarget('sec-3', 'field-ct-presente', 'Presenza torri evaporative'), ...activeTc.map(reviewFr)]
      });
    }
  }
  if (data.aeraulic?.presente === 'NO' || data.aeraulic?.presente === 'NA') {
    const activeIa = ['FR.IA.1', 'FR.IA.2'].filter((c) => {
      const r = data.frAnswers?.[c]?.risposta;
      return r === 'SI' || r === 'NO';
    });
    if (activeIa.length > 0) {
      plantPresenceConflicts.push({
        detail: `Impianti aeraulici (UTA) dichiarati "${data.aeraulic.presente === 'NO' ? 'Assenti' : 'N.A.'}" in Sez. 3 ma ${activeIa.join(', ')} risultano compilati come SÌ/NO`,
        targetId: `fr-${activeIa[0]}`,
        comp: 'UTA e umidificazione',
        reviewTargets: [reviewTarget('sec-3', 'field-uta-presente', 'Presenza UTA'), ...activeIa.map(reviewFr)]
      });
    }
  }

  if (plantPresenceConflicts.length > 0) {
    checks.push({
      id: 'cross-impianti-assenti-fr',
      code: 'COERENZA-IMPIANTI-ASSENTI',
      title: 'Impianti assenti/N.A. in Sez. 3 con fattori FR attivi in Sez. 5',
      category: 'Impianti / Presenza',
      status: 'BLOCCO',
      blocking: true,
      message: `BLOCCO CONSEGNA — ${plantPresenceConflicts.map((p) => p.detail).join('; ')}.`,
      hint: 'Impostare i relativi fattori FR su «N.A.» oppure aggiornare la presenza impianto in Sezione 3.',
      sectionsInvolved: 'Sez. 3 (Presenza impianti) ↔ Sez. 5 (FR.TC / FR.IA)',
      matrixComponents: Array.from(new Set(plantPresenceConflicts.map((p) => p.comp))),
      sectionId: 'sec-5',
      targetId: plantPresenceConflicts[0].targetId,
      reviewTargets: plantPresenceConflicts.flatMap(conflict => conflict.reviewTargets)
    });
  } else if (
    !isUnverifiedState(data.coolingTowers?.presente) ||
    !isUnverifiedState(data.aeraulic?.presente)
  ) {
    checks.push({
      id: 'cross-impianti-assenti-fr',
      code: 'COERENZA-IMPIANTI-ASSENTI',
      title: 'Coerenza presenza impianti (Sez. 3) ↔ Sez. 5 FR (Torri / UTA)',
      category: 'Impianti / Presenza',
      status: 'CONFORME',
      blocking: false,
      message: 'Presenza/assenza di Torri evaporative e impianti UTA coerente tra Sezione 3 e Sezione 5.',
      sectionsInvolved: 'Sez. 3 (Presenza impianti) ↔ Sez. 5 (FR.TC / FR.IA)',
      matrixComponents: ['Torri evaporative', 'UTA e umidificazione'],
      sectionId: 'sec-3',
      targetId: 'sec-3'
    });
  } else {
    checks.push({
      id: 'cross-impianti-assenti-fr',
      code: 'COERENZA-IMPIANTI-ASSENTI',
      title: 'Coerenza presenza impianti (Sez. 3) ↔ Sez. 5 FR (Torri / UTA)',
      category: 'Impianti / Presenza',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'Presenza Torri/UTA non ancora definita in Sezione 3.',
      sectionsInvolved: 'Sez. 3 (Presenza impianti) ↔ Sez. 5 (FR.TC / FR.IA)',
      matrixComponents: ['Torri evaporative', 'UTA e umidificazione'],
      sectionId: 'sec-3',
      targetId: 'sec-3'
    });
  }

  // 9. Coerenza Contesto Sanitario / Classe A / Reparti Critici vs Tabella LG 2015 selezionata
  const isHealthcareContext =
    normClass === 'CLASSE_A' ||
    data.structure?.tipologia === 'nosocomiale' ||
    data.structure?.repartiCriticiPartoAcqua === 'SI';
  const selectedTable = data.structure?.tabellaRiferimento || '';

  if (isHealthcareContext && selectedTable === 'TABELLA_6') {
    checks.push({
      id: 'cross-classe-tabella',
      code: 'COERENZA-CLASSE-TABELLA',
      title: 'Struttura sanitaria / Classe A associata a Tabella 6 civile',
      category: 'Normativa / Analisi',
      status: 'INCOERENZA',
      blocking: false,
      message:
        'Incoerenza normativa: la struttura è in Classe A / ambito nosocomiale o presenta reparti critici, ma in Sezione 2 risulta selezionata la Tabella 6 (siti civili/industriali) invece della Tabella 11 o dell’Esclusione Tab. 11 (LG 2015).',
      hint: 'Verificare in Sezione 2 la Tabella di riferimento LG 2015 (Tabella 11 per strutture sanitarie; Esclusione Tab. 11 < LoD per reparti molto critici/parto in acqua).',
      sectionsInvolved: 'Sez. 2 (Classe / Tipologia) ↔ Sez. 2 (Tabella LG 2015)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-2',
      targetId: 'field-structure-tabella',
      reviewTargets: [
        reviewTarget('sec-2', 'field-structure-tabella', 'Tabella analitica LG 2015'),
        ...(normClass === 'CLASSE_A' ? [reviewTarget('sec-2', 'field-structure-priorita', 'Classe di priorità')] : []),
        ...(data.structure?.tipologia === 'nosocomiale'
          ? [reviewTarget('sec-2', 'field-structure-tipologia', 'Tipologia di struttura')] : []),
        ...(data.structure?.repartiCriticiPartoAcqua === 'SI'
          ? [reviewTarget('sec-2', 'field-structure-reparti', 'Reparti critici / parto in acqua')] : [])
      ]
    });
  } else if (selectedTable && (isHealthcareContext || normClass)) {
    checks.push({
      id: 'cross-classe-tabella',
      code: 'COERENZA-CLASSE-TABELLA',
      title: 'Coerenza ambito struttura ↔ Tabella analitica LG 2015',
      category: 'Normativa / Analisi',
      status: 'CONFORME',
      blocking: false,
      message: `Tabella LG 2015 selezionata (${selectedTable}) coerente con la tipologia di struttura dichiarata.`,
      sectionsInvolved: 'Sez. 2 (Classe / Tipologia) ↔ Sez. 2 (Tabella LG 2015)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-2',
      targetId: 'field-structure-tabella'
    });
  } else {
    checks.push({
      id: 'cross-classe-tabella',
      code: 'COERENZA-CLASSE-TABELLA',
      title: 'Coerenza ambito struttura ↔ Tabella analitica LG 2015',
      category: 'Normativa / Analisi',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'In attesa di selezione classe/tipologia e tabella LG 2015 in Sezione 2.',
      sectionsInvolved: 'Sez. 2 (Classe / Tipologia) ↔ Sez. 2 (Tabella LG 2015)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-2',
      targetId: 'field-structure-tabella'
    });
  }

  // 10. Coerenza Campionamenti Sez. 8.8 ↔ Sez. 2 (campionamentiEffettuati) & Azioni Correttive
  const populatedLegRows = (data.legionellaRows || []).filter(
    (r) => Boolean(r.puntoPrelievo?.trim()) || Boolean(r.valoreRilevato?.trim())
  );
  const defaultLegLimit = getDefaultLegionellaLimit(
    data.structure?.tabellaRiferimento || 'TABELLA_6',
    data.structure?.repartiCriticiPartoAcqua,
    t,
    data.structure?.legionellaMetodoLoDUfcL
  );
  const superamentiRows = populatedLegRows.filter((r) => {
    const lim = r.limiteRiferimento || defaultLegLimit;
    return (
      evaluateSampleConformity(r.valoreRilevato || '', lim, false, t, {
        lod: r.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
      }) === 'superamento'
    );
  });
  const superamentiCount = superamentiRows.length;
  const selectedActionsCount = (data.selectedCorrectiveActions || []).length;

  if (populatedLegRows.length > 0 && data.structure?.campionamentiEffettuati === 'NO') {
    checks.push({
      id: 'cross-campionamenti-azioni',
      code: 'COERENZA-CAMPIONAMENTI-SEZ2',
      title: 'Campioni Legionella in Sez. 8.8 ma Sez. 2 dichiara «NO»',
      category: 'Normativa / Analisi',
      status: 'INCOERENZA',
      blocking: false,
      message: `Incoerenza rilevata: risultano ${populatedLegRows.length} punti di campionamento Legionella in Sez. 8.8, ma in Sezione 2 la voce "Campionamenti microbiologici effettuati" è impostata su «NO».`,
      hint: 'Aggiornare la risposta in Sezione 2 su «SÌ» oppure chiarire se i punti 8.8 sono solo pianificati.',
      sectionsInvolved: 'Sez. 2 (Campionamenti) ↔ Sez. 8.8 (Prelievi Legionella)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-2',
      targetId: 'field-structure-campionamenti',
      reviewTargets: [
        reviewTarget('sec-2', 'field-structure-campionamenti', 'Campionamenti effettuati'),
        ...populatedLegRows.map(row => reviewTarget('sec-8', `cross-punto-${row.id}`, `8.8 · ${row.puntoPrelievo || 'Punto da identificare'}`))
      ]
    });
  } else if (superamentiCount > 0 && selectedActionsCount === 0) {
    checks.push({
      id: 'cross-campionamenti-azioni',
      code: 'COERENZA-SUPERAMENTO-AZIONI',
      title: 'Superamento Legionella in Sez. 8.8 senza azioni correttive nel Piano',
      category: 'Normativa / Analisi',
      status: 'INCOERENZA',
      blocking: false,
      message: `Rilevato/i ${superamentiCount} superamento/i microbiologico/i in Sezione 8.8, ma nessuna azione correttiva risulta selezionata nel Piano d’Intervento (Sez. AC).`,
      hint: 'Selezionare almeno un’azione correttiva pertinente nella sezione Azioni Correttive (AC) prima di emettere il DVR.',
      sectionsInvolved: 'Sez. 8.8 (Analisi Legionella) ↔ Sez. AC (Piano d’Intervento)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-azioni',
      targetId: 'sec-azioni',
      reviewTargets: [
        reviewTarget('sec-azioni', 'cross-scelta-azioni', 'Scelta delle azioni correttive'),
        ...superamentiRows.map(row => reviewTarget('sec-8', `cross-risultato-${row.id}`, `8.8 · Referto · ${row.puntoPrelievo || 'Punto da identificare'}`))
      ]
    });
  } else if (populatedLegRows.length > 0) {
    checks.push({
      id: 'cross-campionamenti-azioni',
      code: 'COERENZA-CAMPIONAMENTI-SEZ2',
      title: 'Coerenza campionamenti Legionella (Sez. 8.8) ↔ Sez. 2 & Azioni',
      category: 'Normativa / Analisi',
      status: 'CONFORME',
      blocking: false,
      message: `${populatedLegRows.length} punto/i analitico/i in Sez. 8.8 coerente/i con Sez. 2 e Piano d’Intervento.`,
      sectionsInvolved: 'Sez. 2 & Sez. AC ↔ Sez. 8.8 (Legionella)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-8',
      targetId: 'sec-8-legionella'
    });
  } else {
    checks.push({
      id: 'cross-campionamenti-azioni',
      code: 'COERENZA-CAMPIONAMENTI-SEZ2',
      title: 'Coerenza campionamenti Legionella (Sez. 8.8) ↔ Sez. 2 & Azioni',
      category: 'Normativa / Analisi',
      status: 'NON_APPLICABILE',
      blocking: false,
      message: 'Nessun campionamento Legionella registrato in Sezione 8.8.',
      sectionsInvolved: 'Sez. 2 & Sez. AC ↔ Sez. 8.8 (Legionella)',
      matrixComponents: ['Gestione e documentazione'],
      sectionId: 'sec-8',
      targetId: 'sec-8-legionella'
    });
  }

  const blockingReasons = checks.filter((c) => c.status === 'BLOCCO');
  const inconsistencies = checks.filter((c) => c.status === 'INCOERENZA');
  const passedCount = checks.filter((c) => c.status === 'CONFORME').length;
  const notApplicableCount = checks.filter((c) => c.status === 'NON_APPLICABILE').length;

  return {
    checks,
    blockingCount: blockingReasons.length,
    warningCount: inconsistencies.length,
    passedCount,
    notApplicableCount,
    canDeliver: blockingReasons.length === 0,
    blockingReasons,
    inconsistencies
  };
}

/**
 * Valuta la singola riga della Matrice di Congruenza (Sezione 11),
 * integrando i controlli strutturali (Sez. 5 / 7 / 9) con i controlli automatici di coerenza incrociata.
 */
export function evaluateSection11MatrixRow(
  data: VracuChecklistData,
  row: Sez11MatrixRowDef,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS,
  precomputedReport?: CrossConsistencyReport
): Section11RowCongruenceResult {
  const report = precomputedReport || evaluateCrossConsistencyChecks(data, thresholds);
  const matchingChecks = report.checks.filter((c) => c.matrixComponents.includes(row.componente));
  const rowBlockers = matchingChecks.filter((c) => c.status === 'BLOCCO');
  const rowInconsistencies = matchingChecks.filter((c) => c.status === 'INCOERENZA');
  const crossTargets = [...rowBlockers, ...rowInconsistencies].flatMap(check => check.reviewTargets ?? []);
  const withCrossTargets = (targets: ReviewTarget[] = []) =>
    Array.from(new Map([...targets, ...crossTargets].map(target => [target.targetId, target])).values());

  if (rowBlockers.length > 0) {
    return {
      status: 'BLOCCO',
      message: rowBlockers[0].message,
      details: rowBlockers.map((c) => `${c.code}: ${c.title}`),
      primaryIssue: rowBlockers[0],
      reviewTargets: withCrossTargets()
    };
  }

  const frNo = row.frCodes.filter((code) => data.frAnswers?.[code]?.risposta === 'NO');
  const anyFrNo = frNo.length > 0;
  const anySez7No = row.sez7Codes.some((cod) => data.sez7Answers?.[cod]?.risposta === 'NO');

  const matchingSez9 = VRACU_SCHEMA.section9.find((c) =>
    row.frCodes.some((fc) => c.frCodes.includes(fc))
  );
  const sez9State = matchingSez9 ? data.sez9Components?.[matchingSez9.id] : null;

  if (anyFrNo && (!sez9State?.statoDiFatto || sez9State.statoDiFatto.trim().length < 5)) {
    return {
      status: 'DISCORDANZA',
      message: 'Fattore FR critico a «NO» senza dettagliata descrizione nello Stato di Fatto in Sez. 9.',
      details: ['Stato di fatto incompleto in Sezione 9 rispetto a FR = «NO».'],
      reviewTargets: withCrossTargets([
        ...(matchingSez9 ? [reviewTarget('sec-9', `cross-stato-${matchingSez9.id}`, 'Stato di fatto · ' + matchingSez9.title)] : []),
        ...frNo.map(reviewFr)
      ])
    };
  }

  if (rowInconsistencies.length > 0) {
    return {
      status: 'INCOERENZA',
      message: rowInconsistencies[0].message,
      details: rowInconsistencies.map((c) => `${c.code}: ${c.title}`),
      primaryIssue: rowInconsistencies[0],
      reviewTargets: withCrossTargets()
    };
  }

  if (anyFrNo && !anySez7No && row.sez7Codes.length > 0) {
    return {
      status: 'DISCORDANZA',
      message: 'FR segnato a «NO» ma voci di rilievo correlate marcate come conformi in Sez. 7.',
      details: ['Allineare le voci di rilievo in Sezione 7 ai fattori FR a «NO».'],
      reviewTargets: withCrossTargets([...frNo.map(reviewFr), ...row.sez7Codes.map(reviewSez7)])
    };
  }

  const anySez7Answered = row.sez7Codes.some((cod) => !isUnverifiedState(data.sez7Answers?.[cod]?.risposta));
  const anyFrAnswered = row.frCodes.some((code) => !isUnverifiedState(data.frAnswers?.[code]?.risposta));
  const hasPassedCross = matchingChecks.some((c) => c.status === 'CONFORME');

  if (!anySez7Answered && !anyFrAnswered && !hasPassedCross) {
    return {
      status: 'NON_COMPILATO',
      message: 'Dati di rilievo e fattori FR non ancora verificati.',
      details: []
    };
  }

  return {
    status: 'OK',
    message: 'Coerenza verificata tra rilievi di campo, misure strumentali, fattori di rischio e governance.',
    details: []
  };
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
    const esito = evaluateSampleConformity(row.valoreRilevato || '', lim, false, t, {
      lod: row.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
    });
    if (esito === 'superamento') {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 8.8',
        sectionId: 'sec-8',
        targetId: 'sec-8-legionella',
        code: 'SOGLIA-LEGIONELLA',
        message: `Superamento criterio tecnico Legionella in 8.8 (${row.puntoPrelievo || 'Punto prelievo'}): ${row.valoreRilevato || 'positivo'} rispetto al limite ${lim}.`,
        hint: 'Attivare misure correttive e verifica secondo la Tabella LG 2015 applicabile.'
      });
    } else if (esito === 'verifica_manuale') {
      issues.push({
        severity: 'WARNING',
        section: 'Sezione 8.8',
        sectionId: 'sec-8',
        targetId: 'sec-8-legionella',
        code: 'ESITO-ANALITICO-VERIFICA-MANUALE',
        message: `Dato analitico Legionella da verificare manualmente in 8.8 (${row.puntoPrelievo || 'Punto prelievo'}): "${row.valoreRilevato}" non determinabile automaticamente rispetto a ${lim}.`,
        hint: 'Verificare sul rapporto di prova originale (es. sigla ND ambigua, < LoD senza LoD numerico, unità di misura o intervallo a cavallo della soglia).'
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
        hint: "Allineare la Tabella di riferimento in Sez. 2 alla tipologia reale dell'impianto o associare l'ambito specifico per ogni riga in Sez. 8.8."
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

  // Livello C: Avvisi gestionali separati per soglie interne di allerta personalizzate (NON alterano il Livello B)
  for (const alert of analyticalSummary.avvisiSogliaInterna || []) {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 8.8 (Allerta Interna)',
      sectionId: 'sec-8',
      targetId: 'sec-8-legionella',
      code: 'ALLERTA-SOGLIA-INTERNA-LEGIONELLA',
      message: alert.messaggio,
      hint: alert.notaSeparazione
    });
  }

  // Diagnostica Piombo (D.Lgs. 18/2023 & D.Lgs. 102/2025)
  const leadDiag = calculateLeadAssessment(data.leadRows || [], {
    referenceDate: data.general?.dataSopralluogo
  });
  if (leadDiag.richiedeVerificaManuale && leadDiag.motivoVerificaManuale) {
    issues.push({
      severity: 'WARNING',
      section: 'Sezione 8.8 (Piombo)',
      sectionId: 'sec-8',
      targetId: 'sec-8-legionella',
      code: 'PIOMBO-VERIFICA-MANUALE',
      message: `Valutazione Piombo (${leadDiag.criterioNormativo.versione}): ${leadDiag.motivoVerificaManuale}`,
      hint: 'Verificare la data di riferimento del prelievo, i rapporti di prova e l\'applicabilità del limite (10 µg/L fino al 12/01/2036; 5 µg/L dal 12/01/2036).'
    });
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

  // 8. Coerenza Incrociata Automatica Pre-Consegna (Sezione 11 — GIDI Classe A blocco, Temperature vs FR, Rami morti, Impianti, Tabelle)
  const crossReport = evaluateCrossConsistencyChecks(data, t);
  for (const check of crossReport.checks) {
    if (check.status === 'BLOCCO' || check.status === 'INCOERENZA') {
      issues.push({
        severity: check.status === 'BLOCCO' ? 'ERROR' : 'WARNING',
        blocking: check.blocking,
        category: check.category,
        section: check.sectionsInvolved,
        sectionId: check.sectionId,
        targetId: check.targetId,
        code: check.code,
        message: check.message,
        hint: check.hint
      });
    }
  }

  // Coerenza Classificazione Strutture Prioritarie (Allegato VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025)
  const normClassDiag = normalizePriorityClass(data.structure?.classePriorita);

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

  data.rilievoImpianto = {
    baseRilievo: 'schemi_non_aggiornati',
    consegna: {
      ubicazione: 'Pozzetto esterno carrabile lato Via Roma',
      contatore: 'SI',
      valvolaNonRitorno: 'SI',
      pressurizzazione: 'SI',
      note: 'Autoclave a valle dei serbatoi AFS nel vano tecnico interrato'
    },
    colonne: [
      { id: 'col-afs-1', codice: 'AF1', linea: 'AFS', ricircolata: 'NA', generatoreId: '', edificio: 'Edificio Principale', pianiServiti: 'PT-2', ricircoloRowId: '', note: '' },
      { id: 'col-acs-n', codice: 'C1 Nord', linea: 'ACS', ricircolata: 'SI', generatoreId: 'gen-1', edificio: 'Edificio Principale', pianiServiti: 'PT-2', ricircoloRowId: 'rec-1', note: '' },
      { id: 'col-acs-s', codice: 'C2 Sud', linea: 'ACS', ricircolata: 'SI', generatoreId: 'gen-1', edificio: 'Edificio Principale', pianiServiti: 'PT-2', ricircoloRowId: 'rec-2', note: '' },
      { id: 'col-acs-e', codice: 'C3 Est', linea: 'ACS', ricircolata: 'NO', generatoreId: 'gen-2', edificio: 'Padiglione Est', pianiServiti: 'PT', ricircoloRowId: '', note: 'Distribuzione diretta dal boiler' }
    ],
    zone: [
      { id: 'zona-pt', edificio: 'Edificio Principale', piano: 'PT', nome: 'Cucina e bagni assistiti', uso: 'continuo', utenzaFragile: true, colonneIds: ['col-afs-1', 'col-acs-n', 'col-acs-s'], puntiUso: { lavabo: 6, doccia: 2, lavello: 3, lavastoviglie: 2 }, rompigetto: 'SI', filtriPuntoUso: 'NO', rilieviIds: ['temp-4', 'tmv-demo-2'], note: '' },
      { id: 'zona-p1', edificio: 'Edificio Principale', piano: 'P1', nome: 'Degenza protetta', uso: 'continuo', utenzaFragile: true, colonneIds: ['col-afs-1', 'col-acs-n', 'col-acs-s'], puntiUso: { lavabo: 30, doccia: 30, bidet: 30 }, rompigetto: 'SI', filtriPuntoUso: 'NO', rilieviIds: ['temp-3', 'tmv-demo-1'], note: '' },
      { id: 'zona-p2', edificio: 'Edificio Principale', piano: 'P2', nome: 'Degenza', uso: 'continuo', utenzaFragile: true, colonneIds: ['col-afs-1', 'col-acs-n', 'col-acs-s'], puntiUso: { lavabo: 30, doccia: 30, bidet: 30 }, rompigetto: 'SI', filtriPuntoUso: 'NO', rilieviIds: ['temp-2', 'dead-1'], note: 'Ex tisaneria dismessa con stacco cieco' },
      { id: 'zona-est', edificio: 'Padiglione Est', piano: 'PT', nome: 'Uffici e spogliatoi', uso: 'intermittente', utenzaFragile: false, colonneIds: ['col-acs-e'], puntiUso: { lavabo: 8, doccia: 6 }, rompigetto: 'NON_VERIFICATO', filtriPuntoUso: 'NO', rilieviIds: [], note: 'Docce spogliatoi usate solo nei cambi turno' }
    ],
    connessioni: [
      { id: 'conn-1', rete: 'antincendio', descrizione: 'Stacco rete idranti dal collettore AFS', antiriflusso: 'SI' },
      { id: 'conn-2', rete: 'irrigazione', descrizione: 'Rubinetto esterno giardino', antiriflusso: 'NON_VERIFICATO' }
    ]
  };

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

const AUTO_DEAD_LEGS_OPENER = 'In sede di sopralluogo e censimento della rete idrica (Sez. 8.5)';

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
  const previousNotes = data.noteAutomatiche;
  const currentNotes: Record<string, string> = {};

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
    currentNotes['s7:B6'] = b6NoteText;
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
    currentNotes['s7:B8'] = b8NoteText;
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
    currentNotes['fr:FR.AC.6'] = combinedAcsNote;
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
    currentNotes['fr:FR.AF.5'] = afsNoteText;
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
    currentNotes['fr:FR.AC.3'] = acsDeadNote;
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
    currentNotes['fr:FR.AF.2'] = afsDeadNote;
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
    currentNotes['fr:FR.AC.4'] = acsLimNote;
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
    currentNotes['fr:FR.AF.3'] = afsLimNote;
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
    currentNotes['s7:B11'] = b11Note;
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

  // A6 e D5 chiedono se rami morti ed erogatori poco usati sono stati CENSITI. Averli registrati in 8.5
  // non è uno scostamento: si precompila il rilievo e la risposta (censimento completo o no) resta al tecnico.
  const noteOnly = (code: 'A6' | 'D5', note: string) => {
    currentNotes[`s7:${code}`] = note;
    const current = nextSez7Answers[code];
    const text = current?.rilievoStatoDiFatto || '';
    if (text && text !== note && text !== previousNotes?.[`s7:${code}`]) return;
    // Prima della Scheda di campo la regola impostava «NO»: si toglie una sola volta.
    const legacyNo = previousNotes === undefined && current?.risposta === 'NO' && text === note;
    nextSez7Answers[code] = {
      risposta: legacyNo ? 'NON_VERIFICATO' : current?.risposta || 'NON_VERIFICATO',
      rilievoStatoDiFatto: note
    };
  };
  if (allDeadLegs.length > 0) {
    noteOnly('A6', `Censiti n. ${allDeadLegs.length} rami morti in Sez. 8.5: ${allDeadLegs.join('; ')}`);
  }
  if (allLimitedUse.length > 0) {
    noteOnly('D5', `Censiti n. ${allLimitedUse.length} tratti a scarso utilizzo o stagionali in Sez. 8.5: ${allLimitedUse.join('; ')}`);
  }

  // 3b-bis. Riscontri della Scheda di campo: stato dei terminali (D1, D2, D9) e temperature di accumulo (8.7)
  const setNo7 = (code: string, note: string) => {
    currentNotes[`s7:${code}`] = note;
    const current = nextSez7Answers[code];
    if (current?.risposta === 'NO' && current.rilievoStatoDiFatto === note) return;
    nextSez7Answers[code] = { risposta: 'NO', rilievoStatoDiFatto: note };
    notifications.push(`${code} (Sez. 7) impostato a NO dalla Scheda di campo`);
  };
  const setNoFr = (code: string, note: string) => {
    currentNotes[`fr:${code}`] = note;
    const current = nextFrAnswers[code];
    if (current?.risposta === 'NO' && current.note === note) return;
    nextFrAnswers[code] = { ...current, risposta: 'NO', note };
    notifications.push(`${code} (Sez. 5) impostato a NO dalla Scheda di campo`);
  };
  for (const [code, note] of Object.entries(terminalFindings(data.schedaCampo))) setNo7(code, note);
  if (!data.altreMisureNonPresente) {
    const storage = (kind: 'fondo_bollitore' | 'serbatoio_afs', out: (value: number) => boolean) =>
      (data.schedaCampo?.punti || []).filter((p) => p.tipo === kind && p.righe.accumulo).flatMap((p) => {
        const value = parseMeasuredTemperature(data.altreMisureRows.find((r) => r.id === p.righe.accumulo)?.valoreRilevato ?? '');
        return value !== null && out(value) ? [`${fieldPointLabel(p)}: ${String(value).replace('.', ',')} °C`] : [];
      });
    const acsStorage = storage('fondo_bollitore', (v) => v < t.acsAccumuloMinC);
    const afsStorage = storage('serbatoio_afs', (v) => v > t.afsMaxC);
    if (acsStorage.length) {
      const note = `Temperatura al fondo dell’accumulo ACS < ${t.acsAccumuloMinC} °C: ${acsStorage.join('; ')}`;
      setNo7('B5', note);
      setNoFr('FR.AC.7', note);
    }
    if (afsStorage.length) setNoFr('FR.AF.6', `Temperatura di stoccaggio AFS > ${t.afsMaxC} °C: ${afsStorage.join('; ')}`);
  }

  // 3b-ter. Misura corretta o punto eliminato: il «NO» automatico cade, se il tecnico non ha cambiato la nota
  for (const [key, note] of Object.entries(previousNotes || {})) {
    if (key in currentNotes) continue;
    const code = key.slice(3);
    if (key.startsWith('fr:')) {
      const current = nextFrAnswers[code];
      if (current?.risposta !== 'NO' || current.note !== note) continue;
      nextFrAnswers[code] = { ...current, risposta: 'NON_VERIFICATO', note: '' };
    } else {
      const current = nextSez7Answers[code];
      if (current?.rilievoStatoDiFatto !== note) continue;
      const keepAnswer = code === 'A6' || code === 'D5' || current.risposta !== 'NO';
      nextSez7Answers[code] = { risposta: keepAnswer ? current.risposta : 'NON_VERIFICATO', rilievoStatoDiFatto: '' };
      if (keepAnswer) continue;
    }
    notifications.push(`${code} torna «non verificato»: la misura che lo portava a NO è stata corretta`);
  }

  // 3c. Synchronize Section 9 (§ 8.1 Stato di Fatto for 'rami_morti' and 'flussaggi')
  const all85Summary = [...allDeadLegs, ...allLimitedUse];
  if (all85Summary.length > 0) {
    const ramiMortiStatoText = `${AUTO_DEAD_LEGS_OPENER} sono state rilevate le seguenti criticità relative a rami morti e/o linee a limitato utilizzo: ${all85Summary.join('; ')}. Si prescrive l'intercettazione e il sezionamento idraulico il più a monte possibile dei tratti dismessi e l'attuazione di un programma di flussaggio periodico documentato per i tratti a scarso utilizzo o stagionali.`;
    const currentRamiMorti = nextSez9Components['rami_morti'];
    // Un testo generato in Sez. 9 o scritto dal tecnico non viene sostituito.
    if (
      (!currentRamiMorti?.statoDiFatto || currentRamiMorti.statoDiFatto.startsWith(AUTO_DEAD_LEGS_OPENER)) &&
      (currentRamiMorti?.esito !== 'rilevato_parte' || currentRamiMorti?.statoDiFatto !== ramiMortiStatoText)
    ) {
      nextSez9Components['rami_morti'] = {
        esito: 'rilevato_parte',
        statoDiFatto: ramiMortiStatoText
      };
      notifications.push('Scheda 11 "Rami morti" (Sez. 9) aggiornata automaticamente per il § 8.1');
    }
  } else if (nextSez9Components['rami_morti']?.statoDiFatto?.startsWith(AUTO_DEAD_LEGS_OPENER)) {
    nextSez9Components['rami_morti'] = { esito: 'non_verificato', statoDiFatto: '' };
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
  } else if (nextSez9Components['flussaggi']?.statoDiFatto?.startsWith('Rilevati in Sez. 8.5 tratti ed erogatori')) {
    nextSez9Components['flussaggi'] = { esito: 'non_verificato', statoDiFatto: '' };
  }

  return {
    updatedData: {
      ...data,
      temperatureRows: updatedTempRows,
      ricircoloRows: updatedRicircoloRows,
      frAnswers: nextFrAnswers,
      sez7Answers: nextSez7Answers,
      sez9Components: nextSez9Components,
      noteAutomatiche: currentNotes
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
  // Livello B: il criterio tecnico/normativo Legionella è indipendente dalle soglie interne personalizzate.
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
    // esitoConformita è SEMPRE ricalcolato dal valore analitico originale (mai mantenuto obsoleto se il campo è vuoto)
    const nextEsito = evaluateSampleConformity(row.valoreRilevato || '', nextLimit, false, t, {
      lod: row.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
    });
    return {
      ...row,
      limiteRiferimento: nextLimit,
      esitoConformita: nextEsito
    };
  });

  const leadCrit = resolveLeadNormativeCriterion(data.general?.dataSopralluogo);
  const nextLeadRows = (data.leadRows || []).map((row) => {
    const rowCrit = row.dataPrelievo ? resolveLeadNormativeCriterion(row.dataPrelievo) : leadCrit;
    const lim = row.limiteUgL?.trim() || `${rowCrit.valoreParametricoUgL} µg/L`;
    const nextEsito = evaluateSampleConformity(row.valoreRilevatoUgL || '', lim, true, t, {
      lod: row.metodoLoDUgL ?? null,
      loq: row.metodoLoQUgL ?? null,
      referenceDate: row.dataPrelievo || data.general?.dataSopralluogo
    });
    return {
      ...row,
      esitoConformita: nextEsito
    };
  });

  const withUpdatedSamples: VracuChecklistData = {
    ...data,
    legionellaRows: nextLegionellaRows,
    ...(data.leadRows ? { leadRows: nextLeadRows } : {})
  };

  const { updatedData, notifications } = applySection8AutoRules(withUpdatedSamples, t);
  updatedData.istisanAssessment = calculateIstisanRisk(updatedData, t);
  return { updatedData, notifications };
}

export type Sez9Esito = 'rilevato' | 'rilevato_parte' | 'non_rilevabile' | 'non_presente' | 'non_verificato';

export const SEZ9_ESITO_LABELS: Record<Sez9Esito, string> = {
  rilevato: 'rilevato',
  rilevato_parte: 'rilevato in parte',
  non_rilevabile: 'non rilevabile',
  non_presente: 'componente non presente',
  non_verificato: 'non verificato'
};

export interface ComponentStatoDiFattoContext {
  componentId: string;
  componentTitle: string;
  statoCorretto: string;
  suggestedEsito: Sez9Esito;
  /** Esito per cui è scritto il paragrafo: quello scelto dal tecnico o, se manca, quello suggerito. */
  esitoTesto: Sez9Esito;
  /** Incoerenze tra l'esito scelto e i dati raccolti, da mostrare al tecnico (non vanno nella relazione). */
  warnings: string[];
  sez7NoItems: { cod: string; domanda: string; rilievo: string }[];
  sez7SiItems: { cod: string; domanda: string; rilievo: string }[];
  sez8Measurements: string[];
  frNoItems: { code: string; label: string; note: string }[];
  /** Riscontri localizzati dal rilievo strutturato della rete (Sez. 3.5). */
  surveyItems: SurveyEvidence[];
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

function trimFinalStop(text: string): string {
  return text.trim().replace(/[.;\s]+$/, '');
}

export function buildComponentStatoDiFattoContext(
  data: VracuChecklistData,
  componentId: string,
  esito?: Sez9Esito | ''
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
          `terminale ${r.terminale || 'n.d.'} (${r.linea || 'ACS/AFS'}): portata singola ${r.portataSingola || 'n.d.'} l/min, contemporanea ${r.portataContemporanea || 'n.d.'} l/min${r.esito === 'non_rilevabile' ? ' (non rilevabile)' : ''}`
        );
      }
    }
  }

  if (componentId === 'clorocopertura') {
    for (const r of data.disinfettanteRows || []) {
      if (r.puntoMisura || r.disinfettanteResiduo || r.ph) {
        sez8Measurements.push(
          `punto ${r.puntoMisura || 'n.d.'}: disinfettante residuo ${r.disinfettanteResiduo || 'n.d.'} mg/L, pH ${r.ph || 'n.d.'}, conducibilità ${r.conducibilita || 'n.d.'} µS/cm, aspetto ${r.torbiditaAspetto || 'limpido'}`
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
          `${r.tipo ? plantLabel('tipoTrattamento', r.tipo) : 'trattamento'} ${r.componenteUbicazione || 'ubicazione n.d.'}: stato ${r.statoElemento ? plantLabel('statoFiltro', r.statoElemento) : 'n.d.'}, Δp ${r.deltaP || 'n.d.'} bar, durezza a valle ${r.durezzaValle || 'n.d.'} °f, manutenzione documentata ${formatFourStateLabel(r.manutenzioneDocumentata).toLowerCase()}${r.noteAddolcitore ? ' (' + r.noteAddolcitore + ')' : ''}`
        );
      }
    }
  }

  if (componentId === 'flussaggi' || componentId === 'rami_morti') {
    for (const r of data.ramiMortiRows || []) {
      if (r.ubicazione || r.condizione) {
        sez8Measurements.push(
          `${r.condizione ? plantLabel('condizioneTratto', r.condizione) : 'tratto'} ${r.ubicazione || 'n.d.'} su linea ${r.linea || 'n.d.'}, intercettabile a monte: ${plantLabel('intercettabile', r.intercettabileMonte).toLowerCase()}`
        );
      }
    }
  }

  if (componentId === 'accumuli_acs' || componentId === 'temperature') {
    if (componentId === 'accumuli_acs') {
      sez8Measurements.push(
        `Dati tecnici Sez. 3.2: accumuli ACS ${formatFourStateLabel(data.hotWater.bollitoriAccumuloPresenti)}, n. bollitori ${data.hotWater.numeroBollitori || 'non indicato'}, capacità totale ${data.hotWater.capacitaTotale || 'non indicata'} L, isolamento termico ${formatFourStateLabel(data.hotWater.bollitoriIsolati)}, collegamento ${plantLabel('collegamento', data.hotWater.collegamentoBollitori)}, disinfezione semestrale ${formatFourStateLabel(data.hotWater.disinfezioneSemestraleBollitori)}`
      );
    }
    for (const r of data.temperatureRows || []) {
      if (r.puntoControllo || r.tempAcs || r.tempAfs) {
        sez8Measurements.push(
          `punto ${r.puntoControllo || 'n.d.'}: T ACS = ${r.tempAcs || '—'} °C, T AFS = ${r.tempAfs || '—'} °C (scorrimento: ${r.tempoScorrimento || '—'}, ora: ${r.oraRilievo || '—'})`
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
            `${/^colonna\b/i.test(r.colonnaMontante || '') ? r.colonnaMontante : `colonna ${r.colonnaMontante || 'n.d.'}`}: T mandata ${r.tempMandata || '—'} °C, T ritorno ${r.tempRitorno || '—'} °C, ΔT ${r.deltaMandataRitorno || '—'} °C, esito ${r.esito ? plantLabel('esitoRicircolo', r.esito) : 'non verificato'}`
          );
        }
      }
      if (data.ricircoloFooter.portataComplessiva || data.ricircoloFooter.pompaRicircolo) {
        sez8Measurements.push(
          `collettore di ricircolo: portata complessiva ${data.ricircoloFooter.portataComplessiva || 'n.d.'} l/min, pompa ${data.ricircoloFooter.pompaRicircolo ? plantLabel('pompa', data.ricircoloFooter.pompaRicircolo) : 'non verificata'}, valvole di bilanciamento ${data.ricircoloFooter.valvoleBilanciamento ? plantLabel('valvole', data.ricircoloFooter.valvoleBilanciamento) : 'non verificate'}`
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
      `Sez. 3.3 Torri evaporative: presenza = ${formatFourStateLabel(data.coolingTowers.presente, data.naMotivi?.['ct_presente'])}, n. torri = ${data.coolingTowers.numeroTorri || 'non indicato'}, esercizio = ${plantLabel('esercizio', data.coolingTowers.esercizio)}, catasto regionale = ${formatFourStateLabel(data.coolingTowers.catastoRegionale)}`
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
  const surveyItems = surveyEvidenceForComponent(data, componentId);
  const surveyCritical = surveyItems.some((i) => i.critical);
  const hasAnyPositiveEvidence = sez7SiItems.length > 0 || frSiCount > 0 || sez8Measurements.length > 0 || surveyItems.length > 0;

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
  } else if (sez7NoItems.length > 0 || frNoItems.length > 0 || surveyCritical) {
    suggestedEsito = 'rilevato_parte';
  } else if (!hasAnyPositiveEvidence) {
    suggestedEsito = 'non_verificato';
  } else if (sez7UnverifiedCount > 0 || frUnverifiedCount > 0) {
    suggestedEsito = 'rilevato_parte';
  }

  // Il testo segue l'esito scelto dal tecnico; senza scelta, quello suggerito dai dati.
  const esitoTesto: Sez9Esito = esito || suggestedEsito;
  const name = `"${compDef.title}"`;
  const frList = compDef.frCodes.join(', ');
  // Note scritte dal tecnico in sopralluogo, anche sulle voci conformi o non applicabili.
  const sez7Note = (cod: string) => trimFinalStop(data.sez7Answers[cod]?.rilievoStatoDiFatto || '');
  const frNote = (code: string) => trimFinalStop(data.frAnswers[code]?.note || '');
  const positiveNotes = [
    ...sez7Codes.filter((cod) => data.sez7Answers[cod]?.risposta === 'SI' && sez7Note(cod)).map((cod) => `${sez7Note(cod)} (voce ${cod})`),
    ...compDef.frCodes.filter((c) => data.frAnswers[c]?.risposta === 'SI' && frNote(c)).map((c) => `${frNote(c)} (${c})`)
  ];
  const naNotes = [
    ...sez7Codes.filter((cod) => data.sez7Answers[cod]?.risposta === 'NA' && sez7Note(cod)).map((cod) => `${sez7Note(cod)} (voce ${cod})`),
    ...compDef.frCodes.filter((c) => data.frAnswers[c]?.risposta === 'NA' && frNote(c)).map((c) => `${frNote(c)} (${c})`)
  ];
  const details: string[] = [];
  if (positiveNotes.length > 0) {
    details.push(`Riscontri conformi annotati in sopralluogo: ${positiveNotes.join('; ')}.`);
  }
  if (sez7NoItems.length > 0) {
    const noDetails = sez7NoItems.map((item) => {
      const observed = data.sez7Answers[item.cod]?.rilievoStatoDiFatto?.trim();
      return observed
        ? `${trimFinalStop(observed)} (voce ${item.cod})`
        : `esito negativo della verifica «${trimFinalStop(item.domanda)}» (voce ${item.cod})`;
    });
    details.push(`Difformità rilevate in sopralluogo: ${noDetails.join('; ')}.`);
  }
  if (sez8Measurements.length > 0) {
    details.push(`Misure e riscontri di campo: ${sez8Measurements.map(trimFinalStop).join('; ')}.`);
  }
  if (surveyItems.length > 0) {
    details.push(`Dal rilievo della rete (Sez. 3.5): ${surveyItems.map((i) => trimFinalStop(i.text)).join('; ')}.`);
  }
  if (naNotes.length > 0) {
    details.push(`Voci non applicabili, con la motivazione annotata: ${naNotes.join('; ')}.`);
  }
  if (frNoItems.length > 0) {
    const frDetails = frNoItems.map((f) => {
      const note = data.frAnswers[f.code]?.note?.trim();
      return note ? `${f.code} (${trimFinalStop(note)})` : f.code;
    });
    details.push(
      `Fattori di rischio dell'Allegato 12 con esito negativo: ${frDetails.join('; ')}. L'adeguamento e il relativo monitoraggio sono riportati nel piano di autocontrollo.`
    );
  }
  const deviations = sez7NoItems.length > 0 || frNoItems.length > 0 || surveyCritical;
  const unverifiedSez7 = sez7Codes
    .filter((cod) => isUnverifiedState(data.sez7Answers[cod]?.risposta))
    .map((cod) => {
      const def = VRACU_SCHEMA.section7.find((i) => i.cod === cod);
      const why = sez7Note(cod);
      const label = def ? `«${trimFinalStop(def.domanda)}» (voce ${cod})` : `voce ${cod}`;
      return why ? `${label}: ${why}` : label;
    });

  const parts: string[] = [];
  const warnings: string[] = [];
  switch (esitoTesto) {
    case 'non_presente':
      parts.push(
        `Il componente ${name} non è presente nell'impianto idrico/aeraulico a servizio della struttura${frList ? `: i fattori di rischio correlati (${frList}) non sono applicabili` : ''}.`
      );
      if (naNotes.length > 0) parts.push(`Annotazioni del sopralluogo: ${naNotes.join('; ')}.`);
      if (hasAnyPositiveEvidence || sez7NoItems.length > 0 || frNoItems.length > 0) {
        warnings.push('hai indicato «componente non presente», ma per questo componente risultano rilievi o misure registrati: controlla l\'esito.');
      }
      break;
    case 'non_verificato':
      parts.push(
        `Il componente ${name} non è stato verificato nel corso del presente sopralluogo. In assenza di verifica${frList ? ` i fattori di rischio correlati (${frList})` : ' i fattori di rischio correlati'} restano da valutare e non possono essere considerati conformi: la verifica va programmata nel prossimo sopralluogo.`
      );
      {
        const why = [
          ...sez7Codes.filter((cod) => isUnverifiedState(data.sez7Answers[cod]?.risposta) && sez7Note(cod)).map((cod) => `${sez7Note(cod)} (voce ${cod})`),
          ...compDef.frCodes.filter((c) => isUnverifiedState(data.frAnswers[c]?.risposta) && frNote(c)).map((c) => `${frNote(c)} (${c})`)
        ];
        if (why.length > 0) parts.push(`Annotazioni del sopralluogo: ${why.join('; ')}.`);
      }
      if (hasAnyPositiveEvidence || sez7NoItems.length > 0 || frNoItems.length > 0) {
        warnings.push(`hai indicato «non verificato», ma i dati raccolti indicano «${SEZ9_ESITO_LABELS[suggestedEsito]}».`);
      }
      break;
    case 'non_rilevabile':
      parts.push(
        `Il componente ${name} è presente, ma in sopralluogo non è stato possibile rilevarlo direttamente (componente non accessibile o privo di punti di ispezione e di misura).`
      );
      if (details.length > 0) {
        parts.push('Sono disponibili soltanto i riscontri indiretti di seguito riportati.', ...details);
      }
      parts.push(
        `In mancanza di un rilievo diretto il rischio associato${frList ? ` ai fattori ${frList}` : ''} non può essere escluso: occorre rendere il componente ispezionabile o acquisire la documentazione tecnica e le registrazioni di manutenzione.`
      );
      break;
    case 'rilevato_parte':
      parts.push(`Il componente ${name} è stato rilevato solo in parte.`);
      if (unverifiedSez7.length > 0) {
        parts.push(`Non è stato possibile verificare: ${unverifiedSez7.join('; ')}.`);
      }
      parts.push(
        deviations
          ? `Nelle parti ispezionate sono stati riscontrati scostamenti rispetto allo stato corretto di riferimento.`
          : `Le parti ispezionate risultano conformi allo stato corretto di riferimento.`
      );
      parts.push(...details);
      parts.push('Il giudizio è limitato alle parti ispezionate; le parti non rilevate vanno completate nel prossimo sopralluogo.');
      break;
    default:
      parts.push(
        deviations
          ? `Il componente ${name} è stato rilevato in sopralluogo, con ispezione visiva, verifica documentale e misure di campo, e presenta scostamenti rispetto allo stato corretto di riferimento${frList ? ` (${frList})` : ''}.`
          : `Il componente ${name} è stato rilevato in sopralluogo, con ispezione visiva, verifica documentale e misure di campo: le voci verificate risultano allineate ai requisiti tecnici e normativi (D.Lgs. 18/2023 e Linee Guida 7 maggio 2015).`
      );
      parts.push(...details);
      if (sez7UnverifiedCount > 0 || frUnverifiedCount > 0) {
        warnings.push(`hai indicato «rilevato», ma restano ${sez7UnverifiedCount} voci di Sez. 7 e ${frUnverifiedCount} fattori di Sez. 5 non verificati: forse è «rilevato in parte».`);
      }
      if (!hasAnyPositiveEvidence && !deviations) {
        warnings.push('hai indicato «rilevato», ma per questo componente non risultano rilievi o misure registrati.');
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
    surveyItems,
    esitoTesto,
    warnings,
    deterministicParagraph: parts.join(' ')
  };
}

/** Frasi d'apertura che solo il generatore scrive (versione attuale e versioni precedenti). */
const GENERATED_OPENERS = [
  'è stato rilevato in sopralluogo, con ispezione visiva',
  'è stato rilevato solo in parte.',
  'è presente, ma in sopralluogo non è stato possibile rilevarlo direttamente',
  "non è presente nell'impianto idrico/aeraulico",
  'non è stato verificato nel corso del presente sopralluogo'
];
const LEGACY_GENERATED = [
  /^In sede di sopralluogo tecnico si accerta che il componente "/,
  /^Componente ".*" allo stato NON VERIFICATO:/,
  /^In sede di ispezione parziale sul componente "/,
  /^In sede di ispezione visiva, verifica documentale e rilievo strumentale per il componente "/,
  /^L'ispezione tecnica e le misure eseguite sul componente "/
];

/**
 * Il testo dello stato di fatto è ancora quello del generatore, quindi si può riscrivere
 * quando cambiano l'esito o i dati. Vale se il campo è vuoto, se coincide con l'ultimo testo
 * generato registrato, o se comincia con una frase che solo il generatore scrive
 * (testi generati prima che l'ultimo testo venisse registrato).
 */
export function isGeneratedStatoDiFatto(data: VracuChecklistData, componentId: string, text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  const state = data.sez9Components?.[componentId];
  if (state?.testoGenerato && state.testoGenerato.trim() === t) return true;
  const compDef = VRACU_SCHEMA.section9.find((c) => c.id === componentId);
  if (compDef) {
    const head = `Il componente "${compDef.title}" `;
    if (t.startsWith(head) && GENERATED_OPENERS.some((o) => t.slice(head.length).startsWith(o))) return true;
  }
  return LEGACY_GENERATED.some((r) => r.test(t));
}

/**
 * Sviluppo della rete idrica ricostruito dai rilievi (ISTISAN 22/32 § 5.4.2).
 * Il capitolo 5 della relazione elenca già fonte, materiali, serbatoi, bollitori e altri impianti:
 * questo testo aggiunge ciò che la tabella non racconta (base documentale, punto di consegna,
 * centrali per comparto, colonne, tratti a rischio di ristagno, dispositivi ai punti d'uso)
 * e scrive "non rilevato" invece di supporre.
 */
export function buildCapitolo5DeterministicText(data: VracuChecklistData): string {
  const g = data.general;
  const s = data.structure;
  const cw = data.coldWater;
  const hw = data.hotWater;
  const sez7 = (cod: string) => data.sez7Answers[cod];
  const note = (cod: string) => trimFinalStop(sez7(cod)?.rilievoStatoDiFatto || '');
  const list = (items: string[]) => items.filter(Boolean).join('; ');
  const paragraphs: string[] = [];

  // Base documentale del rilievo (LG 2015 pag. 33; ISTISAN 22/32 pag. 57)
  const docs = g.documentazioneConsegnata;
  const sources = [docs?.schemiIdraulici && 'gli schemi idraulici', docs?.planimetrie && 'le planimetrie'].filter(Boolean) as string[];
  const a2 = sez7('A2')?.risposta;
  const survey = hasPlantSurveyData(data.rilievoImpianto) ? data.rilievoImpianto : undefined;
  if (survey?.baseRilievo) {
    paragraphs.push(survey.baseRilievo === 'schemi_aggiornati'
      ? 'Lo sviluppo della rete descritto di seguito è ricostruito dagli schemi idraulici aggiornati, verificati in sopralluogo.'
      : survey.baseRilievo === 'schemi_non_aggiornati'
      ? 'Gli schemi idraulici disponibili non sono aggiornati: lo sviluppo della rete descritto di seguito li integra con quanto rilevato in sopralluogo e va verificato all’aggiornamento degli schemi.'
      : 'Non sono disponibili schemi idraulici della rete interna: lo sviluppo della rete descritto di seguito è ricostruito dal solo sopralluogo e va verificato quando gli schemi saranno disponibili.');
  } else if (a2 === 'NO') {
    paragraphs.push(`Non sono disponibili schemi idraulici aggiornati della rete interna (voce A2)${note('A2') ? `: ${note('A2')}` : ''}. Lo sviluppo della rete descritto di seguito è ricostruito dal solo sopralluogo e va verificato quando gli schemi saranno disponibili.`);
  } else if (a2 === 'SI' || sources.length) {
    paragraphs.push(`Lo sviluppo della rete descritto di seguito è ricostruito in sopralluogo e confrontato con ${sources.length ? sources.join(' e ') + ' consegnati' : 'gli schemi idraulici disponibili'}.`);
  } else {
    paragraphs.push('Lo sviluppo della rete descritto di seguito è ricostruito dal sopralluogo; la disponibilità di schemi idraulici aggiornati non è stata verificata.');
  }

  // Punto di consegna, trattamenti in ingresso e rete AFS
  const supply: string[] = [];
  const fonte = cw.fonte ? plantLabel('fonte', cw.fonte) : g.circuitoValutazione ? plantLabel('circuito', g.circuitoValutazione) : '';
  supply.push(fonte
    ? `Fonte di approvvigionamento: ${fonte}${g.circuitoSpecificare ? ` (${trimFinalStop(g.circuitoSpecificare)})` : ''}.`
    : 'La fonte di approvvigionamento non è stata rilevata.');
  const delivery = survey?.consegna;
  const deliveryDetails = delivery ? [
    delivery.ubicazione.trim() && trimFinalStop(delivery.ubicazione),
    delivery.contatore === 'SI' && 'contatore presente',
    delivery.contatore === 'NO' && 'contatore non individuato',
    delivery.valvolaNonRitorno === 'SI' && 'valvola di non ritorno installata',
    delivery.valvolaNonRitorno === 'NO' && 'valvola di non ritorno assente',
    delivery.pressurizzazione === 'SI' && 'gruppo di pressurizzazione presente'
  ].filter(Boolean) : [];
  const deliveryNote = delivery?.note.trim() ? `${trimFinalStop(delivery.note)}.` : '';
  if (deliveryDetails.length || deliveryNote) {
    supply.push([deliveryDetails.length ? `Punto di consegna: ${deliveryDetails.join(', ')}.` : 'Punto di consegna:', deliveryNote].filter(Boolean).join(' '));
  }
  else if (note('A1')) supply.push(`Punto di consegna: ${note('A1')}.`);
  else if (sez7('A1')?.risposta === 'NO') supply.push('Il punto di consegna non è risultato individuato o accessibile (voce A1).');
  const a11 = sez7('A11')?.risposta;
  if (a11 === 'SI') supply.push(`Al punto di consegna è installato il disconnettore${note('A11') ? ` (${note('A11')})` : ''}.`);
  else if (a11 === 'NO') supply.push(`Al punto di consegna non risulta installato il disconnettore previsto dal DM 25/2012${note('A11') ? ` (${note('A11')})` : ''}.`);
  if (s.sistemaDisinfezione === 'SI') {
    supply.push(`È presente un sistema di disinfezione in continuo${['automatico', 'manuale'].includes(s.dosaggioDisinfezione) ? ` con dosaggio ${plantLabel('dosaggio', s.dosaggioDisinfezione)}` : ''}.`);
  }
  const treatments = (data.filtriRows || []).filter((r) => r.componenteUbicazione || r.tipo);
  if (treatments.length) {
    supply.push(`Trattamenti installati: ${list(treatments.map((r) => `${r.tipo ? plantLabel('tipoTrattamento', r.tipo) : 'trattamento'}${r.componenteUbicazione ? ` (${trimFinalStop(r.componenteUbicazione)})` : ''}`))}.`);
  }
  if (cw.serbatoiRaccolta.startsWith('SI_')) {
    const kind = cw.serbatoiRaccolta === 'SI_ALTRO' ? trimFinalStop(cw.serbatoiRaccoltaAltroSpecificare || '') : plantLabel('serbatoi', cw.serbatoiRaccolta).replace(/^presenti,?\s*/, '');
    const details = [
      cw.capacitaTotale && `capacità complessiva ${cw.capacitaTotale} L`,
      ['SERIE', 'PARALLELO'].includes(cw.collegamentoIdraulico) && `collegati ${plantLabel('collegamento', cw.collegamentoIdraulico)}`
    ].filter(Boolean);
    supply.push(`La rete AFS comprende ${cw.numeroSerbatoi ? `${cw.numeroSerbatoi} serbatoi` : 'serbatoi'} di accumulo${kind ? ` ${kind}` : ''}${details.length ? ` (${details.join(', ')})` : ''}.`);
  } else if (cw.serbatoiRaccolta === 'NO') {
    supply.push('La rete AFS è alimentata direttamente, senza serbatoi di accumulo.');
  }
  paragraphs.push(supply.join(' '));

  // Produzione ACS per comparto
  const production: string[] = [];
  const generators = (hw.compartiGeneratori || []).filter((r) => r.compartoEdificio || r.generatore || r.utenzeServite);
  if (!isUnverifiedState(hw.modalitaProduzione) && hw.modalitaProduzione !== 'NA') {
    production.push(`L’ACS è prodotta prevalentemente con ${plantLabel('produzione', hw.modalitaProduzione)}.`);
  }
  for (const r of generators) {
    production.push(`${trimFinalStop(r.compartoEdificio || 'Comparto non indicato')}: ${trimFinalStop(r.generatore || 'generatore non indicato')}${r.utenzeServite ? `, a servizio di ${trimFinalStop(r.utenzeServite)}` : ''}.`);
  }
  if (hw.bollitoriAccumuloPresenti === 'SI') {
    const details = [
      hw.capacitaTotale && `capacità complessiva ${hw.capacitaTotale} L`,
      ['SERIE', 'PARALLELO'].includes(hw.collegamentoBollitori) && `collegati ${plantLabel('collegamento', hw.collegamentoBollitori)}`
    ].filter(Boolean);
    production.push(`Gli accumuli ACS sono ${hw.numeroBollitori ? hw.numeroBollitori : 'presenti'}${details.length ? ` (${details.join(', ')})` : ''}.`);
  }
  if (production.length) paragraphs.push(production.join(' '));
  else paragraphs.push('La produzione di ACS non è stata rilevata.');

  // Distribuzione, ricircolo e tratti a rischio di ristagno
  const network: string[] = [];
  const columns = (data.ricircoloRows || []).map((r) => trimFinalStop(r.colonnaMontante || '')).filter(Boolean);
  if (data.ricircoloNonPresente || hw.reteRicircoloPresente === 'NO') {
    network.push('La rete ACS è priva di ricircolo.');
  } else if (hw.reteRicircoloPresente === 'SI') {
    const footer = data.ricircoloFooter;
    const details = [
      footer.pompaRicircolo && `pompa ${plantLabel('pompa', footer.pompaRicircolo)}`,
      footer.valvoleBilanciamento && `valvole di bilanciamento ${plantLabel('valvole', footer.valvoleBilanciamento)}`
    ].filter(Boolean);
    network.push(`La distribuzione ACS è dotata di ricircolo${columns.length ? `; le colonne misurate sono ${columns.length} (${columns.join(', ')})` : ''}${details.length ? `, con ${details.join(' e ')}` : ''}.`);
  }
  const deadLegs = (data.ramiMortiRows || []).filter((r) => r.ubicazione || r.condizione);
  if (deadLegs.length) {
    network.push(`Tratti a rischio di ristagno censiti: ${list(deadLegs.map((r) => `${r.condizione ? plantLabel('condizioneTratto', r.condizione) : 'tratto'} ${trimFinalStop(r.ubicazione || 'ubicazione non indicata')}${r.linea ? ` (${r.linea})` : ''}`))}.`);
  } else if (sez7('B11')?.risposta === 'NO' && note('B11')) {
    network.push(`Tratti ACS non ricircolati: ${note('B11')}.`);
  }
  if (hw.terminaliPriviACS === 'presenti') {
    network.push(`Sono presenti terminali privi di ACS${hw.terminaliPriviQualiQuanti ? `: ${trimFinalStop(hw.terminaliPriviQualiQuanti)}` : ''}.`);
  }
  if (s.periodoEsercizio === 'stagionale') {
    network.push(`La struttura è in esercizio stagionale${s.stagionaleDa || s.stagionaleA ? ` (${[s.stagionaleDa, s.stagionaleA].filter(Boolean).join(' – ')})` : ''}: le reti restano ferme fuori stagione.`);
  }
  if (s.localiPrioritari === 'SI' && s.localiPrioritariQuali) {
    network.push(`Aree servite con utenza da tutelare: ${trimFinalStop(s.localiPrioritariQuali)}.`);
  }
  if (network.length) paragraphs.push(network.join(' '));

  // Rilievo strutturato: colonne, zone e punti d'uso, connessioni con reti non potabili
  if (survey) {
    const generatorName = (id: string) => {
      const gen = (hw.compartiGeneratori || []).find((r) => r.id === id);
      return gen ? trimFinalStop(gen.compartoEdificio || gen.generatore || '') : '';
    };
    const columns = survey.colonne.map((c) => {
      const details = [
        c.linea === 'ACS' && c.ricircolata === 'SI' && 'ricircolata',
        c.linea === 'ACS' && c.ricircolata === 'NO' && 'senza ricircolo',
        c.generatoreId && generatorName(c.generatoreId) && `centrale ACS ${generatorName(c.generatoreId)}`,
        c.edificio.trim() && trimFinalStop(c.edificio),
        c.pianiServiti.trim() && `piani ${trimFinalStop(c.pianiServiti)}`
      ].filter(Boolean);
      return `${columnLabel(c)}${details.length ? ` (${details.join(', ')})` : ''}`;
    });
    if (columns.length) paragraphs.push(`Colonne montanti rilevate: ${list(columns)}.`);

    const zones = survey.zone.map((z) => {
      const served = z.colonneIds
        .map((id) => survey.colonne.find((c) => c.id === id))
        .filter((c): c is NonNullable<typeof c> => !!c)
        .map((c) => c.codice.trim() || c.linea)
        .filter(Boolean);
      const details = [
        z.uso && ZONE_USE_LABELS[z.uso],
        z.utenzaFragile && 'utenza fragile',
        served.length && `colonne ${served.join(', ')}`,
        pointsOfUseText(z),
        z.rompigetto === 'SI' && 'rompigetto installati',
        z.filtriPuntoUso === 'SI' && 'filtri al punto d’uso installati',
        z.note.trim() && trimFinalStop(z.note)
      ].filter(Boolean);
      return `${zoneLabel(z)}${details.length ? `: ${details.join(', ')}` : ''}`;
    });
    if (zones.length) paragraphs.push(`Zone servite e punti d’uso: ${list(zones)}.`);
    const lowUse = survey.zone.filter((z) => z.uso === 'intermittente' || z.uso === 'stagionale');
    if (lowUse.length) {
      paragraphs.push(`Sono a rischio di ristagno per uso non continuativo: ${lowUse.map(zoneLabel).join(', ')}.`);
    }

    const links = survey.connessioni.map((x) => {
      const backflow = x.antiriflusso === 'SI' ? 'con dispositivo antiriflusso' : x.antiriflusso === 'NO' ? 'senza dispositivo antiriflusso' : 'dispositivo antiriflusso non verificato';
      return `${NETWORK_LABELS[x.rete]}${x.descrizione.trim() ? ` (${trimFinalStop(x.descrizione)})` : ''}, ${backflow}`;
    });
    if (links.length) paragraphs.push(`Connessioni della rete potabile con altre reti: ${list(links)}.`);
  }

  // Dispositivi ai punti d'uso
  const tmv = data.tmvAudit;
  const devices = (tmv?.devices || []).filter((d) => d.ubicazione || d.tipologia);
  if (tmv?.presente === 'SI' && devices.length) {
    paragraphs.push(`Ai punti d’uso sono installati ${devices.length} dispositivi di miscelazione termostatica: ${list(devices.map((d) => `${plantLabel('tmv', d.tipologia)}${d.ubicazione ? ` (${trimFinalStop(d.ubicazione)})` : ''}`))}.`);
  } else if (tmv?.presente === 'NO') {
    paragraphs.push('Ai punti d’uso non sono installati dispositivi di miscelazione termostatica.');
  }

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
  const defaultOrdLimit = getDefaultLegionellaLimit(
    s.tabellaRiferimento || 'TABELLA_6',
    s.repartiCriticiPartoAcqua,
    t,
    s.legionellaMetodoLoDUfcL
  );
  const legionellaRows = (data.legionellaRows || []).filter(
    (r) => (r.puntoPrelievo && r.puntoPrelievo.trim() !== '') || (r.valoreRilevato && r.valoreRilevato.trim() !== '')
  );
  const hasLegionellaPos = legionellaRows.some(
    (r) =>
      evaluateSampleConformity(r.valoreRilevato || '', r.limiteRiferimento || defaultOrdLimit, false, t, {
        lod: r.metodoLoDUfcL ?? s.legionellaMetodoLoDUfcL ?? null
      }) === 'superamento'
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
  const leadExceeded =
    calculateLeadAssessment(data.leadRows || [], {
      referenceDate: data.general?.dataSopralluogo
    }).campioniSuperamento > 0;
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
      riferimentoNormativo: 'D.Lgs. 18/2023 (All. I Parte D, All. VIII) · ISTISAN 22/32',
      obbligatorio: false
    });
  }

  // --------------------------------------------------------------------------
  // 7. APPLICAZIONE OVERRIDE TECNICI (ESCLUSIONI MOTIVATE + NOTE) & STATO ESECUZIONE
  //    Distingue nettamente PIANO PROGRAMMATO vs CAMPIONI REALMENTE PRELEVATI
  // --------------------------------------------------------------------------
  const overrides = inputs.overridePuntiTecnico || {};
  const legRows = data.legionellaRows || [];
  const coverage = fieldPlanCoverage(data.schedaCampo);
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

    const coveredBy = pt.circuito ? coverage.get(pt.id)?.[pt.circuito] : undefined;
    const matchedRow = legRows.find(
      (r) =>
        r.id === coveredBy ||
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

  const frequency = impiantiAssenti
    ? derived.configurazioneIncompleta
      ? {
          label: 'Da definire (configurazione incompleta)', months: null, minimum: 'Da definire',
          basis: 'Occorre completare la descrizione degli impianti.'
        }
      : {
          label: 'Non applicabile (impianti assenti)', months: null, minimum: 'Non applicabile',
          basis: 'Nessun impianto idrico o speciale a rischio presente nella configurazione corrente.'
        }
    : monitoringFrequency(data, {
        positives: lotPrev.sogliaSuperata || lotPrev.positiviConta > 0,
        vulnerable: inputs.repartiCriticiPresenti,
        whirlpools: inputs.numeroVascheIdromassaggio > 0,
        towers: inputs.numeroTorriEvaporative > 0
      });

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
    frequenzaMonitoraggio: frequency.label,
    motivazioneFrequenza: frequency.basis,
    frequenzaMinima: frequency.minimum,
    frequenzaMesi: frequency.months,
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

  const coverage = fieldPlanCoverage(data.schedaCampo);
  const rowIds = new Set(filledRows.map((r) => r.id));
  for (const pt of eligiblePoints) {
    const coveredBy = pt.circuito ? coverage.get(pt.id)?.[pt.circuito] : undefined;
    if (coveredBy && rowIds.has(coveredBy)) continue;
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

    const activeLeadCriterion = resolveLeadNormativeCriterion(data.general?.dataSopralluogo);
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
        limiteUgL: `${activeLeadCriterion.valoreParametricoUgL} µg/L`,
        esitoConformita: 'in_attesa',
        noteAzioni: `Campionamento programmato (${activeLeadCriterion.fonte} — ${activeLeadCriterion.etichettaLimite})`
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

export const LEGACY_CLASS_MIGRATION = 'Valore storico CLASSE_E migrato automaticamente allo stato interno NON_CLASSIFICATO (la Classe E non è prevista dall\'Allegato VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025).';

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
        ? LEGACY_CLASS_MIGRATION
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
      'L’edificio non rientra nelle classi prioritarie da A a D dell’Allegato VIII. Restano applicabili i requisiti generali di qualità dell’acqua previsti dal D.Lgs. 18/2023 e, ove pertinenti, gli obblighi in materia di sicurezza sul lavoro previsti dal D.Lgs. 81/2008.'
    ];
    raccomandazioni = [
      'Si raccomandano la verifica periodica dello stato di manutenzione della rete idrica interna e la registrazione degli interventi in funzione del rischio valutato.'
    ];
    riferimentoNormativo =
      'D.Lgs. 18/2023, come modificato dal D.Lgs. 102/2025, Allegato VIII — Edificio non prioritario';
  } else if (classeNormativa === 'NON_CLASSIFICATO') {
    obblighiApplicabili = [];
    raccomandazioni = [
      'La classificazione richiede la verifica della destinazione d’uso dell’edificio rispetto alle categorie dell’Allegato VIII.'
    ];
    riferimentoNormativo =
      'D.Lgs. 18/2023, come modificato dal D.Lgs. 102/2025, Allegato VIII — Classificazione da verificare';
  }

  if (isPenitentiary) {
    condizioniParticolari.push(
      'Gli istituti penitenziari rientrano nella Classe C. La nota dell’Allegato VIII prevede la possibilità di applicare almeno le azioni della Classe D quando quelle della Classe C non risultino sostenibili con mezzi appropriati.'
    );
    if (penitenziarioDerogaClasseD) {
      const classeDDef = PRIORITY_CLASSES_ALLEGATO_VIII.find((c) => c.id === 'CLASSE_D')!;
      obblighiApplicabili = [...classeDDef.obblighiApplicabili];
      raccomandazioni = [
        'Si raccomanda l’adozione di un piano di autocontrollo degli impianti idrici interni.'
      ];
      condizioniParticolari.push(
        'Il tecnico ha indicato l’applicazione delle azioni minime della Classe D, ferma restando la classificazione in Classe C. Tale scelta richiede una motivazione tecnica documentata.'
      );
    }
  } else if (classeNormativa === 'CLASSE_C' && classDef?.condizioniParticolari) {
    condizioniParticolari.push(classDef.condizioniParticolari);
  }

  if (migrataDaStoricoClasseE) {
    condizioniParticolari.push(
      'La Classe E indicata nella documentazione precedente non è prevista dall’Allegato VIII.'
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






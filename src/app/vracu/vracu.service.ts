import { reviewFrequency } from './vracu.frequencies';
import { normalizePlantSurvey } from './vracu.plant-survey';
import { normalizeFieldSheet } from './vracu.field-points';
import { alignToDeclaration, answerHints, applyAnswerHints, applyDeclaredAnswers, declarationConflicts, type AnswerHint, type DeclarationConflict } from './vracu.declared-answers';
import {
  applyNoteSuggestion, currentAnswer, currentNote, noteAfterAnswerChange, noteFacts, noteSuggestions, refreshTmvNotes, toggleNotePhrase,
  type NoteSuggestions, type NoteTarget
} from './vracu.note-suggestions';
import { syncFieldPlants } from './vracu.field-sheet';
import { withConfirmedPrescriptions } from './vracu-report-actions';
import type { NonConformityRecord } from './management/vracu-management.types';
import type { ReportSectionId } from './vracu-report-sections';
import { computed, effect, Injectable, signal } from '@angular/core';
import {
  FindingSeverity,
  AlertThresholdsPreferences,
  ArchivedSurveySummary,
  BeforeInstallPromptEvent,
  CloudSurveySummary,
  CorrectiveActionPriority,
  CrossConsistencyCheckResult,
  CrossConsistencyReport,
  CustomSamplingPointInput,
  DiagnosticIssue,
  DisinfectionKinetics,
  FourState,
  IstisanRiskAssessment,
  LeadSamplingAssessment,
  LotPrevalenceAssessment,
  MaterialBiocideCompatibilityItem,
  MultiPlantAnalyticalEvaluation,
  PlantPresenceFourState,
  PriorityClass,
  PriorityClassificationSummary,
  PriorityStructureSubtype,
  ReportTextScope,
  RiskEvaluation,
  SamplingCalculatorConfig,
  SamplingPointsPlan,
  SelectedCorrectiveAction,
  ThreeStageRiskNode,
  TmvAuditData,
  TmvDeviceRow,
  TmvMaintenanceEvaluation,
  UncompiledFieldItem,
  VracuChecklistData,
  VracuPhoto,
  VracuSnapshot,
  VracuTemplateType,
  type WorkerExposure
} from './vracu.types';
import { workerExposure } from './vracu.workers';
import {
  applySection8AutoRules,
  applyStructuralTemplate,
  applyTmvCorrelationToThreeStageNodes,
  areAlertThresholdsDefault,
  buildCapitolo5DeterministicText,
  buildComponentStatoDiFattoContext,
  isGeneratedStatoDiFatto,
  SEZ9_ESITO_LABELS,
  type Sez9Esito,
  calculateDisinfectionKinetics,
  calculateIstisanRisk,
  calculateLeadAssessment,
  calculateLotPrevalence,
  calculatePlantRisk,
  calculateSamplingPointsPlan,
  collectUncompiledFields,
  createBlankResetChecklistData,
  createDefaultSamplingCalculatorConfig,
  createDefaultThreeStageNodes,
  createDefaultTmvAuditData,
  createDemoChecklistData,
  createEmptyThreeStageNode,
  createInitialChecklistData,
  deriveSamplingInputsFromSurvey,
  evaluateAnalyticalResultsForSurvey,
  evaluateCrossConsistencyChecks,
  evaluateMaterialBiocideCompatibility,
  evaluateStructurePriorityClassification,
  evaluateTmvMaintenance,
  getDefaultLegionellaLimit,
  getDidacticExampleThreeStageNodes,
  getRecommendedCorrectiveActionIds,
  isHealthcareFacility,
  isUnverifiedState,
  migrateLegacyStructureData,
  normalizeLeadPipeState,
  normalizePriorityClass,
  classificationReason,
  proposePriorityClassForStructure,
  refreshStatiDiFatto,
  recalculateSurveyForAlertThresholds,
  recalculateThreeStageNode,
  resolveCasesPresence,
  resolveConfirmationState,
  sanitizeAlertThresholds,
  syncPlantPresence,
  validateSurveyState
} from './vracu.logic';
import {
  CORRECTIVE_ACTIONS_CATALOG,
  DEFAULT_ALERT_THRESHOLDS,
  PRIORITY_STRUCTURE_SUBTYPES,
  VRACU_SCHEMA
} from './vracu.constants';
import {
  actionProposals, actionsToReview, createSelectedActionFromCatalog, forgetRejectedAction, isActionRejected,
  openActionProposals, reconfirmAction, rejectActionProposal
} from './vracu.actions';
import { effectiveExclusions, included, isExtract, toggleReportItem, PDF_TITLES } from './vracu.sections';
import { reviewFinalReport } from './vracu.final-check';
import { mergeCards, renameCard, splitFinding, type CriticalityCard } from './vracu.cards';
import { isMitigating } from './vracu.findings';
import { actionFromEvent } from './vracu.prescriptions';
import { updateNaReason } from './vracu.na-review';
import { reportOutline } from './vracu.final-report';
import { isDefaultReportStyle, normalizeReportStyle, type ReportStyle } from './vracu.report-style';
import {
  canonicalReferences, isDefaultReportOrder, moveInOrder, orderedOutline, reportNumbering
} from './vracu.report-order';
import {
  BUILT_IN_REPORT_PROFILES, parseReportProfiles, profileFromSurvey, REPORT_PROFILES_STORAGE_KEY, type ReportProfile
} from './vracu.report-profiles';
import { applyQualityFix, qualityFixes, undoQualityFix, type QualityFix } from './vracu.quality-fixes';
import { IS_STANDALONE_HTML } from '../standalone-html';
import type { ExcelExportOptions } from './vracu.excel';
import {
  createFollowUpSurvey, CROSS_CHECK_RULESET, IssuedSurveyRevision, findRevisionByFileHash, sameSurveyRevision, sha256Hex,
  surveyRevisionSnapshot
} from './vracu-workflow';
import { removeStoredAnalyses } from './vracu.lab-reports';
import { applyIstisanAutoProposals, confirmIstisanNode } from './vracu.istisan-auto';
import { generateStandaloneHtml } from './vracu.html-export';
import {
  resetScopeReportTextOverrides,
  resetSingleReportTextOverride,
  setReportTextOverrideValue
} from './vracu.report-text';
import {
  buildOfflineExportBundle,
  createBrowserOfflineRepository,
  OfflineStorageStats,
  isIdbAssetRef,
  stripHeavyMediaForLocalStorageFallback,
  buildLightLocalStorageMirror,
  SyncQueueEntry,
  SyncQueueRunResult,
  VracuOfflineRepository
} from './vracu.indexeddb';
import { validateArchive, verifyArchiveIndex } from './vracu.archive';
import {
  loadBackupRecord, loadManagementChangedAt, markManagementChanged, saveBackupRecord, type VracuBackupRecord
} from './vracu.backup-record';
import type { ManagementOverlayStore } from './management/vracu-management.types';

const CLOUD_ACCOUNT_KEY = 'vracu_cloud_account_v1';
const LOCAL_STORAGE_KEY = 'vracu_checklist_current_v1';
const SNAPSHOTS_STORAGE_KEY = 'vracu_history_snapshots_v1';
const ARCHIVE_STORAGE_KEY = 'vracu_surveys_archive_v1';
const ALERT_THRESHOLDS_STORAGE_KEY = 'vracu_alert_thresholds_v1';
const SURVEY_PREFIX = 'vracu_survey_';
const MAX_SNAPSHOTS = 15;

/**
 * Issued Word/PDF files are already in IndexedDB and never change: keep them out of the
 * synchronous localStorage copy, which is rewritten at every pause while typing.
 * The repository takes them back from the stored record when this copy is saved again.
 */
function withoutIssuedDocuments<T extends VracuChecklistData>(survey: T): T {
  if (!survey.issuedRevisions?.length) return survey;
  return { ...survey, issuedRevisions: survey.issuedRevisions.map(revision => ({ ...revision, wordBase64: '', pdfBase64: undefined })) };
}

@Injectable({
  providedIn: 'root'
})
export class VracuService {
  readonly activeSection = signal<string>('sec-5'); // Default to section 5 or overview
  readonly isGuideModalOpen = signal<boolean>(false);
  readonly isReportPreviewModalOpen = signal<boolean>(false);
  readonly isWordPreviewModalOpen = signal<boolean>(false);
  readonly isDiagnosticPanelOpen = signal<boolean>(false);
  readonly isSnapshotModalOpen = signal<boolean>(false);
  readonly isCloudModalOpen = signal<boolean>(false);
  readonly isExcelModalOpen = signal<boolean>(false);
  readonly isArchiveModalOpen = signal<boolean>(false);
  readonly isTemplateModalOpen = signal<boolean>(false);
  readonly isPhotoModalOpen = signal<boolean>(false);
  readonly isUniversalPcModalOpen = signal<boolean>(false);
  readonly isResetConfirmModalOpen = signal<boolean>(false);
  readonly isSettingsModalOpen = signal<boolean>(false);
  readonly deferredInstallPrompt = signal<BeforeInstallPromptEvent | null>(null);
  readonly isPwaInstalled = signal<boolean>(false);
  readonly canInstallPwa = computed<boolean>(() => !!this.deferredInstallPrompt());
  readonly activePhoto = signal<VracuPhoto | null>(null);
  readonly archivedSurveys = signal<ArchivedSurveySummary[]>([]);
  readonly archiveRevision = signal<number>(0);
  /** Last complete archive backup (manual or automatic). */
  readonly lastBackup = signal<VracuBackupRecord | null>(loadBackupRecord());
  /** Last change to the management data (clients, NC, register), for the backup reminder. */
  readonly managementChangedAt = signal<string | null>(loadManagementChangedAt());
  readonly isPristineEmptyDraft = signal<boolean>(false);
  readonly isTableView81 = signal<'table' | 'cards'>(
    typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches ? 'cards' : 'table'
  );
  readonly isTableView86 = signal<'table' | 'cards'>('table');
  readonly isCloudSyncing = signal<boolean>(false);
  /** Cloud needs the Node server; the HTML and Windows offline editions never reach it. */
  get serverCloudAvailable(): boolean { return !this.localMode; }
  readonly cloudSurveys = signal<CloudSurveySummary[]>([]);
  readonly cloudAccount = signal<string | null>(null);
  readonly cloudSyncError = signal<string>('');
  readonly saveMessage = signal<string>('');
  readonly toastType = signal<'success' | 'error' | 'warning'>('success');
  readonly pendingConfirm = signal<{
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDanger?: boolean;
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
  } | null>(null);
  readonly saveStatus = signal<'saved' | 'saving' | 'error' | 'idle'>('idle');
  readonly lastSavedTimestamp = signal<string>('');
  readonly autoSaveIntervalSec = signal<number>(30); // 15, 30, 60 seconds
  readonly isAutoSaveActive = signal<boolean>(true);
  readonly snapshots = signal<VracuSnapshot[]>([]);
  readonly isStandaloneHtml = IS_STANDALONE_HTML;
  private readonly localMode = this.isStandaloneHtml || (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-vr-local'));
  readonly isOnline = signal<boolean>(!this.localMode && (typeof navigator !== 'undefined' ? navigator.onLine : true));
  readonly collapsedSections = signal<Record<string, boolean>>({});
  readonly generatingComponentId = signal<string | null>(null);
  readonly isGeneratingAllComponents = signal<boolean>(false);
  readonly isGeneratingCap5 = signal<boolean>(false);
  /** Testo generato in attesa di conferma, quando il campo contiene già un testo diverso. */
  readonly generatedProposal = signal<{ target: string; text: string; esito?: Sez9Esito } | null>(null);

  // IndexedDB Offline Persistence & Sync Queue State
  readonly offlineRepo: VracuOfflineRepository = createBrowserOfflineRepository();
  readonly idbReady = signal<boolean>(false);
  readonly idbSupported = signal<boolean>(this.offlineRepo.isSupported);
  readonly pendingSyncQueue = signal<SyncQueueEntry[]>([]);
  readonly pendingSyncCount = computed<number>(() => this.pendingSyncQueue().length);
  readonly autoSyncOnReconnect = signal<boolean>(true);
  readonly lastCloudSyncTimestamp = signal<string>('');
  readonly offlineBannerDismissed = signal<boolean>(false);
  readonly storageStats = signal<OfflineStorageStats>({
    supported: this.offlineRepo.isSupported,
    ready: false,
    assessmentsCount: 0,
    photosCount: 0,
    signaturesCount: 0,
    snapshotsCount: 0,
    pendingSyncCount: 0,
    mediaTotalBytes: 0,
    estimatedUsageBytes: null,
    estimatedQuotaBytes: null,
    persistedGranted: null,
    lastUpdatedAt: ''
  });

  // In-memory hydrated mirror of IndexedDB surveys so synchronous computed signals stay instant
  private readonly hydratedSurveysMap = new Map<string, VracuChecklistData>();
  private idbWriteChain: Promise<void> = Promise.resolve();

  // Persisted Custom Alert Threshold Preferences (Temperature & Legionella concentrations)
  readonly alertThresholds = signal<AlertThresholdsPreferences>(this.loadAlertThresholds());
  readonly hasCustomAlertThresholds = computed<boolean>(() => !areAlertThresholdsDefault(this.alertThresholds()));

  // Form State Signal initialized with local storage or initial defaults
  readonly data = signal<VracuChecklistData>(this.loadInitialData());
  private readonly reportFindingsReader = signal<(data: VracuChecklistData) => readonly NonConformityRecord[]>(() => []);
  readonly reportData = computed(() => {
    const current = this.data();
    return withConfirmedPrescriptions(current, this.reportFindingsReader()(current));
  });

  connectReportFindings(reader: (data: VracuChecklistData) => readonly NonConformityRecord[]): void {
    this.reportFindingsReader.set(reader);
  }

  private autoSaveTimer: ReturnType<typeof setInterval> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private lastLocalSaveRevision = 0;
  private lastAutosavedData: VracuChecklistData | null = null;
  private observedData: VracuChecklistData | null = null;
  private lastPeriodicSnapshotJson = '';

  toggleSection(sectionId: string): void {
    this.collapsedSections.update((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  }

  isSectionCollapsed(sectionId: string): boolean {
    return !!this.collapsedSections()[sectionId];
  }

  expandAllSections(): void {
    this.collapsedSections.set({});
    this.showSaveNotification('Tutte le sezioni sono ora espanse.');
  }

  collapseAllSections(): void {
    const all: Record<string, boolean> = {
      'sec-0': true,
      'sec-1': true,
      'sec-2': true,
      'sec-campo': true,
      'sec-3': true,
      'sec-4': true,
      'sec-5': true,
      'sec-6': true,
      'sec-7': true,
      'sec-8': true,
      'sec-campionamento': true,
      'sec-tmv': true,
      'sec-9': true,
      'sec-10': true,
      'sec-nc': true,
      'sec-azioni': true,
      'sec-11': true
    };
    this.collapsedSections.set(all);
    this.showSaveNotification('Tutte le sezioni sono ora compresse.');
  }

  setSectionCollapsed(sectionId: string, collapsed: boolean): void {
    this.collapsedSections.update((prev) => ({
      ...prev,
      [sectionId]: collapsed
    }));
  }

  readonly recommendedActionIds = computed<string[]>(() => {
    return getRecommendedCorrectiveActionIds(this.data(), this.alertThresholds());
  });

  /** Rilievi che giustificano ogni proposta, per mostrarli accanto all'azione. */
  readonly actionOrigins = computed(() => actionProposals(this.data(), this.alertThresholds()));
  /**
   * Proposte ancora da decidere: né nel piano né respinte. Se una criticità si può gestire con una misura mitigante
   * sceglie il tecnico: l'intervento non si aggiunge in automatico.
   */
  readonly openActionIds = computed(() => {
    // In una scheda unita l'intervento già scelto gestisce anche gli altri rilievi: proporne un secondo creerebbe un doppione.
    const optional = new Set(this.finalReview().findings.filter((f) => f.bastano.length || (f.gruppo !== undefined && f.azioni.length)).map((f) => f.key));
    return new Set(openActionProposals(this.data(), this.alertThresholds())
      .filter(({ origini }) => origini.some((o) => !optional.has(o.key))).map((x) => x.item.id));
  });
  readonly rejectedActionIds = computed(() => new Set(
    [...this.actionOrigins()].filter(([id, origins]) => isActionRejected(this.data(), id, origins)).map(([id]) => id)
  ));
  readonly actionReviews = computed(() => new Map(
    actionsToReview(this.data(), this.alertThresholds()).map((x) => [x.action.id, x] as const)
  ));

  readonly selectedCorrectiveActions = computed<SelectedCorrectiveAction[]>(() => {
    return this.data().selectedCorrectiveActions || [];
  });

  /** Esempi didattici ad esclusivo uso dimostrativo (sezione separata ESEMPI DIMOSTRATIVI). Mai inclusi in data, Word o DVR reale. */
  readonly didacticThreeStageExamples: ThreeStageRiskNode[] = getDidacticExampleThreeStageNodes();

  // Real-time risk evaluation computed for each plant separately (strict Allegato 12 LG 7 maggio 2015)
  readonly riskAf = computed<RiskEvaluation>(() => {
    return calculatePlantRisk('FR_AF', this.data().frAnswers, true);
  });

  readonly riskAc = computed<RiskEvaluation>(() => {
    return calculatePlantRisk('FR_AC', this.data().frAnswers, true);
  });

  readonly riskTc = computed<RiskEvaluation>(() => {
    return calculatePlantRisk('FR_TC', this.data().frAnswers, this.data().coolingTowers.presente);
  });

  readonly riskIa = computed<RiskEvaluation>(() => {
    return calculatePlantRisk('FR_IA', this.data().frAnswers, this.data().aeraulic.presente);
  });

  readonly riskAltri = computed<RiskEvaluation>(() => {
    const p = this.data().otherPlantsPresence;
    const states = [p.riuniti, p.piscine, p.vasche, p.irrigazione, p.fontane];
    const presence: PlantPresenceFourState = states.includes('presente')
      ? 'presente'
      : states.some((s) => !s || s === 'non_verificato')
      ? 'non_verificato'
      : states.includes('na')
      ? 'na'
      : 'assente';
    return calculatePlantRisk('FR_ALTRI', this.data().frAnswers, presence);
  });

  // Global Risk Assessment according to Rapporti ISTISAN 22/32 & D.Lgs. 18/2023
  readonly istisanRisk = computed<IstisanRiskAssessment>(() => {
    return calculateIstisanRisk(this.data(), this.alertThresholds());
  });

  // Valutazione classificazione edificio prioritario (Allegato VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025)
  readonly priorityClassification = computed<PriorityClassificationSummary>(() => {
    return evaluateStructurePriorityClassification(this.data());
  });

  // Valutazione analitica multi-impianto secondo LG 2015 (Tab. 6, 7, 8, 11 ed esclusione < LoD reparti critici/parto in acqua)
  readonly analyticalEvaluation = computed<MultiPlantAnalyticalEvaluation>(() => {
    return evaluateAnalyticalResultsForSurvey(this.data(), this.alertThresholds());
  });

  // Prevalenza e interpretazione del lotto microbiologico (analisi registrate)
  readonly lotPrevalence = computed<LotPrevalenceAssessment>(() => {
    const d = this.data();
    return calculateLotPrevalence(
      d.legionellaRows,
      d.structure.tabellaRiferimento || 'TABELLA_6',
      normalizePriorityClass(d.structure.classePriorita),
      this.alertThresholds(),
      {
        presenzaCasi: resolveCasesPresence(d),
        confermaRisultato: resolveConfirmationState(d),
        repartiCriticiPartoAcqua: d.structure.repartiCriticiPartoAcqua,
        metodoLoDUfcL: d.structure.legionellaMetodoLoDUfcL,
        isSanitaria: isHealthcareFacility(d)
      }
    );
  });

  // Valutazione campionamento Piombo (Pb) a primo getto (D.Lgs. 18/2023 & D.Lgs. 102/2025)
  readonly leadAssessment = computed<LeadSamplingAssessment>(() => {
    const d = this.data();
    return calculateLeadAssessment(d.leadRows || [], {
      referenceDate: d.general?.dataSopralluogo
    });
  });

  // Calcolo automatico del numero e della tipologia di punti di campionamento (LG 2015 / ISTISAN 22/32 / D.Lgs. 18/2023)
  readonly samplingPlan = computed<SamplingPointsPlan>(() => {
    return calculateSamplingPointsPlan(this.data(), this.alertThresholds());
  });

  readonly reviewFrequency = computed(() => reviewFrequency(this.data()));

  // Valutazione e correlazione Check-list manutenzione valvole termostatiche (TMV) e miscelatori
  readonly tmvEvaluation = computed<TmvMaintenanceEvaluation>(() => {
    return evaluateTmvMaintenance(this.data(), this.alertThresholds());
  });

  // Compatibilità materiali-biocidi (Sezione 2 e Sezione 3 vs Sezione 8.4)
  readonly materialCompatibility = computed<MaterialBiocideCompatibilityItem[]>(() => {
    const d = this.data();
    const materials: string[] = [];
    if (d.coldWater?.materialeCondutture?.acciaioZincato) materials.push('Acciaio zincato');
    if (d.coldWater?.materialeCondutture?.rame) materials.push('Rame');
    if (d.coldWater?.materialeCondutture?.multistrato) materials.push('Multistrato');
    if (d.coldWater?.materialeCondutture?.pePpr) materials.push('PE / PP-R');
    if (d.coldWater?.materialeCondutture?.altro && d.coldWater?.materialeCondutture?.altroSpecificare) {
      materials.push(d.coldWater.materialeCondutture.altroSpecificare);
    }
    if (d.coldWater?.presenzaTubazioniPiombo === 'accertata' || d.hotWater?.presenzaTubazioniPiombo === 'accertata') {
      materials.push('Piombo');
    }

    const biocideName =
      d.disinfectionKinetics?.agenteDisinfettante === 'ipoclorito_sodio'
        ? 'Ipoclorito di sodio'
        : d.disinfectionKinetics?.agenteDisinfettante === 'biossido_cloro'
        ? 'Biossido di cloro'
        : d.disinfectionKinetics?.agenteDisinfettante === 'perossido_argento'
        ? 'Perossido di idrogeno e ioni argento'
        : d.disinfectionKinetics?.agenteDisinfettante === 'cloro_gas'
        ? 'Cloro gas'
        : d.structure?.remfa?.tipoBiocida || 'Biocida';

    return evaluateMaterialBiocideCompatibility(materials, biocideName);
  });

  // Automatic Cross-Consistency Engine (Section 11 + Pre-Delivery Gate)
  readonly crossConsistencyReport = computed<CrossConsistencyReport>(() => {
    return evaluateCrossConsistencyChecks(this.reportData(), this.alertThresholds());
  });

  readonly deliveryBlockers = computed<CrossConsistencyCheckResult[]>(() => {
    return this.crossConsistencyReport().blockingReasons;
  });

  readonly hasDeliveryBlockers = computed<boolean>(() => {
    return !this.crossConsistencyReport().canDeliver;
  });

  readonly deliveryBlockModalRequest = signal<{
    exportFormat: 'PDF' | 'Word (.docx)' | 'HTML';
    blockers: CrossConsistencyCheckResult[];
  } | null>(null);

  dismissDeliveryBlockModal(): void {
    this.deliveryBlockModalRequest.set(null);
  }

  openDeliveryBlockModal(exportFormat: 'PDF' | 'Word (.docx)' | 'HTML' = 'Word (.docx)'): void {
    const blockers = this.deliveryBlockers();
    if (blockers.length > 0) {
      this.deliveryBlockModalRequest.set({ exportFormat, blockers });
    }
  }

  /** Ferma solo l'emissione del definitivo. Le bozze restano sempre esportabili e sono marcate come tali. */
  private guardFinalIssue(): boolean {
    const blockers = this.deliveryBlockers();
    if (blockers.length > 0) {
      this.deliveryBlockModalRequest.set({ exportFormat: 'Word (.docx)', blockers });
      this.showSaveNotification(
        `Emissione bloccata: risolvi ${blockers.length} ${blockers.length === 1 ? 'incoerenza bloccante' : 'incoerenze bloccanti'}. La bozza resta esportabile.`,
        'error'
      );
      return false;
    }
    return true;
  }

  // Diagnostic issues
  readonly diagnosticIssues = computed<DiagnosticIssue[]>(() => {
    return validateSurveyState(this.data(), this.alertThresholds());
  });

  readonly errorCount = computed<number>(() => {
    return this.diagnosticIssues().filter((i) => i.severity === 'ERROR').length;
  });

  readonly warningCount = computed<number>(() => {
    return this.diagnosticIssues().filter((i) => i.severity === 'WARNING').length;
  });

  // Uncompiled fields alert tracking (mandatory general/GIDI/classification, Non verificato, missing signatures)
  readonly uncompiledFields = computed<UncompiledFieldItem[]>(() => {
    return collectUncompiledFields(this.data());
  });

  readonly uncompiledCount = computed<number>(() => {
    return this.uncompiledFields().length;
  });

  /** Campi vuoti che non tengono la relazione in bozza: gli altri sono già nell'avviso dei dati mancanti. */
  readonly otherUncompiledFields = computed<UncompiledFieldItem[]>(() => {
    const listed = new Set(this.finalReview().reasons.map(r => r.targetId).filter(Boolean));
    return this.uncompiledFields().filter(item => !item.targetId || !listed.has(item.targetId));
  });

  readonly uncompiledCategoryCounts = computed(() => {
    const list = this.otherUncompiledFields();
    let anagrafica = 0;
    let nonVerificato = 0;
    let firme = 0;
    for (const item of list) {
      if (item.category === 'anagrafica') anagrafica++;
      else if (item.category === 'non_verificato') nonVerificato++;
      else if (item.category === 'firme') firme++;
    }
    return {
      total: list.length,
      anagrafica,
      nonVerificato,
      firme
    };
  });

  readonly lastSavedFormatted = computed<string>(() => {
    const ts = this.lastSavedTimestamp();
    if (!ts) return 'In attesa di salvataggio';
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return ts;
    }
  });

  constructor() {
    // 1. Synchronous client hydration fallback from localStorage (instant first paint)
    this.hydrateFromLocalStorage();
    this.lastAutosavedData = this.data();
    this.lastLocalSaveRevision = this.data().localSaveRevision ?? 0;
    this.isPristineEmptyDraft.set(!this.lastSavedTimestamp());

    // 2. Load recovery snapshots and local archive synchronously
    this.loadSnapshots();
    this.loadArchivedSurveys();

    // 3. Asynchronous primary hydration from IndexedDB (restores full assessments, photo Blobs, signature Blobs & sync queue)
    if (typeof window !== 'undefined') {
      this.idbWriteChain = this.hydrateFromIndexedDb(this.data());
    }

    // 4. Online/offline event handlers with automatic sync queue flush on reconnect
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        if (this.localMode) return;
        this.isOnline.set(true);
        this.offlineBannerDismissed.set(false);
        void this.handleBackOnline();
      });
      window.addEventListener('offline', () => {
        this.isOnline.set(false);
        this.offlineBannerDismissed.set(false);
        this.showSaveNotification(
          'Modalità offline attiva: tutti i dati, le foto e le firme vengono salvati in IndexedDB locale.',
          'warning'
        );
      });

      // 5. Critical page lifecycle listeners: immediate auto-save flush
      window.addEventListener('beforeunload', () => this.flushAutoSave());
      window.addEventListener('pagehide', () => this.flushAutoSave());
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          this.flushAutoSave();
        }
      });

      // 6. Cross-tab synchronization via storage event
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === ALERT_THRESHOLDS_STORAGE_KEY && event.newValue) {
          try {
            const parsedPrefs = JSON.parse(event.newValue);
            this.alertThresholds.set(sanitizeAlertThresholds(parsedPrefs));
          } catch (e) {
            console.warn('Cross-tab alert thresholds sync error:', e);
          }
        }
        if (event.key === LOCAL_STORAGE_KEY && event.newValue) {
          void this.refreshFromOtherTab(event.newValue);
        }
      });

      // 7. PWA Install & Standalone Display Mode Detection
      window.addEventListener('beforeinstallprompt', (e: Event) => {
        e.preventDefault();
        this.deferredInstallPrompt.set(e as BeforeInstallPromptEvent);
      });
      window.addEventListener('appinstalled', () => {
        this.isPwaInstalled.set(true);
        this.deferredInstallPrompt.set(null);
        this.showSaveNotification('VRACU installata su questo dispositivo.');
      });
      const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      this.isPwaInstalled.set(isStandalone);
    }

    // 8. Reactive debounced effect for all form input changes (persists to IndexedDB + localStorage mirror)
    effect(() => {
      const current = this.data();
      if (typeof window === 'undefined') return;

      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }

      const previous = this.observedData;
      this.observedData = current;
      if (current === this.lastAutosavedData) return;

      // Solo dopo una modifica della stessa pratica: aprire un sopralluogo già emesso non ne cambia i testi.
      if (previous !== current && previous?.surveyId === current.surveyId) {
        const refreshed = refreshStatiDiFatto(current);
        if (refreshed !== current) {
          this.data.set(refreshed);
          return;
        }
      }

      if (this.isPristineEmptyDraft()) {
        this.isPristineEmptyDraft.set(false);
      }

      if (!this.isAutoSaveActive()) {
        return;
      }

      this.saveStatus.set('saving');

      // Fast responsive debounce (350ms) to persist keystrokes, photos & signatures promptly
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        if (this.data() === current) {
          this.executeSaveToLocalStorage(current);
        }
      }, 350);
    });

    // 9. Start periodic auto-save interval timer (e.g. creates restore snapshots every 30s)
    this.restartPeriodicTimer();
  }

  private queueIdbTask(task: () => Promise<void>): Promise<void> {
    return this.enqueueIdbTask(task).catch(() => undefined);
  }

  private enqueueIdbTask<T>(task: () => Promise<T>): Promise<T> {
    const result = this.idbWriteChain.then(task);
    this.idbWriteChain = result.then(() => undefined, (err) => {
      console.warn('IndexedDB operation failed:', err);
    });
    return result;
  }

  private async refreshFromOtherTab(value: string): Promise<void> {
    const current = this.data();
    if (current !== this.lastAutosavedData || this.saveStatus() === 'saving') return;
    try {
      const incoming = JSON.parse(value) as VracuChecklistData;
      if (!incoming.general || !incoming.frAnswers || !incoming.surveyId ||
          incoming.surveyId !== current.surveyId ||
          (incoming.localSaveRevision ?? Date.parse(incoming.lastSavedTimestamp ?? '')) <=
            (this.lastLocalSaveRevision || Date.parse(this.lastSavedTimestamp()))) return;

      const containsReferences = incoming.photos?.some((photo) => isIdbAssetRef(photo.dataUrl)) ||
        isIdbAssetRef(incoming.firme?.tecnicoFirmaDataUrl) || isIdbAssetRef(incoming.firme?.referenteFirmaDataUrl);
      const saved = containsReferences ? await this.offlineRepo.loadAssessment(incoming.surveyId) : incoming;
      if (!saved || saved.lastSavedTimestamp !== incoming.lastSavedTimestamp || this.data() !== current) return;

      this.sanitizeLoadedData(saved);
      this.lastAutosavedData = saved;
      this.lastLocalSaveRevision = saved.localSaveRevision ?? this.lastLocalSaveRevision;
      this.data.set(saved);
      this.lastSavedTimestamp.set(saved.lastSavedTimestamp ?? '');
      // The sending tab can still be writing to IndexedDB.
    } catch (error) {
      console.warn('Aggiornamento da un’altra scheda non riuscito:', error);
    }
  }

  private async hydrateFromIndexedDb(initialData: VracuChecklistData): Promise<void> {
    if (typeof window === 'undefined' || !this.offlineRepo.isSupported) {
      this.idbReady.set(true);
      return;
    }

    try {
      await this.offlineRepo.init();

      // One-time seamless migration from legacy localStorage if IndexedDB is empty
      const legacySeed = this.collectLegacyLocalStorageSeed();
      await this.offlineRepo.migrateFromLegacyLocalStorage(legacySeed);

      // Load preferences & sync metadata
      const [storedThresholds, autoSyncPref, lastSyncAt, storedSnapshots, storedArchiveIndex, allAssessments, activeSurveyId] =
        await Promise.all([
          this.offlineRepo.loadAlertThresholds(),
          this.offlineRepo.getAutoSyncOnReconnect(),
          this.offlineRepo.getLastCloudSyncTimestamp(),
          this.offlineRepo.loadSnapshots(),
          this.offlineRepo.loadArchiveIndex(),
          this.offlineRepo.loadAllAssessments(),
          this.offlineRepo.getActiveSurveyId()
        ]);

      if (storedThresholds) {
        this.alertThresholds.set(sanitizeAlertThresholds(storedThresholds));
      }
      this.autoSyncOnReconnect.set(autoSyncPref);
      this.lastCloudSyncTimestamp.set(lastSyncAt);


      if (storedSnapshots.length > 0) {
        this.snapshots.set(storedSnapshots);
      }

      // Populate in-memory hydrated survey cache with full photos & signatures
      this.hydratedSurveysMap.clear();
      for (const survey of allAssessments) {
        this.sanitizeLoadedData(survey);
        if (survey.surveyId) {
          this.hydratedSurveysMap.set(survey.surveyId, survey);
        }
      }

      // Rebuild or restore archive summaries
      if (storedArchiveIndex && storedArchiveIndex.length > 0) {
        const validIds = new Set(this.hydratedSurveysMap.keys());
        const filteredIndex = storedArchiveIndex.filter((item) => validIds.has(item.id));
        if (filteredIndex.length > 0) {
          this.archivedSurveys.set(filteredIndex);
        } else if (allAssessments.length > 0) {
          this.rebuildArchiveIndexFromHydrated();
        }
      } else if (allAssessments.length > 0) {
        this.rebuildArchiveIndexFromHydrated();
      }

      const active = (activeSurveyId ? this.hydratedSurveysMap.get(activeSurveyId) : null) || allAssessments[0];
      const mirror = legacySeed.currentSurvey;
      let target = active;
      if (mirror?.surveyId && mirror.lastSavedTimestamp) {
        const stored = this.hydratedSurveysMap.get(mirror.surveyId);
        const isNewer = (left: VracuChecklistData, right?: VracuChecklistData) =>
          left.localSaveRevision !== undefined && right?.localSaveRevision !== undefined
            ? left.localSaveRevision > right.localSaveRevision
            : Date.parse(left.lastSavedTimestamp ?? '') > (Date.parse(right?.lastSavedTimestamp ?? '') || 0);
        if (isNewer(mirror, stored)) {
          await this.offlineRepo.saveAssessment(mirror, { markActive: true, enqueueSync: true });
          const restored = await this.offlineRepo.loadAssessment(mirror.surveyId);
          if (restored) {
            this.sanitizeLoadedData(restored);
            this.syncToArchiveList({ ...restored, lastSavedTimestamp: mirror.lastSavedTimestamp }, true);
            target = restored;
          }
        }
      }

      if (this.data() === initialData && target) {
        this.lastAutosavedData = target;
        this.lastLocalSaveRevision = Math.max(this.lastLocalSaveRevision, target.localSaveRevision ?? 0);
        this.isPristineEmptyDraft.set(false);
        this.data.set(target);
        this.lastSavedTimestamp.set(target.lastSavedTimestamp || new Date().toISOString());
        this.lastPeriodicSnapshotJson = JSON.stringify(target);
        this.saveStatus.set('saved');
      }
      this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());

      this.archiveRevision.update((v) => v + 1);
      this.idbReady.set(true);
      await this.refreshOfflineStorageStats(true);

      // If the app starts online after an offline session, automatically flush queued edits
      if (this.isOnline() && this.autoSyncOnReconnect() && this.pendingSyncCount() > 0 &&
          window.localStorage.getItem(CLOUD_ACCOUNT_KEY)) {
        void this.syncPendingQueueNow(true);
      }
    } catch (err) {
      console.warn('IndexedDB hydration failed, continuing with localStorage fallback:', err);
      this.idbReady.set(true);
    }
  }

  private collectLegacyLocalStorageSeed(): {
    currentSurvey?: VracuChecklistData | null;
    archivedSurveys?: ArchivedSurveySummary[];
    surveysById?: Record<string, VracuChecklistData>;
    snapshots?: VracuSnapshot[];
    alertThresholds?: AlertThresholdsPreferences | null;
  } {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const surveysById: Record<string, VracuChecklistData> = {};
    let currentSurvey: VracuChecklistData | null = null;
    let archivedSurveys: ArchivedSurveySummary[] = [];
    let snapshots: VracuSnapshot[] = [];
    let alertThresholds: AlertThresholdsPreferences | null = null;

    try {
      const rawCurrent = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (rawCurrent) {
        const parsed = JSON.parse(rawCurrent);
        if (parsed?.general && parsed?.frAnswers) currentSurvey = parsed;
      }
    } catch {
      // ignore
    }

    try {
      const rawArchive = window.localStorage.getItem(ARCHIVE_STORAGE_KEY);
      if (rawArchive) {
        const parsed = JSON.parse(rawArchive);
        if (Array.isArray(parsed)) archivedSurveys = parsed;
      }
    } catch {
      // ignore
    }

    for (const item of archivedSurveys) {
      try {
        const raw = window.localStorage.getItem(SURVEY_PREFIX + item.id);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.general && parsed?.frAnswers) {
            surveysById[item.id] = parsed;
          }
        }
      } catch {
        // ignore
      }
    }

    try {
      const rawSnaps = window.localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
      if (rawSnaps) {
        const parsed = JSON.parse(rawSnaps);
        if (Array.isArray(parsed)) snapshots = parsed;
      }
    } catch {
      // ignore
    }

    try {
      const rawThresholds = window.localStorage.getItem(ALERT_THRESHOLDS_STORAGE_KEY);
      if (rawThresholds) {
        alertThresholds = sanitizeAlertThresholds(JSON.parse(rawThresholds));
      }
    } catch {
      // ignore
    }

    return { currentSurvey, archivedSurveys, surveysById, snapshots, alertThresholds };
  }

  private buildArchivedSummary(
    payload: VracuChecklistData & { lastSavedTimestamp: string },
    thresholds = this.alertThresholds()
  ): ArchivedSurveySummary {
    const surveyId = payload.surveyId || `survey-${Date.now()}`;
    const errors = validateSurveyState(payload, thresholds);
    const af = calculatePlantRisk('FR_AF', payload.frAnswers, true);
    const ac = calculatePlantRisk('FR_AC', payload.frAnswers, true);
    const tc = calculatePlantRisk('FR_TC', payload.frAnswers, payload.coolingTowers.presente);
    const ia = calculatePlantRisk('FR_IA', payload.frAnswers, payload.aeraulic.presente);
    const istisan = calculateIstisanRisk(payload, thresholds);

    return {
      id: surveyId,
      denominazione: payload.general.denominazione || 'Sopralluogo senza nome',
      committente: payload.general.committente || '—',
      dataSopralluogo: payload.general.dataSopralluogo || new Date().toISOString().split('T')[0],
      tecnico: payload.general.tecnico || '—',
      lastSavedTimestamp: payload.lastSavedTimestamp,
      riskSummary: {
        afLevel: af.levelLabel,
        acLevel: ac.levelLabel,
        tcLevel: tc.levelLabel,
        iaLevel: ia.levelLabel,
        istisanLevel: istisan.livelloLabel
      },
      errorsCount: errors.filter((e) => e.severity === 'ERROR').length,
      warningsCount: errors.filter((e) => e.severity === 'WARNING').length,
      photosCount: payload.photos?.length || 0
    };
  }

  private rebuildArchiveIndexFromHydrated(): void {
    const summaries: ArchivedSurveySummary[] = [];
    for (const survey of this.hydratedSurveysMap.values()) {
      summaries.push(
        this.buildArchivedSummary({
          ...survey,
          lastSavedTimestamp: survey.lastSavedTimestamp || new Date().toISOString()
        })
      );
    }
    summaries.sort((a, b) => (b.lastSavedTimestamp || '').localeCompare(a.lastSavedTimestamp || ''));
    this.archivedSurveys.set(summaries);
    void this.queueIdbTask(async () => {
      await this.offlineRepo.saveArchiveIndex(summaries);
    });
  }

  async refreshOfflineStorageStats(requestPersistence = false): Promise<OfflineStorageStats> {
    try {
      const stats = await this.offlineRepo.computeStorageStats(requestPersistence);
      this.storageStats.set(stats);
      return stats;
    } catch {
      return this.storageStats();
    }
  }

  async setAutoSyncOnReconnect(enabled: boolean): Promise<void> {
    this.autoSyncOnReconnect.set(enabled);
    await this.queueIdbTask(async () => {
      await this.offlineRepo.setAutoSyncOnReconnect(enabled);
    });
    this.showSaveNotification(
      enabled
        ? 'Sincronizzazione automatica al ritorno online ATTIVATA.'
        : 'Sincronizzazione automatica al ritorno online DISATTIVATA (sincronizzazione manuale).'
    );
  }

  private async handleBackOnline(): Promise<void> {
    this.flushAutoSave();
    await this.idbWriteChain;
    if (!this.isOnline()) return;

    const pending = this.pendingSyncCount();
    if (pending > 0 && this.autoSyncOnReconnect()) {
      this.showSaveNotification(
        `Connessione ripristinata: sincronizzazione automatica di ${pending} ${pending === 1 ? 'valutazione in coda' : 'valutazioni in coda'}...`
      );
      await this.syncPendingQueueNow(true);
    } else if (pending > 0) {
      this.showSaveNotification(
        `Connessione ripristinata: ${pending} ${pending === 1 ? 'valutazione offline pronta' : 'valutazioni offline pronte'} per la sincronizzazione.`
      );
    } else {
      this.showSaveNotification('Connessione di rete ripristinata.');
    }
  }

  flushAutoSave(): void {
    if (typeof window === 'undefined') return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    const current = this.data();
    if (current !== this.lastAutosavedData) {
      this.executeSaveToLocalStorage(current);
    }
  }

  private executeSaveToLocalStorage(currentData: VracuChecklistData): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    const timestamp = new Date().toISOString();
    const surveyId = currentData.surveyId || `survey-${Date.now()}`;
    this.lastLocalSaveRevision = Math.max(Date.now(), this.lastLocalSaveRevision + 1, (currentData.localSaveRevision ?? 0) + 1);
    const payload = {
      ...currentData, surveyId, lastSavedTimestamp: timestamp, localSaveRevision: this.lastLocalSaveRevision
    };

    this.lastAutosavedData = currentData;
    this.isPristineEmptyDraft.set(false);
    this.saveStatus.set('saving');

    // Keep a synchronous recovery copy where space permits. References to new media
    // are written only after IndexedDB has committed the actual media.
    let recoverySaved = false;
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(withoutIssuedDocuments(payload)));
      recoverySaved = true;
    } catch (error) {
      if (this.isQuotaExceeded(error)) this.pruneOldSnapshots(5);
    }
    this.syncToArchiveList(payload);

    return this.enqueueIdbTask(async () => {
      if (typeof indexedDB === 'undefined' || !this.offlineRepo.isSupported) {
        throw new Error('IndexedDB non disponibile');
      }
      await this.offlineRepo.saveAssessment(payload, { markActive: true, enqueueSync: !this.localMode });
      if (this.lastAutosavedData === currentData && this.data() === currentData) {
        this.lastSavedTimestamp.set(timestamp);
        this.saveStatus.set('saved');
        if (!recoverySaved) {
          try {
            const previous = JSON.parse(window.localStorage.getItem(LOCAL_STORAGE_KEY) || 'null');
            if (!(previous?.localSaveRevision > payload.localSaveRevision)) {
              window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(buildLightLocalStorageMirror(payload)));
            }
          } catch {
            // The committed assessment is already complete in IndexedDB.
          }
        }
      }
      this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
      await this.refreshOfflineStorageStats(false);
      return true;
    }).catch(() => {
      if (this.lastAutosavedData === currentData) {
        this.lastAutosavedData = null;
        this.saveStatus.set('error');
      }
      return false;
    });
  }

  private isQuotaExceeded(err: unknown): boolean {
    return (
      err instanceof DOMException &&
      (err.code === 22 ||
        err.code === 1014 ||
        err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    );
  }

  private pruneOldSnapshots(keepCount = 5): void {
    try {
      const current = this.snapshots();
      if (current.length > keepCount) {
        const trimmed = current.slice(0, keepCount);
        this.snapshots.set(trimmed);
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(trimmed));
        }
      }
    } catch {
      // ignore
    }
  }

  hydrateFromLocalStorage(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object' && parsed.general && parsed.frAnswers) {
          this.sanitizeLoadedData(parsed);
          this.data.set(parsed);
          if (parsed.surveyId) {
            this.hydratedSurveysMap.set(parsed.surveyId, parsed);
          }
          const ts = parsed.lastSavedTimestamp || new Date().toISOString();
          this.lastSavedTimestamp.set(ts);
          this.saveStatus.set('saved');
          this.lastPeriodicSnapshotJson = JSON.stringify(parsed);
        }
      }
    } catch (e) {
      console.warn('Failed hydrating from localStorage:', e);
    }
  }

  private restartPeriodicTimer(): void {
    if (typeof window === 'undefined') return;
    if (this.autoSaveTimer) {
      clearInterval(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }

    if (this.isAutoSaveActive() && this.autoSaveIntervalSec() > 0) {
      this.autoSaveTimer = setInterval(() => {
        this.runPeriodicAutoSave();
      }, this.autoSaveIntervalSec() * 1000);
    }
  }

  setAutoSaveInterval(seconds: number): void {
    this.autoSaveIntervalSec.set(seconds);
    this.restartPeriodicTimer();
    this.showSaveNotification(`Intervallo salvataggio periodico impostato a ${seconds} secondi.`);
  }

  toggleAutoSave(active: boolean): void {
    this.isAutoSaveActive.set(active);
    this.restartPeriodicTimer();
    this.showSaveNotification(active ? 'Salvataggio automatico periodico ATTIVATO.' : 'Salvataggio automatico periodico SOSPESO.');
  }

  // --- ALERT THRESHOLD PREFERENCES (Temperature ACS/AFS & Legionella concentrations) ---
  loadAlertThresholds(): AlertThresholdsPreferences {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(ALERT_THRESHOLDS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            return sanitizeAlertThresholds(parsed);
          }
        }
      } catch (e) {
        console.warn('Failed to parse alert thresholds from localStorage:', e);
      }
    }
    return { ...DEFAULT_ALERT_THRESHOLDS };
  }

  private persistAlertThresholds(prefs: AlertThresholdsPreferences): boolean {
    if (typeof window === 'undefined') return false;
    void this.queueIdbTask(async () => {
      await this.offlineRepo.saveAlertThresholds(prefs);
    });
    if (!window.localStorage) return true;
    try {
      window.localStorage.setItem(ALERT_THRESHOLDS_STORAGE_KEY, JSON.stringify(prefs));
      return true;
    } catch (e) {
      console.warn('Failed to persist alert thresholds in localStorage:', e);
      return this.offlineRepo.isSupported;
    }
  }

  updateAlertThresholds(
    next: Partial<AlertThresholdsPreferences>,
    options: { applyToCurrentSurvey?: boolean } = { applyToCurrentSurvey: true }
  ): AlertThresholdsPreferences {
    const normalized = sanitizeAlertThresholds({
      ...this.alertThresholds(),
      ...next,
      updatedAt: new Date().toISOString()
    });
    this.alertThresholds.set(normalized);
    this.persistAlertThresholds(normalized);

    if (options.applyToCurrentSurvey !== false) {
      const { updatedData } = recalculateSurveyForAlertThresholds(this.data(), normalized);
      this.data.set(updatedData);
    }

    this.showSaveNotification(
      `Soglie di allerta salvate: ACS ≥ ${normalized.acsErogazioneMinC}°C · AFS ≤ ${normalized.afsMaxC}°C · Legionella < ${normalized.legionellaOrdinarioUfcL} UFC/L.`
    );
    return normalized;
  }

  resetAlertThresholds(applyToCurrentSurvey = true): AlertThresholdsPreferences {
    const defaults: AlertThresholdsPreferences = {
      ...DEFAULT_ALERT_THRESHOLDS,
      updatedAt: new Date().toISOString()
    };
    this.alertThresholds.set(defaults);
    this.persistAlertThresholds(defaults);

    if (applyToCurrentSurvey) {
      const { updatedData } = recalculateSurveyForAlertThresholds(this.data(), defaults);
      this.data.set(updatedData);
    }

    this.showSaveNotification('Soglie di allerta ripristinate ai valori normativi predefiniti (LG 2015 / D.Lgs. 18/2023).');
    return defaults;
  }

  runPeriodicAutoSave(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (this.isPristineEmptyDraft()) return;
    try {
      const current = this.data();
      const currentJson = JSON.stringify(current);

      // Only create snapshot if there is meaningful content
      const hasContent = !!(
        current.general.denominazione ||
        current.general.committente ||
        Object.values(current.frAnswers).some((a) => !isUnverifiedState(a.risposta))
      );
      if (!hasContent) return;

      this.flushAutoSave();

      // Create snapshot if data changed since last snapshot
      if (currentJson !== this.lastPeriodicSnapshotJson) {
        this.createSnapshot('auto_periodico', current);
        this.lastPeriodicSnapshotJson = currentJson;
      }
    } catch (e) {
      console.warn('Periodic auto-save snapshot error:', e);
    }
  }

  saveNow(trigger: VracuSnapshot['trigger'] = 'manuale'): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    this.saveStatus.set('saving');
    const current = this.data();
    void this.executeSaveToLocalStorage(current).then((success) => {
      if (success) {
        this.createSnapshot(trigger, current);
        this.showSaveNotification(`Check list salvata in locale (${new Date().toLocaleTimeString('it-IT')})`);
      } else {
        this.showSaveNotification('Salvataggio in IndexedDB non completato. Verifica lo spazio o esporta un backup.', 'error');
      }
    });
  }

  createSnapshot(trigger: VracuSnapshot['trigger'], currentData?: VracuChecklistData): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const current = currentData || this.data();
      const timestamp = new Date().toISOString();
      const jsonStr = JSON.stringify(current);
      const sizeKb = Math.round((new TextEncoder().encode(jsonStr).length / 1024) * 10) / 10;

      const newSnapshot: VracuSnapshot = {
        id: `snap_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp,
        formattedTime: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        denominazione: current.general.denominazione || 'Sopralluogo in corso',
        committente: current.general.committente || '—',
        tecnico: current.general.tecnico || '—',
        dataSopralluogo: current.general.dataSopralluogo || new Date().toISOString().split('T')[0],
        data: JSON.parse(jsonStr),
        sizeKb,
        trigger
      };

      const existing = this.snapshots();
      const updated = [newSnapshot, ...existing].slice(0, MAX_SNAPSHOTS);
      this.snapshots.set(updated);
      void this.queueIdbTask(async () => {
        await this.offlineRepo.saveSnapshots(updated);
        await this.refreshOfflineStorageStats(false);
      });
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // IndexedDB holds the full snapshots even if localStorage is full
        }
      }
    } catch (e) {
      console.warn('Error saving snapshot:', e);
    }
  }

  loadSnapshots(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.snapshots.set(parsed);
        }
      }
    } catch (e) {
      console.warn('Error loading snapshots from storage:', e);
    }
  }

  openConfirmModal(config: {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDanger?: boolean;
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
  }): void {
    this.pendingConfirm()?.onCancel?.();
    this.pendingConfirm.set(config);
  }

  cancelConfirmModal(): void {
    const current = this.pendingConfirm();
    this.pendingConfirm.set(null);
    current?.onCancel?.();
  }

  async confirmPendingAction(): Promise<void> {
    const current = this.pendingConfirm();
    this.pendingConfirm.set(null);
    if (current) {
      await current.onConfirm();
    }
  }

  restoreSnapshot(snapshot: VracuSnapshot): void {
    this.openConfirmModal({
      title: 'Ripristina Snapshot',
      message: `Sei sicuro di voler ripristinare lo snapshot del ${new Date(snapshot.timestamp).toLocaleString('it-IT')} per "${snapshot.denominazione}"? I dati attuali non salvati verranno sostituiti (verrà creato uno snapshot di sicurezza).`,
      confirmLabel: 'Ripristina Snapshot',
      onConfirm: () => {
        this.createSnapshot('manuale', this.data());
        const cloned = JSON.parse(JSON.stringify(snapshot.data)) as VracuChecklistData;
        this.sanitizeLoadedData(cloned);
        this.data.set(cloned);
        this.isSnapshotModalOpen.set(false);
        this.showSaveNotification(`Snapshot ripristinato con successo: ${snapshot.formattedTime} - ${snapshot.denominazione}`);
      }
    });
  }

  deleteSnapshot(id: string): void {
    const updated = this.snapshots().filter(s => s.id !== id);
    this.snapshots.set(updated);
    void this.queueIdbTask(async () => {
      await this.offlineRepo.saveSnapshots(updated);
      await this.refreshOfflineStorageStats(false);
    });
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
    }
    this.showSaveNotification('Snapshot eliminato dallo storico.');
  }

  clearSnapshots(): void {
    this.openConfirmModal({
      title: 'Svuota Storico Snapshot',
      message: 'Vuoi cancellare tutti gli snapshot salvati nello storico di recupero?',
      confirmLabel: 'Cancella Tutto',
      isDanger: true,
      onConfirm: () => {
        this.snapshots.set([]);
        void this.queueIdbTask(async () => {
          await this.offlineRepo.saveSnapshots([]);
          await this.refreshOfflineStorageStats(false);
        });
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
        }
        this.showSaveNotification('Storico snapshot ripulito.', 'warning');
      }
    });
  }

  // --- CLOUD SYNC & OFFLINE QUEUE SYNCHRONIZATION (Express /api/surveys) ---
  private async cloudRequest(path: string, method = 'GET', body?: unknown, account = this.cloudAccount()): Promise<Response> {
    if (this.isStandaloneHtml) {
      throw new Error('La versione HTML salva i sopralluoghi nel browser. La sincronizzazione cloud richiede la web app.');
    }
    const headers: Record<string, string> = { 'X-VRACU-Request': '1' };
    if (account) headers['X-VRACU-Account'] = account;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(`/api/${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000), cache: 'no-store'
    });
  }

  private boundCloudAccount(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(CLOUD_ACCOUNT_KEY);
    } catch {
      return null;
    }
  }

  private async verifyCloudSession(): Promise<string | null> {
    const expected = this.boundCloudAccount();
    if (!expected || !this.isOnline()) return null;
    const response = await this.cloudRequest('session');
    const result = response.ok ? await response.json() : null;
    const account = result?.account === expected ? expected : null;
    this.cloudAccount.set(account);
    if (!account) this.cloudSurveys.set([]);
    return account;
  }

  async signInToCloud(account: string, password: string): Promise<void> {
    this.cloudSyncError.set('');
    const bound = this.boundCloudAccount();
    if (bound && account !== bound) {
      this.cloudSyncError.set('Questo archivio locale è associato a un altro account. Usa un profilo del browser separato.');
      return;
    }
    this.isCloudSyncing.set(true);
    try {
      const response = await this.cloudRequest('session', 'POST', { account, password }, null);
      const result = await response.json();
      if (!response.ok || result.account !== account) throw new Error(result.error || 'Accesso cloud non riuscito');
      const currentBinding = this.boundCloudAccount();
      if (currentBinding && currentBinding !== account) throw new Error('L’archivio locale è già associato a un altro account.');
      window.localStorage.setItem(CLOUD_ACCOUNT_KEY, account);
      this.cloudAccount.set(account);
      await this.fetchCloudSurveys();
    } catch (error) {
      this.cloudSyncError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.isCloudSyncing.set(false);
    }
  }

  async signOutOfCloud(): Promise<void> {
    try {
      const response = await this.cloudRequest('session', 'DELETE');
      if (!response.ok) throw new Error('Impossibile terminare la sessione cloud');
      this.cloudAccount.set(null);
      this.cloudSurveys.set([]);
      this.cloudSyncError.set('');
    } catch (error) {
      this.cloudSyncError.set(error instanceof Error ? error.message : String(error));
    }
  }

  async syncToCloud(): Promise<boolean> {
    const id = this.data().surveyId;
    if (!id || this.isPristineEmptyDraft()) return false;
    const result = await this.syncPendingQueueNow(false, id);
    return result.syncedIds.includes(id);
  }

  async syncPendingQueueNow(silentIfEmpty = false, surveyId?: string): Promise<SyncQueueRunResult> {
    const emptyResult = (): SyncQueueRunResult => ({
      syncedIds: [], failedIds: [], remainingCount: this.pendingSyncCount(), lastSyncedAt: null
    });
    if (this.isCloudSyncing()) return emptyResult();
    if (!this.isOnline()) {
      if (!silentIfEmpty) this.showSaveNotification('Dispositivo offline. Le modifiche restano in attesa di sincronizzazione.', 'warning');
      return emptyResult();
    }

    this.isCloudSyncing.set(true);
    this.cloudSyncError.set('');
    try {
      this.flushAutoSave();
      const account = await this.verifyCloudSession();
      if (!account) {
        if (!silentIfEmpty) this.cloudSyncError.set('Accedi nella scheda Cloud Server VRACU per sincronizzare.');
        return emptyResult();
      }
      await this.enqueueIdbTask(async () => {
        if (surveyId && !(await this.offlineRepo.getSyncQueue()).some((item) => item.surveyId === surveyId)) {
          const saved = await this.offlineRepo.loadAssessment(surveyId);
          if (saved) {
            await this.offlineRepo.saveAssessment(saved, { enqueueSync: true, expectedEntry: null });
          }
        }
      });
      const send = async (id: string, method: 'PUT' | 'DELETE', body: unknown) => {
        const response = await this.cloudRequest(`surveys/${encodeURIComponent(id)}`, method, body, account);
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) this.cloudAccount.set(null);
        return {
          ok: response.ok && data.success === true && Number.isSafeInteger(data.revision),
          error: data.error || `Errore HTTP ${response.status}`,
          conflict: response.status === 409,
          revision: data.revision,
          timestamp: data.timestamp
        };
      };
      const result = await this.offlineRepo.processSyncQueue({
        upsertSurvey: (survey, request) => send(survey.surveyId!, 'PUT', { ...request, survey }),
        deleteSurvey: (id, request) => send(id, 'DELETE', request)
      }, surveyId);
      const remaining = await this.offlineRepo.getSyncQueue();
      this.pendingSyncQueue.set(remaining);
      if (result.lastSyncedAt) this.lastCloudSyncTimestamp.set(result.lastSyncedAt);
      await this.refreshOfflineStorageStats(false);
      if (result.syncedIds.length || result.failedIds.length) await this.fetchCloudSurveys();
      if (remaining.some((item) => item.status === 'conflict' && result.failedIds.includes(item.surveyId))) {
        this.cloudSyncError.set('Conflitto di revisione. Entrambe le versioni sono conservate. Usa «Conserva entrambe le versioni» nella coda.');
      } else if (result.failedIds.length) {
        this.cloudSyncError.set(`Sincronizzazione incompleta. ${result.failedIds.length} elementi restano in coda.`);
      } else if (result.syncedIds.length) {
        this.showSaveNotification(`Sincronizzazione completata. Elementi inviati: ${result.syncedIds.length}.`);
      } else if (!silentIfEmpty) {
        this.showSaveNotification('Nessuna modifica in attesa di sincronizzazione.');
      }
      return result;
    } catch (error) {
      this.cloudSyncError.set(error instanceof Error ? error.message : String(error));
      return emptyResult();
    } finally {
      this.isCloudSyncing.set(false);
    }
  }

  /**
   * Esporta un pacchetto JSON completo dalla cache IndexedDB contenente tutti i sopralluoghi,
   * le immagini fotografiche e le firme canvas reidratate, utilizzabile anche offline.
   */
  async exportOfflinePackage(): Promise<string | null> {
    const name = (this.data().general.denominazione || 'Archivio').replace(/[^a-zA-Z0-9_-]/g, '_');
    return this.downloadArchive(`VRACU_PACCHETTO_OFFLINE_${name}`);
  }

  async fetchCloudSurveys(): Promise<void> {
    if (!this.serverCloudAvailable || !this.isOnline()) return;
    try {
      const account = await this.verifyCloudSession();
      if (!account) return;
      const response = await this.cloudRequest('surveys', 'GET', undefined, account);
      if (!response.ok) throw new Error(`Errore HTTP ${response.status}`);
      const result = await response.json();
      if (this.cloudAccount() === account && Array.isArray(result.surveys)) this.cloudSurveys.set(result.surveys);
    } catch (error) {
      console.warn('Caricamento archivio cloud non riuscito:', error);
    }
  }

  loadFromCloud(id: string): void {
    this.openConfirmModal({
      title: 'Carica sopralluogo dal cloud',
      message: 'Apri la versione cloud. Se sono presenti modifiche locali in attesa, verranno conservate in un fascicolo separato.',
      confirmLabel: 'Carica dal Cloud',
      onConfirm: () => this.openCloudSurvey(id)
    });
  }

  async resolveCloudConflict(id: string): Promise<void> {
    await this.openCloudSurvey(id, true);
  }

  private async openCloudSurvey(id: string, resolveConflict = false): Promise<void> {
    if (this.isCloudSyncing()) return;
    this.isCloudSyncing.set(true);
    try {
      this.flushAutoSave();
      const account = await this.verifyCloudSession();
      if (!account) throw new Error('Accedi all’archivio cloud');
      const response = await this.cloudRequest(`surveys/${encodeURIComponent(id)}`, 'GET', undefined, account);
      const result = await response.json();
      const deleted = response.status === 404 && result.deleted === true && resolveConflict;
      if (!deleted && (!response.ok || !result?.survey || !Number.isSafeInteger(result.revision))) {
        throw new Error(result?.error || 'Fascicolo cloud non disponibile');
      }
      await this.enqueueIdbTask(async () => {
        const pending = (await this.offlineRepo.getSyncQueue()).find((item) => item.surveyId === id) ?? null;
        if (pending) {
          const local = await this.offlineRepo.loadAssessment(id);
          if (local) {
            const copy = { ...local, surveyId: `survey-${crypto.randomUUID()}`,
              general: { ...local.general, denominazione: `${local.general.denominazione || 'Sopralluogo'} (copia locale)` },
              lastSavedTimestamp: new Date().toISOString() };
            // Keep the conflict backup local until the user explicitly sends it.
            await this.offlineRepo.saveAssessment(copy, { markActive: deleted });
            this.syncToArchiveList(copy, true);
            if (deleted) {
              await this.offlineRepo.discardSyncEntry(pending);
              // Leave the original in the archive and open its independent copy.
              this.setCommittedCloudSurvey(copy);
              return;
            }
          } else if (deleted) {
            throw new Error('Il fascicolo cloud è stato eliminato e non esiste una copia locale.');
          }
        }
        const remote = result.survey as VracuChecklistData;
        this.sanitizeLoadedData(remote);
        const payload = { ...remote, surveyId: id, lastSavedTimestamp: new Date().toISOString(),
          localSaveRevision: this.lastLocalSaveRevision = Math.max(Date.now(), this.lastLocalSaveRevision + 1) };
        await this.offlineRepo.saveAssessment(payload, {
          markActive: true, syncStatus: 'synced', cloudRevision: result.revision, expectedEntry: pending
        });
        this.syncToArchiveList(payload, true);
        this.setCommittedCloudSurvey(payload);
      });
      this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
      this.isCloudModalOpen.set(false);
      this.cloudSyncError.set('');
      this.showSaveNotification(deleted ? 'Il cloud non contiene più il fascicolo. Ho aperto una copia locale.' : 'Versione cloud aperta. Le eventuali modifiche locali sono conservate nell’archivio.');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.cloudSyncError.set(message);
      this.showSaveNotification(message, 'error');
    } finally {
      this.isCloudSyncing.set(false);
    }
  }

  private setCommittedCloudSurvey(payload: VracuChecklistData & { lastSavedTimestamp: string }): void {
    this.lastAutosavedData = payload;
    this.data.set(payload);
    this.isPristineEmptyDraft.set(false);
    this.lastSavedTimestamp.set(payload.lastSavedTimestamp);
    this.saveStatus.set('saved');
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(buildLightLocalStorageMirror(payload)));
    } catch {
      // The active fascicle and its media are already committed.
    }
  }

  deleteFromCloud(id: string): void {
    const listed = this.cloudSurveys().find((item) => item.id === id);
    if (!listed) return;
    this.openConfirmModal({
      title: 'Elimina dal Server Cloud',
      message: 'Vuoi eliminare questo sopralluogo dal server cloud?',
      confirmLabel: 'Elimina dal Cloud',
      isDanger: true,
      onConfirm: async () => {
        try {
          const account = await this.verifyCloudSession();
          if (!account) throw new Error('Accedi all’archivio cloud');
          const response = await this.cloudRequest(`surveys/${encodeURIComponent(id)}`, 'DELETE', {
            baseRevision: listed.revision, operationId: crypto.randomUUID()
          }, account);
          if (!response.ok) throw new Error((await response.json()).error || `Errore HTTP ${response.status}`);
          this.showSaveNotification('Sopralluogo rimosso dal cloud.', 'warning');
          await this.fetchCloudSurveys();
        } catch (error) {
          this.showSaveNotification(error instanceof Error ? error.message : String(error), 'error');
          await this.fetchCloudSurveys();
        }
      }
    });
  }

  // --- GOOGLE DRIVE & EXTERNAL BACKUP EXPORT ---
  exportGoogleDrivePackage(): void {
    const current = this.data();
    const manifest = {
      app: 'VRACU_CHECKLIST',
      version: '1.0',
      normativa: 'D.Lgs. 18/2023 · Rapporti ISTISAN 22/32 · Accordo 7 maggio 2015 All. 12',
      modello: 'VRACU Standard - D.Lgs. 18/2023 · All. 12 LG 2015',
      struttura: current.general.denominazione || 'Struttura',
      committente: current.general.committente || '—',
      tecnico: current.general.tecnico || '—',
      dataSopralluogo: current.general.dataSopralluogo || '',
      esitiRischio: {
        afs: this.riskAf().levelLabel,
        acs: this.riskAc().levelLabel,
        istisan: this.istisanRisk().livelloLabel
      },
      exportedAt: new Date().toISOString(),
      surveyData: current
    };

    const jsonStr = JSON.stringify(manifest, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (current.general.denominazione || 'Sopralluogo').replace(/[^a-zA-Z0-9]/g, '_');
    const safeDate = current.general.dataSopralluogo || new Date().toISOString().split('T')[0];
    const filename = `GOOGLE_DRIVE_BACKUP_VRACU_${safeName}_${safeDate}.json`;
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);

    this.showSaveNotification(`File di backup per Google Drive pronto: ${filename}`);
  }

  notifyGoogleDriveReady(): void {
    this.showSaveNotification('Usa il collegamento diretto a Google Drive dopo aver scaricato il pacchetto JSON.');
  }

  private sanitizeLoadedData(data: VracuChecklistData): void {
    if (!data.naMotivi) {
      data.naMotivi = {};
    }
    if (data.general && !data.general.fotoEseguita) {
      data.general.fotoEseguita = 'NON_VERIFICATO';
    }
    data.structure = migrateLegacyStructureData(data.structure);
    if (data.coldWater) {
      if (data.coldWater.serbatoiRaccoltaAltroSpecificare === undefined) {
        data.coldWater.serbatoiRaccoltaAltroSpecificare = '';
      }
      if (data.coldWater.materialeCondutture && data.coldWater.materialeCondutture.altroSpecificare === undefined) {
        data.coldWater.materialeCondutture.altroSpecificare = '';
      }
      if (!data.coldWater.epocaCostruzioneEdificio) data.coldWater.epocaCostruzioneEdificio = 'NON_VERIFICATO';
      data.coldWater.presenzaTubazioniPiombo = normalizeLeadPipeState(data.coldWater.presenzaTubazioniPiombo);
      if (!data.coldWater.serbatoiRaccolta) data.coldWater.serbatoiRaccolta = 'NON_VERIFICATO';
      if (!data.coldWater.prefabbricatiIsolati) data.coldWater.prefabbricatiIsolati = 'NON_VERIFICATO';
      if (!data.coldWater.collegamentoIdraulico) data.coldWater.collegamentoIdraulico = 'NON_VERIFICATO';
      if (!data.coldWater.puliziaAnnuale) data.coldWater.puliziaAnnuale = 'NON_VERIFICATO';
      if (!data.coldWater.modifiche12Mesi) data.coldWater.modifiche12Mesi = 'NON_VERIFICATO';
    }
    if (data.hotWater) {
      if (data.hotWater.portataBollitori === undefined) {
        data.hotWater.portataBollitori = '';
      }
      if (!data.hotWater.epocaCostruzioneEdificio) data.hotWater.epocaCostruzioneEdificio = 'NON_VERIFICATO';
      data.hotWater.presenzaTubazioniPiombo = normalizeLeadPipeState(data.hotWater.presenzaTubazioniPiombo);
      if (!data.hotWater.modalitaProduzione) data.hotWater.modalitaProduzione = 'NON_VERIFICATO';
      if (!data.hotWater.terminaliPriviACS) data.hotWater.terminaliPriviACS = 'NON_VERIFICATO';
      if (!data.hotWater.bollitoriAccumuloPresenti) data.hotWater.bollitoriAccumuloPresenti = 'NON_VERIFICATO';
      if (!data.hotWater.bollitoriIsolati) data.hotWater.bollitoriIsolati = 'NON_VERIFICATO';
      if (!data.hotWater.collegamentoBollitori) data.hotWater.collegamentoBollitori = 'NON_VERIFICATO';
      if (!data.hotWater.reteRicircoloPresente) data.hotWater.reteRicircoloPresente = 'NON_VERIFICATO';
      if (!data.hotWater.ricircoloInFunzione) data.hotWater.ricircoloInFunzione = 'NON_VERIFICATO';
      if (!data.hotWater.disinfezioneSemestraleBollitori) data.hotWater.disinfezioneSemestraleBollitori = 'NON_VERIFICATO';
      if (!data.hotWater.modifiche12Mesi) data.hotWater.modifiche12Mesi = 'NON_VERIFICATO';
    }
    if (data.ricircoloNonPresente === undefined) {
      data.ricircoloNonPresente = false;
    }
    if (data.altreMisureNonPresente === undefined) {
      data.altreMisureNonPresente = false;
    }
    if (!data.istisanOverride) {
      data.istisanOverride = {
        attivaOverride: false,
        probabilita: undefined,
        gravita: undefined,
        motivo: ''
      };
    }
    if (data.coolingTowers) {
      if (!data.coolingTowers.presente) data.coolingTowers.presente = 'NON_VERIFICATO';
      if (!data.coolingTowers.esercizio) data.coolingTowers.esercizio = 'NON_VERIFICATO';
      if (!data.coolingTowers.catastoRegionale) data.coolingTowers.catastoRegionale = 'NON_VERIFICATO';
    }
    if (data.aeraulic) {
      if (!data.aeraulic.presente) data.aeraulic.presente = 'NON_VERIFICATO';
      if (!data.aeraulic.umidificazioneAcquaLiquida) data.aeraulic.umidificazioneAcquaLiquida = 'NON_VERIFICATO';
      if (!data.aeraulic.statoUmidificazione) data.aeraulic.statoUmidificazione = 'NON_VERIFICATO';
    }
    if (!data.otherPlantsPresence) {
      data.otherPlantsPresence = {
        riuniti: 'non_verificato',
        piscine: 'non_verificato',
        vasche: 'non_verificato',
        irrigazione: 'non_verificato',
        fontane: 'non_verificato'
      };
    } else {
      if (!data.otherPlantsPresence.riuniti) data.otherPlantsPresence.riuniti = 'non_verificato';
      if (!data.otherPlantsPresence.piscine) data.otherPlantsPresence.piscine = 'non_verificato';
      if (!data.otherPlantsPresence.vasche) data.otherPlantsPresence.vasche = 'non_verificato';
      if (!data.otherPlantsPresence.irrigazione) data.otherPlantsPresence.irrigazione = 'non_verificato';
      if (!data.otherPlantsPresence.fontane) data.otherPlantsPresence.fontane = 'non_verificato';
    }
    for (const row of data.filtriRows || []) {
      if (!row.manutenzioneDocumentata) row.manutenzioneDocumentata = 'NON_VERIFICATO';
    }
    for (const row of data.ramiMortiRows || []) {
      if (!row.intercettabileMonte) row.intercettabileMonte = 'NON_VERIFICATO';
    }
    if (!data.frAnswers) {
      data.frAnswers = {};
    }
    for (const plant of VRACU_SCHEMA.section5) {
      for (const factor of plant.factors) {
        const existing = data.frAnswers[factor.code];
        if (!existing) {
          data.frAnswers[factor.code] = { risposta: 'NON_VERIFICATO', note: '', subValue: '' };
        } else if (!existing.risposta) {
          existing.risposta = 'NON_VERIFICATO';
        }
      }
    }
    for (const key of Object.keys(data.frAnswers || {})) {
      if (!data.frAnswers[key].risposta) {
        data.frAnswers[key].risposta = 'NON_VERIFICATO';
      }
    }
    for (const key of Object.keys(data.sez7Answers || {})) {
      if (!data.sez7Answers[key].risposta) {
        data.sez7Answers[key].risposta = 'NON_VERIFICATO';
      }
    }
    for (const key of Object.keys(data.sez9Components || {})) {
      if (!data.sez9Components[key].esito) {
        data.sez9Components[key].esito = 'non_verificato';
      }
    }
    if (!data.surveyId) {
      data.surveyId = `survey-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    }
    if (!data.photos) {
      data.photos = [];
    }
    // Retrocompatibilità sopralluoghi salvati: preserva tutti i nodi già inseriti ricalcolandoli
    // senza applicare abbattimenti automatici da C e senza iniettare nodi precompilati o esempi didattici.
    data.threeStageRiskNodes =
      Array.isArray(data.threeStageRiskNodes) && data.threeStageRiskNodes.length > 0
        ? data.threeStageRiskNodes
            .filter((node) => !node?.isExample)
            .map(recalculateThreeStageNode)
        : createDefaultThreeStageNodes();

    // Normalize disinfection kinetics and cached ISTISAN assessment on load
    if (data.disinfectionKinetics) {
      data.disinfectionKinetics = calculateDisinfectionKinetics(data.disinfectionKinetics);
    }
    if (!Array.isArray(data.selectedCorrectiveActions)) {
      data.selectedCorrectiveActions = [];
    }
    data.samplingCalculator = {
      ...createDefaultSamplingCalculatorConfig(),
      ...(data.samplingCalculator || {}),
      puntiAggiuntiviTecnico: Array.isArray(data.samplingCalculator?.puntiAggiuntiviTecnico)
        ? data.samplingCalculator!.puntiAggiuntiviTecnico.map((p) => ({ ...p }))
        : [],
      overridePuntiTecnico: data.samplingCalculator?.overridePuntiTecnico
        ? { ...data.samplingCalculator.overridePuntiTecnico }
        : {}
    };
    data.rilievoImpianto = normalizePlantSurvey(data.rilievoImpianto);
    data.schedaCampo = normalizeFieldSheet(data.schedaCampo);
    const defaultTmv = createDefaultTmvAuditData();
    const rawTmv = data.tmvAudit;
    if (!rawTmv) {
      data.tmvAudit = defaultTmv;
    } else {
      const normalizedChecklist = { ...defaultTmv.checklist };
      for (const item of VRACU_SCHEMA.tmvChecklist) {
        const existing = rawTmv.checklist?.[item.id];
        if (existing) {
          normalizedChecklist[item.id] = {
            id: item.id,
            risposta: existing.risposta || 'NON_VERIFICATO',
            note: existing.note || '',
            dataVerifica: existing.dataVerifica || ''
          };
        }
      }
      data.tmvAudit = {
        presente: rawTmv.presente || 'NON_VERIFICATO',
        naMotivo: rawTmv.naMotivo || '',
        checklist: normalizedChecklist,
        devices: Array.isArray(rawTmv.devices)
          ? rawTmv.devices.map((row) => ({
              id: row.id || `tmv-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              ubicazione: row.ubicazione || '',
              tipologia: row.tipologia || 'doccia_miscelatore',
              tempAcsMonteC: row.tempAcsMonteC || '',
              tempAfsMonteC: row.tempAfsMonteC || '',
              tempMiscelataC: row.tempMiscelataC || '',
              lunghezzaTrattoValleM: row.lunghezzaTrattoValleM || '',
              valvoleRitegno: row.valvoleRitegno || 'NON_VERIFICATO',
              puliziaFiltri: row.puliziaFiltri || 'NON_VERIFICATO',
              testFailSafe: row.testFailSafe || 'NON_VERIFICATO',
              dataUltimaManutenzione: row.dataUltimaManutenzione || '',
              note: row.note || ''
            }))
          : [],
        noteGenerali: rawTmv.noteGenerali || ''
      };
    }
    const activeThresholds = this.alertThresholds ? this.alertThresholds() : DEFAULT_ALERT_THRESHOLDS;
    data.istisanAssessment = calculateIstisanRisk(data, activeThresholds);
  }

  private loadInitialData(): VracuChecklistData {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed === 'object' && parsed.general && parsed.frAnswers) {
            this.sanitizeLoadedData(parsed);
            if (this.lastSavedTimestamp) {
              this.lastSavedTimestamp.set(parsed.lastSavedTimestamp || new Date().toISOString());
            }
            if (this.saveStatus) {
              this.saveStatus.set('saved');
            }
            return parsed;
          }
        }
      } catch (e) {
        console.warn('Failed to parse stored VRACU data:', e);
      }
    }
    return createInitialChecklistData();
  }

  setRicircoloNonPresente(nonPresente: boolean): void {
    this.data.update((d) => ({
      ...d,
      ricircoloNonPresente: nonPresente
    }));
    this.runSection8AutoRules();
  }

  setAltreMisureNonPresente(nonPresente: boolean): void {
    this.data.update((d) => ({
      ...d,
      altreMisureNonPresente: nonPresente
    }));
    this.runSection8AutoRules();
  }

  updateIstisanOverride(partial: Partial<{ attivaOverride: boolean; probabilita: number; gravita: number; motivo: string }>): void {
    this.data.update((d) => {
      const current = d.istisanOverride || {
        attivaOverride: false,
        probabilita: undefined,
        gravita: undefined,
        motivo: ''
      };
      return {
        ...d,
        istisanOverride: {
          ...current,
          ...partial
        }
      };
    });
  }

  updateSamplingCalculator(partial: Partial<SamplingCalculatorConfig>): void {
    this.data.update((d) => {
      const current = d.samplingCalculator || createDefaultSamplingCalculatorConfig();
      return {
        ...d,
        samplingCalculator: {
          ...current,
          ...partial
        }
      };
    });
  }

  switchSamplingCalculatorMode(manual: boolean): void {
    this.data.update((d) => {
      const current = d.samplingCalculator || createDefaultSamplingCalculatorConfig();
      if (manual) {
        const autoInputs = deriveSamplingInputsFromSurvey({
          ...d,
          samplingCalculator: { ...current, usaParametriAutomatici: true }
        });
        return {
          ...d,
          samplingCalculator: {
            ...current,
            usaParametriAutomatici: false,
            postiLetto: current.postiLetto ?? autoInputs.postiLetto,
            numeroUnitaCamere: current.numeroUnitaCamere ?? autoInputs.numeroUnitaCamere,
            numeroPiani: current.numeroPiani ?? autoInputs.numeroPiani,
            numeroImpiantiAcs: autoInputs.numeroImpiantiAcs,
            numeroBollitoriAcs: autoInputs.numeroBollitoriAcs,
            numeroColonneRicircolo: autoInputs.numeroColonneRicircolo,
            reteRicircoloPresente: autoInputs.reteRicircoloPresente,
            numeroImpiantiAfs: autoInputs.numeroImpiantiAfs,
            numeroSerbatoiAfs: autoInputs.numeroSerbatoiAfs,
            numeroTorriEvaporative: autoInputs.numeroTorriEvaporative,
            numeroUtaAcqua: autoInputs.numeroUtaAcqua,
            numeroVascheIdromassaggio: autoInputs.numeroVascheIdromassaggio,
            numeroRiunitiPiscineFontane: autoInputs.numeroRiunitiPiscineFontane,
            repartiCriticiPresenti: autoInputs.repartiCriticiPresenti,
            includiPiomboDls18: current.includiPiomboDls18 ?? autoInputs.includiPiomboDls18
          }
        };
      }
      return {
        ...d,
        samplingCalculator: {
          ...current,
          usaParametriAutomatici: true
        }
      };
    });
    this.showSaveNotification(
      manual
        ? 'Modalità manuale attiva: puoi personalizzare il numero di impianti e componenti.'
        : 'Modalità automatica ripristinata: i parametri seguono i rilievi delle Sezioni 2, 3, 5 e 8.'
    );
  }

  addCustomSamplingPoint(input: Omit<CustomSamplingPointInput, 'id'>): void {
    const ubicazione = (input.ubicazione || '').trim();
    const motivazione = (input.motivazione || '').trim();
    if (!ubicazione || !motivazione) return;

    this.data.update((d) => {
      const current = d.samplingCalculator || createDefaultSamplingCalculatorConfig();
      const existing = Array.isArray(current.puntiAggiuntiviTecnico) ? current.puntiAggiuntiviTecnico : [];
      const nextIdx = existing.length + 1;
      const newPoint: CustomSamplingPointInput = {
        ...input,
        id: `rec-custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        codice: (input.codice || '').trim() || `TEC-${nextIdx}`,
        ubicazione,
        motivazione,
        fonteNormativaTecnica:
          (input.fonteNormativaTecnica || '').trim() || 'Valutazione specifica del tecnico / GIDI',
        noteTecnico: (input.noteTecnico || '').trim()
      };
      return {
        ...d,
        samplingCalculator: {
          ...current,
          puntiAggiuntiviTecnico: [...existing, newPoint]
        }
      };
    });
    this.showSaveNotification('Punto aggiuntivo del tecnico inserito nel piano di campionamento.');
  }

  removeCustomSamplingPoint(pointId: string): void {
    this.data.update((d) => {
      const current = d.samplingCalculator || createDefaultSamplingCalculatorConfig();
      const existing = Array.isArray(current.puntiAggiuntiviTecnico) ? current.puntiAggiuntiviTecnico : [];
      const nextOverrides = { ...(current.overridePuntiTecnico || {}) };
      delete nextOverrides[pointId];
      return {
        ...d,
        samplingCalculator: {
          ...current,
          puntiAggiuntiviTecnico: existing.filter((p) => p.id !== pointId),
          overridePuntiTecnico: nextOverrides
        }
      };
    });
    this.showSaveNotification('Punto aggiuntivo del tecnico rimosso dal piano.');
  }

  excludeSamplingPoint(pointId: string, motivoEsclusione: string): void {
    const reason = (motivoEsclusione || '').trim();
    if (!reason) return;
    this.data.update((d) => {
      const current = d.samplingCalculator || createDefaultSamplingCalculatorConfig();
      const overrides = { ...(current.overridePuntiTecnico || {}) };
      overrides[pointId] = {
        ...(overrides[pointId] || {}),
        escluso: true,
        motivoEsclusione: reason
      };
      return {
        ...d,
        samplingCalculator: {
          ...current,
          overridePuntiTecnico: overrides
        }
      };
    });
    this.showSaveNotification('Punto escluso dal piano con motivazione tecnica registrata.');
  }

  restoreSamplingPoint(pointId: string): void {
    this.data.update((d) => {
      const current = d.samplingCalculator || createDefaultSamplingCalculatorConfig();
      const overrides = { ...(current.overridePuntiTecnico || {}) };
      const existing = overrides[pointId];
      if (existing) {
        const nextEntry = { ...existing, escluso: false, motivoEsclusione: '' };
        if (!nextEntry.noteTecnico) {
          delete overrides[pointId];
        } else {
          overrides[pointId] = nextEntry;
        }
      }
      return {
        ...d,
        samplingCalculator: {
          ...current,
          overridePuntiTecnico: overrides
        }
      };
    });
    this.showSaveNotification('Punto ripristinato nel piano di campionamento.');
  }

  updateSamplingPointNote(pointId: string, noteTecnico: string): void {
    this.data.update((d) => {
      const current = d.samplingCalculator || createDefaultSamplingCalculatorConfig();
      const overrides = { ...(current.overridePuntiTecnico || {}) };
      overrides[pointId] = {
        ...(overrides[pointId] || {}),
        noteTecnico
      };
      return {
        ...d,
        samplingCalculator: {
          ...current,
          overridePuntiTecnico: overrides
        }
      };
    });
  }

  readonly isReportSectionsOpen = signal(false);

  setReportSectionIncluded(id: ReportSectionId, included: boolean): void {
    this.setData(data => {
      const excluded = new Set(Array.isArray(data.excludedReportSections) ? data.excludedReportSections : []);
      if (included) excluded.delete(id);
      else excluded.add(id);
      const next = { ...data };
      if (excluded.size) next.excludedReportSections = [...excluded].sort();
      else delete next.excludedReportSections;
      return next;
    });
  }

  restoreDefaultReportSections(): void {
    this.setData(data => {
      const next = { ...data };
      delete next.excludedReportSections;
      return next;
    });
  }

  setData(updater: (prev: VracuChecklistData) => VracuChecklistData): void {
    this.data.update((prev) => updater(prev));
  }

  updateGeneral<K extends keyof VracuChecklistData['general']>(key: K, value: VracuChecklistData['general'][K]): void {
    this.data.update((d) => ({
      ...d,
      general: {
        ...d.general,
        [key]: value
      }
    }));
  }

  updateWorkerExposure(changes: Partial<WorkerExposure>): void {
    this.data.update((d) => ({ ...d, esposizioneLavoratori: { ...workerExposure(d), ...changes } }));
  }

  updateMatrixChoice(choice: VracuChecklistData['matriceIstisan']): void {
    this.data.update((d) => ({ ...d, matriceIstisan: choice }));
  }

  updateStorageSituation(change: (d: VracuChecklistData) => VracuChecklistData): void {
    this.updateDeclared(change);
  }

  updateSamplingHistory(change: (d: VracuChecklistData) => VracuChecklistData): void {
    this.updateDeclared(change);
  }

  updateStructure<K extends keyof VracuChecklistData['structure']>(key: K, value: VracuChecklistData['structure'][K]): void {
    this.updateDeclared((d) => {
      const nextStructure: VracuChecklistData['structure'] = {
        ...d.structure,
        [key]: value
      };

      if (key === 'classePriorita') {
        nextStructure.classePriorita = normalizePriorityClass(String(value || ''));
        nextStructure.classePrioritaConfermata = false;
        if (nextStructure.classePriorita !== 'CLASSE_C') {
          nextStructure.penitenziarioDerogaClasseD = false;
        }
      } else if (key === 'tipologia') {
        const proposal = proposePriorityClassForStructure(nextStructure);
        nextStructure.classePrioritaProposta = proposal.classeProposta;
        if (!nextStructure.sottotipoPrioritario && !nextStructure.classePrioritaConfermata && proposal.classeProposta) {
          nextStructure.classePriorita = proposal.classeProposta;
        }
      }

      return this.alignLegionellaLimits(d, nextStructure);
    });
  }

  /**
   * Con un'altra tabella o con reparti critici cambia il limite proposto per i campioni. Si aggiornano solo le
   * righe che avevano il limite proposto prima: un limite scritto dal tecnico resta.
   */
  private alignLegionellaLimits(d: VracuChecklistData, structure: VracuChecklistData['structure']): VracuChecklistData {
    const t = this.alertThresholds();
    const limitOf = (s: VracuChecklistData['structure']) =>
      getDefaultLegionellaLimit(s.tabellaRiferimento || 'TABELLA_6', s.repartiCriticiPartoAcqua, t, s.legionellaMetodoLoDUfcL);
    const before = limitOf(d.structure), after = limitOf(structure);
    if (before === after) return { ...d, structure };
    return recalculateSurveyForAlertThresholds({
      ...d,
      structure,
      legionellaRows: d.legionellaRows.map((r) => (!r.limiteRiferimento?.trim() || r.limiteRiferimento.trim() === before ? { ...r, limiteRiferimento: after } : r))
    }, t).updatedData;
  }

  selectPrioritySubtype(subtypeId: PriorityStructureSubtype): void {
    this.data.update((d) => {
      const def = PRIORITY_STRUCTURE_SUBTYPES.find((item) => item.id === subtypeId);
      const nextStructure: VracuChecklistData['structure'] = {
        ...d.structure,
        sottotipoPrioritario: subtypeId
      };
      if (def && (!nextStructure.tipologia || nextStructure.tipologia !== 'altro')) {
        nextStructure.tipologia = def.macroTipologiaSuggerita;
      }
      const proposal = proposePriorityClassForStructure(nextStructure);
      nextStructure.classePrioritaProposta = proposal.classeProposta;
      if (proposal.classeProposta) {
        nextStructure.classePriorita = proposal.classeProposta;
      }
      if (subtypeId !== 'istituto_penitenziario') {
        nextStructure.penitenziarioDerogaClasseD = false;
      }
      nextStructure.classePrioritaConfermata = false;
      // Una motivazione generata per la tipologia precedente non può giustificare la nuova classe.
      const written = classificationReason(nextStructure.classePrioritaMotivazione);
      if (!written || written === classificationReason(proposePriorityClassForStructure(d.structure).motivazioneAutomatica)) {
        nextStructure.classePrioritaMotivazione = classificationReason(proposal.motivazioneAutomatica);
      }
      return this.alignLegionellaLimits(d, nextStructure);
    });
  }

  setManualPriorityClass(priorityClass: PriorityClass): void {
    this.updateStructure('classePriorita', normalizePriorityClass(priorityClass));
  }

  confirmPriorityClassification(): void {
    const summary = this.priorityClassification();
    const today = new Date().toISOString().split('T')[0];
    this.data.update((d) => ({
      ...d,
      structure: {
        ...d.structure,
        classePriorita: normalizePriorityClass(d.structure.classePriorita),
        classePrioritaProposta: summary.classeProposta,
        classePrioritaConfermata: true,
        classePrioritaDataVerifica: today,
        // La motivazione proposta vale solo per la classe proposta, e senza le istruzioni di compilazione.
        classePrioritaMotivazione: classificationReason(d.structure.classePrioritaMotivazione) ||
          (summary.classificazioneModificataManualmente ? '' : classificationReason(summary.propostaMotivazioneAutomatica))
      }
    }));
    const reason = this.data().structure.classePrioritaMotivazione;
    this.showSaveNotification(`Classificazione "${summary.classeLabel}" confermata${reason ? ' e motivazione registrata' : '. Scrivi la motivazione: la proposta automatica non basta'}.`);
  }

  revokePriorityConfirmation(): void {
    this.data.update((d) => ({
      ...d,
      structure: {
        ...d.structure,
        classePrioritaConfermata: false
      }
    }));
  }

  togglePenitentiaryFallbackClasseD(enabled: boolean): void {
    this.data.update((d) => ({
      ...d,
      structure: {
        ...d.structure,
        penitenziarioDerogaClasseD: enabled,
        classePrioritaConfermata: false
      }
    }));
  }

  /** Suggerimenti accanto alle domande di Sez. 5 e 7, da dichiarazioni e misure già inserite. */
  readonly answerHints = computed(() => answerHints(this.data()));

  acceptAnswerHints(hints: readonly AnswerHint[]): void {
    this.data.update((d) => applyDeclaredAnswers(applyAnswerHints(d, hints)));
  }

  /** Componenti dichiarati assenti ma ancora valutati o misurati altrove. */
  readonly declarationConflicts = computed(() => declarationConflicts(this.data()));

  alignToDeclaration(conflict: DeclarationConflict): void {
    this.data.update((d) => alignToDeclaration(d, conflict));
    this.showSaveNotification(`Portate a N.A.: ${conflict.risposte.map((x) => x.code).join(', ')}.`);
  }

  private readonly noteFacts = computed(() => noteFacts(this.data()));

  /** Suggerimenti per la nota di un «No» o di un «N.A.» (Sez. 5, 7 e 8-ter). */
  noteSuggestionsFor(target: NoteTarget, code: string, risposta: string | undefined): NoteSuggestions {
    return noteSuggestions(this.data(), target, code, risposta, this.noteFacts(), this.alertThresholds());
  }

  toggleNoteSuggestion(target: NoteTarget, code: string, phrase: string): void {
    if (target === 'tmv') this.updateTmvChecklistItem(code, undefined, toggleNotePhrase(currentNote(this.data(), 'tmv', code), phrase));
    else this.data.update((d) => applyNoteSuggestion(d, target, code, phrase, this.noteFacts()));
  }

  /** Nota da tenere quando cambia la risposta: i suggerimenti della risposta di prima non seguono quella nuova. */
  private noteFor(target: NoteTarget, code: string, risposta: FourState, note: string | undefined): string | undefined {
    const d = this.data();
    const before = currentAnswer(d, target, code), text = currentNote(d, target, code);
    if (!text || before === risposta || (note !== undefined && note !== text)) return note;
    return noteAfterAnswerChange(text, this.noteSuggestionsFor(target, code, before));
  }

  /** Modifica di una dichiarazione (Sez. 2, 3, 8-ter): compila o ritira subito i «N.A.» che ne discendono. */
  private updateDeclared(change: (data: VracuChecklistData) => VracuChecklistData): void {
    const before = this.data();
    const next = applyDeclaredAnswers(change(before));
    this.data.set(next);
    const codes = (d: VracuChecklistData) => Object.keys(d.risposteDichiarate ?? {}).filter((k) => !/^[sx]\d:[a-z]/.test(k));
    const added = codes(next).filter((k) => !(k in (before.risposteDichiarate ?? {}))).map((k) => k.slice(3));
    const removed = codes(before).filter((k) => !(k in (next.risposteDichiarate ?? {}))).map((k) => k.slice(3));
    if (added.length) this.showSaveNotification(`Compilate N.A. le voci collegate: ${added.join(', ')}.`);
    else if (removed.length) this.showSaveNotification(`Tornano da verificare: ${removed.join(', ')}.`);
  }

  updateColdWater<K extends keyof VracuChecklistData['coldWater']>(key: K, value: VracuChecklistData['coldWater'][K]): void {
    this.updateDeclared((d) => ({
      ...d,
      coldWater: {
        ...d.coldWater,
        [key]: value
      }
    }));
  }

  updateHotWater<K extends keyof VracuChecklistData['hotWater']>(key: K, value: VracuChecklistData['hotWater'][K]): void {
    this.updateDeclared((d) => ({
      ...d,
      hotWater: {
        ...d.hotWater,
        [key]: value
      }
    }));
  }

  updateCoolingTowers<K extends keyof VracuChecklistData['coolingTowers']>(key: K, value: VracuChecklistData['coolingTowers'][K]): void {
    this.updateDeclared((d) => ({
      ...d,
      coolingTowers: {
        ...d.coolingTowers,
        [key]: value
      }
    }));
  }

  updateAeraulic<K extends keyof VracuChecklistData['aeraulic']>(key: K, value: VracuChecklistData['aeraulic'][K]): void {
    this.updateDeclared((d) => ({
      ...d,
      aeraulic: {
        ...d.aeraulic,
        [key]: value
      }
    }));
  }

  updateFrAnswer(code: string, risposta: FourState, nota?: string, subValue?: string): void {
    const note = this.noteFor('fr', code, risposta, nota);
    this.data.update((d) => {
      const current = d.frAnswers[code] || { risposta: 'NON_VERIFICATO', note: '' };
      return {
        ...d,
        frAnswers: {
          ...d.frAnswers,
          [code]: {
            ...current,
            risposta,
            ...(note !== undefined ? { note } : {}),
            ...(subValue !== undefined ? { subValue } : {})
          }
        }
      };
    });
  }

  updateSez7Answer(cod: string, risposta: FourState, nota?: string): void {
    const rilievo = this.noteFor('sez7', cod, risposta, nota);
    this.data.update((d) => {
      const current = d.sez7Answers[cod] || { risposta: 'NON_VERIFICATO', rilievoStatoDiFatto: '' };
      return {
        ...d,
        sez7Answers: {
          ...d.sez7Answers,
          [cod]: {
            ...current,
            risposta,
            ...(rilievo !== undefined ? { rilievoStatoDiFatto: rilievo } : {})
          }
        }
      };
    });
  }

  updateNaMotivo(key: string, motivo: string): void {
    this.updateDeclared((d) => {
      const nextNa: Record<string, string> = {
        ...(d.naMotivi || {}),
        [key]: motivo
      };
      if (key === 'plant_torri') nextNa['ct_presente'] = motivo;
      if (key === 'ct_presente') nextNa['plant_torri'] = motivo;
      if (key === 'plant_aeraulici') nextNa['uta_presente'] = motivo;
      if (key === 'uta_presente') nextNa['plant_aeraulici'] = motivo;
      return {
        ...d,
        naMotivi: nextNa
      };
    });
  }

  updateSez9Component(id: string, esito: 'rilevato' | 'rilevato_parte' | 'non_rilevabile' | 'non_presente' | 'non_verificato' | '', statoDiFatto?: string, generated = false): void {
    this.data.update((d) => {
      const current = d.sez9Components[id] || { esito: '', statoDiFatto: '' };
      return {
        ...d,
        sez9Components: {
          ...d.sez9Components,
          [id]: {
            ...current,
            esito,
            ...(statoDiFatto !== undefined ? { statoDiFatto } : {}),
            ...(generated && statoDiFatto !== undefined ? { testoGenerato: statoDiFatto } : {}),
            // Chi scrive il testo lo scrive sui dati di adesso: da qui si vede se poi cambiano.
            ...(statoDiFatto !== undefined && (generated || statoDiFatto !== current.statoDiFatto) && esito
              ? { testoDaiDati: buildComponentStatoDiFattoContext(d, id, esito).deterministicParagraph } : {})
          }
        }
      };
    });
  }

  updateDisinfectionKinetics(partial: Partial<DisinfectionKinetics>): void {
    this.data.update((d) => {
      const merged = { ...d.disinfectionKinetics, ...partial };
      const calculated = calculateDisinfectionKinetics(merged);
      return {
        ...d,
        disinfectionKinetics: calculated
      };
    });
  }

  toggleKineticsInReport(include: boolean): void {
    this.data.update((d) => {
      return {
        ...d,
        disinfectionKinetics: {
          ...(d.disinfectionKinetics ?? calculateDisinfectionKinetics({})),
          includiNelReport: include
        }
      };
    });
    this.showSaveNotification(
      include
        ? 'Rilievo cinetica c x t e pH INCLUSO nel report finale.'
        : 'Rilievo cinetica c x t ESCLUSO dal report finale.'
    );
  }

  updateThreeStageNode(nodoId: string, partial: Partial<ThreeStageRiskNode>): void {
    this.data.update((d) => {
      const nodes = (d.threeStageRiskNodes || []).map((node) => {
        if (node.nodoId === nodoId) {
          return recalculateThreeStageNode({ ...node, ...partial });
        }
        return node;
      });
      return { ...d, threeStageRiskNodes: nodes };
    });
  }

  addThreeStageRiskNode(): void {
    const blankNode = createEmptyThreeStageNode();
    this.data.update((d) => ({
      ...d,
      threeStageRiskNodes: [...(d.threeStageRiskNodes || []).filter((n) => !n.isExample), blankNode]
    }));
    this.showSaveNotification('Nuovo evento pericoloso vuoto aggiunto alla valutazione ISTISAN 22/32.');
  }

  /** Propone eventi pericolosi e punteggi P e G dai dati raccolti; il tecnico conferma ogni evento. */
  proposeIstisanFromData(): void {
    let created = 0;
    let updated = 0;
    this.data.update((d) => {
      const r = applyIstisanAutoProposals(d);
      created = r.created;
      updated = r.updated;
      const examples = (d.threeStageRiskNodes || []).filter((n) => n.isExample);
      return { ...d, threeStageRiskNodes: [...examples, ...r.nodes] };
    });
    this.showSaveNotification(
      `Proposta ISTISAN dai dati raccolti: ${created} eventi nuovi, ${updated} aggiornati. Verifica e conferma i punteggi di ciascun evento.`
    );
  }

  confirmThreeStageNode(nodoId: string, motivazioneScostamento?: string): void {
    this.data.update((d) => {
      const tecnico = d.general?.tecnico || d.firme?.tecnicoNome || 'Tecnico';
      const nodes = (d.threeStageRiskNodes || []).map((n) =>
        n.nodoId === nodoId ? confirmIstisanNode(n, tecnico, motivazioneScostamento) : n
      );
      return { ...d, threeStageRiskNodes: nodes };
    });
  }

  setThreeStageDeviationReason(nodoId: string, motivazione: string): void {
    this.data.update((d) => {
      const nodes = (d.threeStageRiskNodes || []).map((n) =>
        n.nodoId === nodoId
          ? recalculateThreeStageNode({
              ...n,
              // Senza conferma precedente la motivazione viene solo memorizzata: i valori nulli
              // non coincidono con quelli dell'evento, quindi la conferma resta da dare.
              confermaTecnico: {
                ...(n.confermaTecnico || {
                  p0: null,
                  g0: null,
                  giudizioEfficaciaMisura: 'NON_VERIFICATA',
                  pRiv: null,
                  gRiv: null,
                  confermataIl: '',
                  confermataDa: ''
                }),
                motivazioneScostamento: motivazione
              }
            })
          : n
      );
      return { ...d, threeStageRiskNodes: nodes };
    });
  }

  removeThreeStageRiskNode(nodoId: string): void {
    this.data.update((d) => ({
      ...d,
      threeStageRiskNodes: (d.threeStageRiskNodes || []).filter((n) => n.nodoId !== nodoId)
    }));
  }

  toggleCorrectiveAction(catalogId: string): void {
    const item = CORRECTIVE_ACTIONS_CATALOG.find((c) => c.id === catalogId);
    if (!item) return;
    const t = this.alertThresholds();
    const planned = this.data().selectedCorrectiveActions?.some((a) => a.catalogId === item.id || a.id === item.id);
    if (!planned && !this.actionOrigins().has(item.id) && this.finalReview().mitigations.some((m) => m.item.id === item.id)) {
      this.approveMitigation(item.id);
      return;
    }
    this.data.update((d) => {
      const current = d.selectedCorrectiveActions || [];
      const same = (a: SelectedCorrectiveAction) => a.catalogId === item.id || a.id === item.id;
      return current.some(same)
        ? rejectActionProposal({ ...d, selectedCorrectiveActions: current.filter((a) => !same(a)) }, item.id, t)
        : forgetRejectedAction({ ...d, selectedCorrectiveActions: [...current, createSelectedActionFromCatalog(item, d, t)] }, item.id);
    });
  }

  /** Il tecnico approva una misura mitigante per le criticità attuali, o per una sola: solo da qui entra nella relazione. */
  approveMitigation(catalogId: string, only?: string | readonly string[]): void {
    const proposal = this.finalReview().mitigations.find((m) => m.item.id === catalogId);
    if (!proposal) return;
    const wanted = only === undefined ? null : [only].flat();
    const keys = proposal.criticita.map((f) => f.key).filter((k) => !wanted || wanted.includes(k));
    if (!keys.length) return;
    const planned = this.finalReview().actions.find((x) => (x.action.catalogId || x.action.id) === catalogId)?.action;
    if (planned) {
      this.updateSelectedCorrectiveAction(planned.id, { mitiga: [...new Set([...(planned.mitiga || []), ...keys])] });
      return;
    }
    this.data.update((d) => {
      const action = createSelectedActionFromCatalog(proposal.item, d, this.alertThresholds());
      delete action.senzaRilievi;
      return { ...d, selectedCorrectiveActions: [...(d.selectedCorrectiveActions || []), { ...action, frequenza: proposal.item.defaultFrequenza, mitiga: keys }] };
    });
  }

  /** Toglie la misura dalla relazione, o solo dai rilievi indicati. Se è anche l'azione risolutiva di un'altra criticità, resta nel piano per quella. */
  withdrawMitigation(catalogId: string, only?: readonly string[]): void {
    const { findings } = this.finalReview();
    this.data.update((d) => ({
      ...d,
      selectedCorrectiveActions: (d.selectedCorrectiveActions || []).flatMap((a) => {
        if ((a.catalogId || a.id) !== catalogId) return [a];
        const kept = only ? (a.mitiga || []).filter((k) => !only.includes(k)) : [];
        if (kept.length) return [{ ...a, mitiga: kept }];
        if (isMitigating(a, findings)) return [];
        const rest = { ...a };
        delete rest.mitiga;
        return [rest];
      })
    }));
  }

  /** Gravità scelta dal tecnico, sempre con un motivo. Senza motivo si torna a quella dei criteri. */
  setFindingSeverity(key: string, livello?: FindingSeverity, motivo = '', equivalenza = ''): void {
    const finding = this.finalReview().findings.find((f) => f.key === key);
    this.data.update((d) => {
      const gravitaCriticita = { ...d.gravitaCriticita };
      delete gravitaCriticita[key];
      if (finding && livello && finding.livelli.includes(livello) && motivo.trim()) {
        gravitaCriticita[key] = { livello, motivo: motivo.trim(), ...(equivalenza.trim() && { equivalenza: equivalenza.trim() }), rilievo: finding.label };
      }
      return { ...d, gravitaCriticita };
    });
  }

  /** Il tecnico conferma che questi rilievi hanno la stessa causa: da qui in poi hanno una scheda sola. */
  mergeCriticalities(rilievi: readonly string[], titolo?: string): void {
    const main = this.finalReview().findings.find((f) => f.key === rilievi[0]);
    this.data.update((d) => mergeCards(d, rilievi, titolo, main?.label));
  }

  /** Applica tutte le unioni che il tecnico ha davanti. Ognuna si può poi separare. */
  acceptMergeSuggestion(id: string): void {
    const x = this.finalReview().unioni.find((u) => u.id === id);
    if (x) this.mergeCriticalities(x.rilievi, x.titolo);
  }

  rejectMergeSuggestion(id: string): void {
    this.data.update((d) => ({ ...d, unioniRespinte: [...new Set([...(d.unioniRespinte || []), id])] }));
  }

  splitCriticality(key: string): void {
    this.data.update((d) => splitFinding(d, key));
  }

  renameCriticality(card: CriticalityCard, titolo: string): void {
    this.data.update((d) => renameCard(d, card, titolo));
  }

  /** Prescrive l'intervento scritto nella matrice ISTISAN per l'evento: da proposta diventa azione del piano. */
  prescribeMatrixAction(key: string): void {
    const node = this.data().threeStageRiskNodes?.find((n) => '6:' + n.nodoId === key);
    if (!node?.azioneMiglioramento?.trim()) return;
    this.data.update((d) => {
      const current = d.selectedCorrectiveActions || [];
      let numero = 1;
      while (current.some((a) => a.id === `AC-EV-${numero}`)) numero++;
      return { ...d, selectedCorrectiveActions: [...current, actionFromEvent(recalculateThreeStageNode(node), numero)] };
    });
  }

  /** Il tecnico valuta la proposta e non la prescrive: ricompare solo con rilievi nuovi. */
  rejectCorrectiveAction(catalogId: string): void {
    this.data.update((d) => rejectActionProposal(d, catalogId, this.alertThresholds()));
  }

  restoreCorrectiveAction(catalogId: string): void {
    this.data.update((d) => forgetRejectedAction(d, catalogId));
  }

  /** L'azione resta com'è scritta e si lega ai rilievi attuali. */
  reconfirmCorrectiveAction(id: string): void {
    this.data.update((d) => reconfirmAction(d, id, this.alertThresholds()));
  }

  catalogSource(id: string): string {
    return CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === id)?.fonte ?? '';
  }

  catalogTitle(id: string): string {
    return CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === id)?.title ?? id;
  }

  /** Collega una criticità a un'azione già nel piano, anche personalizzata o prescritta nel registro. */
  linkFinding(key: string, actionId: string): void {
    const action = this.finalReview().actions.find((x) => x.action.id === actionId)?.action;
    if (action) this.updateSelectedCorrectiveAction(actionId, { gestisce: [...new Set([...(action.gestisce || []), key])] });
  }

  unlinkFinding(key: string, actionId: string): void {
    const action = this.finalReview().actions.find((x) => x.action.id === actionId)?.action;
    if (action) this.updateSelectedCorrectiveAction(actionId, { gestisce: (action.gestisce || []).filter((k) => k !== key) });
  }

  /** Mette nel piano l'azione del catalogo indicata per la criticità. Un rifiuto precedente decade. */
  prescribeForFinding(key: string, catalogId: string): void {
    if (!this.data().selectedCorrectiveActions?.some((a) => a.catalogId === catalogId || a.id === catalogId)) this.toggleCorrectiveAction(catalogId);
    if (this.finalReview().uncovered.some((f) => f.key === key)) this.linkFinding(key, catalogId);
  }

  selectRecommendedCorrectiveActions(): void {
    let addedCount = 0;
    const open = this.openActionIds();
    this.data.update((d) => {
      const existing = d.selectedCorrectiveActions || [];
      const recommended = openActionProposals(d, this.alertThresholds())
        .filter(({ item }) => open.has(item.id))
        .map(({ item }) => createSelectedActionFromCatalog(item, d, this.alertThresholds()));
      addedCount = recommended.length;
      return {
        ...d,
        selectedCorrectiveActions: [...existing, ...recommended]
      };
    });
    this.showSaveNotification(
      addedCount > 0
        ? `Aggiunte ${addedCount} azioni correttive consigliate al piano d'intervento.`
        : 'Tutte le azioni correttive consigliate dai rilievi sono già selezionate.'
    );
  }

  clearSelectedCorrectiveActions(): void {
    this.data.update((d) => (d.selectedCorrectiveActions || []).reduce(
      (next, a) => rejectActionProposal(next, a.catalogId || a.id, this.alertThresholds()),
      { ...d, selectedCorrectiveActions: [] as SelectedCorrectiveAction[] } as VracuChecklistData
    ));
    this.showSaveNotification('Tutte le azioni correttive selezionate sono state rimosse.');
  }

  updateSelectedCorrectiveAction(id: string, patch: Partial<SelectedCorrectiveAction>): void {
    const selected = this.data().selectedCorrectiveActions || [];
    if (!selected.some((item) => item.id === id)) {
      // A prescription confirmed only in the non-conformity register lives in reportData():
      // save it as a selected action with the same text, so the register keeps merging into it.
      const fromRegister = this.reportData().reportCorrectiveActions?.find((item) => item.id === id);
      if (!fromRegister) return;
      const action = { ...fromRegister };
      delete action.findingRefs;
      // The description keeps the register text, the key the register merges on, even if the title changes.
      const description = action.description || action.title;
      this.data.update((d) => ({
        ...d,
        selectedCorrectiveActions: [...(d.selectedCorrectiveActions || []), { ...action, description, ...patch }]
      }));
      return;
    }
    this.data.update((d) => ({
      ...d,
      selectedCorrectiveActions: (d.selectedCorrectiveActions || []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      )
    }));
  }

  addCustomCorrectiveAction(input: {
    title: string;
    description: string;
    priorita: CorrectiveActionPriority;
    responsabile: string;
    scadenza: string;
    evidenzaChiusura?: string;
    verificaEfficacia?: string;
    gestisce?: string[];
  }): void {
    const cleanTitle = input.title.trim();
    if (!cleanTitle) return;
    const newAction: SelectedCorrectiveAction = {
      id: `AC-CUST-${Date.now().toString().slice(-4)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
      category: 'custom',
      title: cleanTitle,
      description: input.description.trim() || cleanTitle,
      priorita: input.priorita || 'Media',
      responsabile: input.responsabile.trim() || this.data().general?.gidi?.denominazioneReferente || this.data().general?.referente || 'GIDI / Gestore',
      scadenza: input.scadenza.trim() || 'Entro 60 giorni',
      evidenzaChiusura: input.evidenzaChiusura?.trim() || 'Verbale di intervento e verifica chiusura',
      verificaEfficacia: input.verificaEfficacia?.trim() || 'Controllo del rilievo d’origine dopo l’intervento',
      isCustom: true,
      ...(input.gestisce?.length ? { gestisce: input.gestisce } : {})
    };
    this.data.update((d) => ({
      ...d,
      selectedCorrectiveActions: [...(d.selectedCorrectiveActions || []), newAction]
    }));
    this.showSaveNotification(`Azione correttiva personalizzata "${cleanTitle}" aggiunta al report finale.`);
  }

  removeSelectedCorrectiveAction(id: string): void {
    this.data.update((d) => {
      const removed = (d.selectedCorrectiveActions || []).find((a) => a.id === id);
      const next = { ...d, selectedCorrectiveActions: (d.selectedCorrectiveActions || []).filter((a) => a.id !== id) };
      return removed ? rejectActionProposal(next, removed.catalogId || removed.id, this.alertThresholds()) : next;
    });
  }

  loadDemo(): void {
    // I risultati stanno nei referti: la pratica dimostrativa non ne contiene.
    const demo = removeStoredAnalyses(createDemoChecklistData());
    this.data.set(demo);
    this.createSnapshot('demo', demo);
    this.showSaveNotification('Dati dimostrativi del sopralluogo VRACU caricati con successo!');
  }

  resetAll(): void {
    this.isResetConfirmModalOpen.set(true);
  }

  executeResetAll(createSafetySnapshot = true): void {
    if (createSafetySnapshot) {
      this.createSnapshot('manuale', this.data());
    }
    const thresholds = this.alertThresholds();
    const defaultLimit = getDefaultLegionellaLimit('TABELLA_6', 'NON_VERIFICATO', thresholds);
    const blank = createBlankResetChecklistData();
    blank.legionellaRows = blank.legionellaRows.map((row) => ({
      ...row,
      limiteRiferimento: defaultLimit
    }));
    blank.istisanAssessment = calculateIstisanRisk(blank, thresholds);
    this.data.set(blank);
    this.collapsedSections.set({});
    this.activeSection.set('sec-1');
    this.isResetConfirmModalOpen.set(false);
    this.executeSaveToLocalStorage(blank);
    this.showSaveNotification(
      createSafetySnapshot
        ? 'Tutti i campi compilabili sono stati azzerati (snapshot di sicurezza salvato nello storico).'
        : 'Tutti i campi compilabili sono stati azzerati.'
    );
  }

  exportJson(): void {
    const jsonStr = JSON.stringify(this.data(), null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (this.data().general.denominazione || 'Sopralluogo').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `VRACU_${safeName}_${this.data().general.dataSopralluogo || '2026'}.json`;
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    this.showSaveNotification(`Fascicolo esportato come ${filename}`);
  }

  exportDataAsJson(): void {
    this.exportJson();
  }

  exportStandaloneHtml(): void {
    try {
      const htmlContent = generateStandaloneHtml(
        this.reportData(),
        this.riskAf(),
        this.riskAc(),
        this.riskTc(),
        this.riskIa(),
        this.riskAltri(),
        this.diagnosticIssues(),
        this.alertThresholds(),
        this.finalReview().draft
      );
      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (this.data().general.denominazione || 'Sopralluogo').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `VRACU_Report_Autonomo_${safeName}_${new Date().toISOString().slice(0, 10)}.html`;
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      this.showSaveNotification(`Report HTML autonomo salvato come ${filename}`);
    } catch (e: unknown) {
      console.error('Error generating standalone HTML:', e);
      const msg = e instanceof Error ? e.message : String(e);
      this.showSaveNotification(`Errore esportazione HTML: ${msg}`, 'error');
    }
  }

  async promptPwaInstall(): Promise<void> {
    const promptEvent = this.deferredInstallPrompt();
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        this.deferredInstallPrompt.set(null);
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') this.isPwaInstalled.set(true);
      } catch (err) {
        console.warn('PWA prompt error:', err);
        this.isUniversalPcModalOpen.set(true);
      }
    } else {
      this.isUniversalPcModalOpen.set(true);
    }
  }

  readonly issuingRevision = signal(false);
  readonly lastIssuedRevision = computed(() => this.data().issuedRevisions?.at(-1));
  readonly surveyWorkflowState = computed(() => {
    const latest = this.lastIssuedRevision();
    if (latest && sameSurveyRevision(latest, this.reportData(), this.alertThresholds())) return 'Emesso';
    return this.data().reviewRequestedAt ? 'In revisione' : 'Bozza';
  });

  requestSurveyReview(): void {
    this.data.update(current => ({ ...current, reviewRequestedAt: new Date().toISOString() }));
  }

  returnSurveyToDraft(): void {
    this.data.update(current => ({ ...current, reviewRequestedAt: undefined }));
  }

  async issueSurveyRevision(): Promise<void> {
    if (this.issuingRevision() || this.surveyWorkflowState() !== 'In revisione' ||
        !this.guardFinalIssue()) return;
    const current = this.data();
    const reportData = this.reportData();
    const snapshot = surveyRevisionSnapshot(reportData);
    const technician = (current.firme.tecnicoNome || current.general.tecnico || '').trim();
    if (!technician || !current.general.denominazione.trim() || !current.general.dataSopralluogo) {
      this.showSaveNotification('Per emettere la revisione compila struttura, data del sopralluogo e tecnico.', 'error');
      return;
    }
    if (this.finalReview().draft) {
      // An issued revision is final: it must not carry the draft marking.
      this.showSaveNotification('La relazione è ancora in bozza: completa i punti della verifica finale prima di emettere la revisione.', 'error');
      this.reviewRequest.set('review');
      return;
    }
    const thresholds = { ...this.alertThresholds() };
    const checks = this.crossConsistencyReport().checks;
    this.issuingRevision.set(true);
    try {
      const revisions = current.issuedRevisions ?? [];
      const metadata = { number: (revisions.at(-1)?.number ?? 0) + 1, technician, issuedAt: new Date().toISOString() };
      const [{ generateVracuWordDoc }, { generateVracuPdf }] = await Promise.all([import('./vracu.docx'), import('./vracu.pdf')]);
      const word = await generateVracuWordDoc(snapshot, thresholds, checks, metadata);
      const pdf = await generateVracuPdf(snapshot, thresholds, metadata);
      const wordBuffer = await word.arrayBuffer();
      const pdfBuffer = pdf.output('arraybuffer');
      const wordBase64 = this.revisionDocumentBase64(wordBuffer);
      const pdfBase64 = this.revisionDocumentBase64(pdfBuffer);
      const [wordSha256, pdfSha256] = await Promise.all([sha256Hex(wordBuffer), sha256Hex(pdfBuffer)]);
      if (this.data() !== current || this.reportData() !== reportData || JSON.stringify(this.alertThresholds()) !== JSON.stringify(thresholds)) {
        throw new Error('Dati modificati durante la generazione. Ripeti l’emissione sulla versione aggiornata.');
      }
      const revision: IssuedSurveyRevision = {
        id: crypto.randomUUID(),
        ...metadata,
        ruleset: CROSS_CHECK_RULESET,
        thresholds,
        checks,
        snapshot,
        wordBase64,
        pdfBase64,
        wordSha256,
        pdfSha256
      };
      if (!this.offlineRepo.isSupported) throw new Error('IndexedDB non è disponibile per conservare la revisione.');
      await this.idbWriteChain;
      if (this.data() !== current || this.reportData() !== reportData) throw new Error('Il fascicolo è cambiato durante il salvataggio.');
      const next = { ...current, issuedRevisions: [...revisions, revision], reviewRequestedAt: undefined };
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      // Mark the new state as handled so the autosave effect does not write it twice.
      this.lastAutosavedData = next;
      this.data.set(next);
      if (!(await this.executeSaveToLocalStorage(next))) {
        if (this.data().surveyId === next.surveyId) {
          this.data.update(active => ({
            ...active,
            issuedRevisions: active.issuedRevisions?.filter(item => item.id !== revision.id),
            reviewRequestedAt: current.reviewRequestedAt
          }));
        }
        throw new Error('Salvataggio della revisione non riuscito: la revisione non è stata emessa.');
      }
      this.downloadIssuedWord(revision);
      this.showSaveNotification(`Revisione ${revision.number} emessa e archiviata.`);
    } catch (error) {
      this.showSaveNotification(error instanceof Error ? error.message : 'Emissione della revisione non riuscita.', 'error');
    } finally {
      this.issuingRevision.set(false);
    }
  }

  downloadIssuedWord(revision: IssuedSurveyRevision): void {
    const filename = this.revisionFilename(revision) + '.docx';
    this.downloadArchivedDocument(revision.wordBase64, filename, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  async downloadIssuedPdf(revision: IssuedSurveyRevision): Promise<void> {
    try {
      const filename = this.revisionFilename(revision);
      if (revision.pdfBase64) {
        this.downloadArchivedDocument(revision.pdfBase64, filename + '.pdf', 'application/pdf');
      } else {
        // Old revisions have an archived snapshot but no original PDF.
        const { generateVracuPdf } = await import('./vracu.pdf');
        const pdf = await generateVracuPdf(revision.snapshot, revision.thresholds, revision, true);
        pdf.save(filename + '_rigenerato.pdf');
      }
    } catch (error) {
      this.showSaveNotification(error instanceof Error ? error.message : 'PDF della revisione non disponibile.', 'error');
    }
  }

  /**
   * Verifica se un file ricevuto (Word o PDF) è identico a una revisione emessa di questo fascicolo,
   * confrontando l'impronta SHA-256. Restituisce un messaggio per l'utente.
   */
  async verifyIssuedFile(file: File): Promise<{ ok: boolean; message: string; hash: string }> {
    const hash = await sha256Hex(await file.arrayBuffer());
    const match = await findRevisionByFileHash(this.data().issuedRevisions ?? [], hash);
    if (match) {
      return {
        ok: true,
        hash,
        message: `«${file.name}» è identico al ${match.kind} della revisione ${match.revision.number} emessa il ${match.revision.issuedAt.slice(0, 10)}.`
      };
    }
    return {
      ok: false,
      hash,
      message: `«${file.name}» non corrisponde a nessuna revisione emessa di questo fascicolo: è stato modificato o appartiene a un altro fascicolo.`
    };
  }

  private revisionFilename(revision: IssuedSurveyRevision): string {
    return `VRACU_${revision.snapshot.general.denominazione.replace(/[^a-zA-Z0-9_-]/g, '_')}_rev${revision.number}`;
  }

  private revisionDocumentBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    const characters: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      characters.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
    }
    return btoa(characters.join(''));
  }

  private downloadArchivedDocument(base64: string, filename: string, type: string): void {
    const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
    const blob = new Blob([bytes], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  startFollowUpSurvey(): void {
    const previous = this.data();
    this.flushAutoSave();
    const next = createFollowUpSurvey(previous);
    this.data.set(next);
    this.executeSaveToLocalStorage(next);
    this.showSaveNotification('Nuovo sopralluogo creato con l’anagrafica e i punti precedenti da verificare.');
  }

  printReport(): void {
    if (typeof window !== 'undefined') window.print();
  }

  readonly sectionItems = computed(() => reportOutline(this.data(), this.alertThresholds()));
  readonly sectionExcluded = computed(() => effectiveExclusions(this.sectionItems(), this.data().pdfExcluded));
  readonly isReportExtract = computed(() => isExtract(this.sectionItems(), this.sectionExcluded()));
  readonly reviewRequest = signal<'PDF' | 'Word' | 'review' | null>(null);
  /** Voce della verifica finale da raggiungere all'apertura. */
  readonly reviewFocus = signal<string | null>(null);
  // Same data as the exported report: it includes the prescriptions confirmed in the non-conformity register.
  readonly finalReview = computed(() => reviewFinalReport(this.reportData(), this.alertThresholds()));

  setFinalReason(id: string, reason: string): void {
    this.data.update(data => updateNaReason(data, id, reason));
  }
  readonly chapterIds = Object.keys(PDF_TITLES).filter(id => !id.includes('.'));
  readonly sectionCount = computed(() => this.chapterIds.filter(id => this.sectionChecked(id)).length);

  sectionChecked(id: string): boolean {
    return included(this.sectionExcluded(), id);
  }

  sectionPartial(id: string): boolean {
    return this.sectionChecked(id) && this.sectionItems().some(item =>
      item.id.startsWith(id + '.') && !this.sectionChecked(item.id));
  }

  setSections(excluded: string[]): void {
    this.data.update(data => ({ ...data, pdfExcluded: excluded }));
    this.flushAutoSave();
  }

  clearSections(): void { this.setSections(this.chapterIds); }

  toggleReportSection(id: string): void {
    this.setSections(toggleReportItem(this.sectionItems(), this.sectionExcluded(), id));
  }

  // ── Stile, ordine e profili della relazione finale (anteprima, Word e PDF) ──
  readonly reportStyle = computed(() => normalizeReportStyle(this.data().reportStyle));
  readonly hasCustomReportStyle = computed(() => !isDefaultReportStyle(this.data().reportStyle));
  readonly hasCustomReportOrder = computed(() => !isDefaultReportOrder(this.sectionItems(), this.data().reportOrder));
  /** Sections in printed order with printed numbers. */
  readonly orderedSectionItems = computed(() => orderedOutline(this.sectionItems(), this.data().reportOrder, this.sectionExcluded()));

  setReportStyle(patch: Partial<ReportStyle>): void {
    this.data.update(data => {
      const next = normalizeReportStyle({ ...normalizeReportStyle(data.reportStyle), ...patch });
      if ('logo' in patch && !patch.logo) delete next.logo;
      return { ...data, reportStyle: next };
    });
    this.flushAutoSave();
  }

  moveReportItem(parent: string, id: string, delta: number): void {
    this.data.update(data => ({ ...data, reportOrder: moveInOrder(this.sectionItems(), data.reportOrder, parent, id, delta) }));
    this.flushAutoSave();
  }

  resetReportOrder(): void {
    this.data.update(data => {
      const next = { ...data };
      delete next.reportOrder;
      return next;
    });
    this.flushAutoSave();
  }

  readonly userReportProfiles = signal<ReportProfile[]>(
    typeof window !== 'undefined' && window.localStorage
      ? parseReportProfiles(window.localStorage.getItem(REPORT_PROFILES_STORAGE_KEY)) : []);
  readonly reportProfiles = computed(() => [...BUILT_IN_REPORT_PROFILES, ...this.userReportProfiles()]);

  applyReportProfile(id: string): void {
    const profile = this.reportProfiles().find(p => p.id === id);
    if (!profile) return;
    this.data.update(data => {
      const logo = normalizeReportStyle(data.reportStyle).logo;
      const next: VracuChecklistData = {
        ...data, reportStyle: normalizeReportStyle({ ...profile.style, ...(logo ? { logo } : {}) }),
        pdfExcluded: [...profile.excluded]
      };
      if (profile.order) next.reportOrder = profile.order;
      else delete next.reportOrder;
      return next;
    });
    this.flushAutoSave();
    this.showSaveNotification('Profilo applicato: ' + profile.name + '. Stile, capitoli e ordine aggiornati.');
  }

  saveReportProfile(name: string): void {
    const data = this.data();
    const profile = profileFromSurvey(name, this.reportStyle(), this.sectionExcluded(),
      this.hasCustomReportOrder() ? data.reportOrder : undefined);
    this.persistReportProfiles([...this.userReportProfiles(), profile]);
    this.showSaveNotification('Profilo salvato: ' + profile.name + '.');
  }

  deleteReportProfile(id: string): void {
    this.persistReportProfiles(this.userReportProfiles().filter(p => p.id !== id));
  }

  private persistReportProfiles(list: ReportProfile[]): void {
    this.userReportProfiles.set(list);
    try {
      window.localStorage?.setItem(REPORT_PROFILES_STORAGE_KEY, JSON.stringify(list));
    } catch {
      this.showSaveNotification('Profilo non salvato: spazio del browser esaurito.', 'error');
    }
  }

  // ── Correzioni guidate prima della consegna ──
  readonly qualityFixes = computed<QualityFix[]>(() => qualityFixes(this.data(), this.alertThresholds()));

  /** Applies one proposal confirmed by the technician. The last one can be undone field by field. */
  applyQualityFix(id: string): void {
    const fix = this.qualityFixes().find(f => f.id === id);
    if (!fix) return;
    const before = this.data();
    const next = applyQualityFix(before, fix);
    if (next === before) return;
    this.lastQualityFix.set(fix);
    this.data.set(next);
    this.flushAutoSave();
    this.showSaveNotification('Correzione applicata: ' + fix.title + '.');
  }

  readonly lastQualityFix = signal<QualityFix | null>(null);

  /** Restores the previous values, but only for fields the technician has not changed since. */
  undoQualityFix(): void {
    const fix = this.lastQualityFix();
    if (!fix) return;
    this.data.update(data => undoQualityFix(data, fix));
    this.lastQualityFix.set(null);
    this.flushAutoSave();
    this.showSaveNotification('Correzione annullata: ' + fix.title + '.');
  }


  private canExportReport(): boolean {
    if (!this.sectionCount()) {
      this.showSaveNotification('Seleziona almeno un capitolo in Relazione finale.', 'error');
      return false;
    }
    this.flushAutoSave();
    return true;
  }

  exportPdf(): void { this.reviewRequest.set('PDF'); }
  exportWordDocx(): void { this.reviewRequest.set('Word'); }

  async confirmReportDownload(format: 'PDF' | 'Word'): Promise<void> {
    if (!this.reviewRequest() || !this.canExportReport()) return;
    // reportData() adds the prescriptions confirmed in the non-conformity register.
    const survey = this.reportData();
    const thresholds = this.alertThresholds();
    const name = survey.general.denominazione.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 90);
    const base = ['VRACU_Relazione', name, survey.general.dataSopralluogo,
      this.isReportExtract() && 'Estratto', this.finalReview().draft && 'Bozza'].filter(Boolean).join('_');
    const filename = base + (format === 'PDF' ? '.pdf' : '.docx');
    this.reviewRequest.set(null);
    try {
      if (format === 'PDF') {
        const { generateVracuPdf } = await import('./vracu.pdf');
        const doc = await generateVracuPdf(survey, thresholds);
        doc.save(filename);
      } else {
        const { generateVracuWordDoc } = await import('./vracu.docx');
        const blob = await generateVracuWordDoc(survey, thresholds);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      this.showSaveNotification('Relazione ' + format + ' generata · ' + filename);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.showSaveNotification(`Errore durante la generazione del file ${format}: ${msg}`, 'error');
    }
  }

  async exportExcel(options: ExcelExportOptions = {}): Promise<void> {
    try {
      const survey = this.data();
      const { downloadVracuExcel } = await import('./vracu.excel');
      const filename = await downloadVracuExcel(survey, options);
      const tipo = options.asTemplate ? 'Modello vuoto' : 'Sopralluogo';
      const formato = options.format === 'ods' ? 'OpenDocument (.ods)' : 'Excel (.xlsx)';
      this.showSaveNotification(`${tipo} esportato con successo per ${formato}: ${filename}`);
    } catch (e: unknown) {
      console.error('Error generating Excel/ODS:', e);
      const msg = e instanceof Error ? e.message : String(e);
      this.showSaveNotification(`Errore esportazione foglio di calcolo: ${msg}`, 'error');
    }
  }

  setPlantPresence(
    plant: 'torri' | 'aeraulici' | 'riuniti' | 'piscine' | 'vasche' | 'irrigazione' | 'fontane',
    status: boolean | FourState | PlantPresenceFourState
  ): void {
    this.updateDeclared((d) => syncPlantPresence(d, plant, status));
    const labelMap: Record<string, string> = {
      torri: 'Torri evaporative',
      aeraulici: 'Impianti aeraulici (UTA)',
      riuniti: 'Riuniti odontoiatrici',
      piscine: 'Piscine',
      vasche: 'Vasche idromassaggio',
      irrigazione: 'Impianto di irrigazione',
      fontane: 'Fontane'
    };
    const statusLabel =
      status === true || status === 'SI' || status === 'presente'
        ? 'PRESENTI'
        : status === false || status === 'NO' || status === 'assente'
        ? 'ASSENTI (N.A. sincronizzato)'
        : status === 'NA' || status === 'na'
        ? 'N.A. (Non applicabile)'
        : 'NON VERIFICATO';
    this.showSaveNotification(`${labelMap[plant]} impostati come: ${statusLabel}`);
  }

  async importJson(
    jsonString: string,
    importArchive = (archive: string) => this.importArchiveJson(archive)
  ): Promise<boolean> {
    try {
      const parsed = JSON.parse(jsonString);
      // Support VRACU_OFFLINE_PACKAGE (v3) / Archive packages automatically
      if (parsed && parsed.surveys && typeof parsed.surveys === 'object' && !parsed.general) {
        return await importArchive(jsonString);
      }
      // Support standard VRACU json or Google Drive manifest wrapped json
      const surveyPayload = parsed.surveyData ? parsed.surveyData : parsed;
      if (surveyPayload && typeof surveyPayload === 'object' && surveyPayload.general && surveyPayload.frAnswers) {
        const id = surveyPayload.surveyId || `survey-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const archive = validateArchive({ activeSurveyId: id, surveys: { [id]: surveyPayload } });
        return await this.restoreValidatedArchive(archive, undefined, true);
      }
      throw new Error('Formato JSON non compatibile con lo schema VRACU.');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.showSaveNotification(`Errore di importazione: ${msg}`, 'error');
      return false;
    }
  }

  autoPopulateNaCommitments(): void {
    const answers = this.data().frAnswers;
    const naItems: { code: string; label: string }[] = [];
    for (const plant of VRACU_SCHEMA.section5) {
      for (const factor of plant.factors) {
        if (answers[factor.code]?.risposta === 'NA') {
          naItems.push({ code: factor.code, label: factor.label });
        }
      }
    }

    if (naItems.length === 0) {
      this.showSaveNotification('Nessuna voce FR con risposta N.A. da importare in Sezione 10.');
      return;
    }

    this.data.update((d) => {
      const existing = [...d.naCommitments];
      for (const item of naItems) {
        const found = existing.some((r) => r.voceFr.includes(item.code));
        if (!found) {
          const emptySlotIndex = existing.findIndex((r) => !r.voceFr || r.voceFr.trim() === '');
          const newRow = {
            id: `na-${Date.now()}-${item.code}`,
            voceFr: `${item.code} - ${item.label.substring(0, 70)}...`,
            condizioneRientro: 'Da riesaminare se il componente viene installato, riattivato o ricollegato.'
          };
          if (emptySlotIndex >= 0) {
            existing[emptySlotIndex] = newRow;
          } else {
            existing.push(newRow);
          }
        }
      }
      return {
        ...d,
        naCommitments: existing
      };
    });

    this.showSaveNotification(`Importate ${naItems.length} voci N.A. nella tabella della Sezione 10.`);
  }

  // --- MULTI-SURVEY ARCHIVE MANAGEMENT (IndexedDB-backed + localStorage mirror) ---
  syncToArchiveList(payload: VracuChecklistData & { lastSavedTimestamp: string }, committed = false): void {
    if (typeof window === 'undefined') return;
    try {
      const surveyId = payload.surveyId || `survey-${Date.now()}`;
      if (!payload.surveyId) {
        payload.surveyId = surveyId;
      }
      this.hydratedSurveysMap.set(surveyId, payload);

      // Save lightweight/full mirror to localStorage when space permits
      if (window.localStorage) {
        try {
          window.localStorage.setItem(SURVEY_PREFIX + surveyId, JSON.stringify(payload));
        } catch (err) {
          if (committed && this.isQuotaExceeded(err)) {
            try {
              const light = stripHeavyMediaForLocalStorageFallback(payload);
              window.localStorage.setItem(SURVEY_PREFIX + surveyId, JSON.stringify(light));
            } catch {
              // IndexedDB holds the authoritative full copy
            }
          }
        }
      }

      const summary = this.buildArchivedSummary(payload);
      const existingList = this.archivedSurveys();
      const filtered = existingList.filter((s) => s.id !== surveyId);
      const updatedList = [summary, ...filtered];
      this.archivedSurveys.set(updatedList);

      void this.queueIdbTask(async () => {
        await this.offlineRepo.saveArchiveIndex(updatedList);
      });

      if (window.localStorage) {
        try {
          window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(updatedList));
        } catch {
          // ignore
        }
      }
      this.archiveRevision.update((v) => v + 1);
    } catch (e) {
      console.warn('syncToArchiveList error:', e);
    }
  }

  getSurveyById(surveyId: string): VracuChecklistData | null {
    if (!surveyId) return null;
    const current = this.data();
    if (current.surveyId === surveyId) {
      return current;
    }
    const hydrated = this.hydratedSurveysMap.get(surveyId);
    if (hydrated) {
      return hydrated;
    }
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const raw = window.localStorage.getItem(SURVEY_PREFIX + surveyId);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as VracuChecklistData;
      this.sanitizeLoadedData(parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  getAllStoredSurveys(): VracuChecklistData[] {
    const result: VracuChecklistData[] = [];
    const seen = new Set<string>();
    const archived = this.archivedSurveys();
    if (this.isPristineEmptyDraft() && archived.length === 0) {
      return [];
    }
    const current = this.data();
    if (current?.surveyId && !this.isPristineEmptyDraft()) {
      result.push(current);
      seen.add(current.surveyId);
    }
    for (const summary of archived) {
      if (!summary?.id || seen.has(summary.id)) continue;
      const hydrated = this.hydratedSurveysMap.get(summary.id);
      if (hydrated) {
        result.push(hydrated);
        seen.add(summary.id);
        continue;
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(SURVEY_PREFIX + summary.id);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as VracuChecklistData;
          this.sanitizeLoadedData(parsed);
          result.push(parsed);
          seen.add(summary.id);
        } catch {
          // ignore corrupted item
        }
      }
    }
    return result;
  }

  saveSurveyToArchive(survey: VracuChecklistData): void {
    const clone = JSON.parse(JSON.stringify(survey)) as VracuChecklistData;
    this.sanitizeLoadedData(clone);
    const ts = clone.lastSavedTimestamp || new Date().toISOString();
    const enriched = { ...clone, lastSavedTimestamp: ts };
    this.syncToArchiveList(enriched);
    void this.queueIdbTask(async () => {
      await this.offlineRepo.saveAssessment(enriched, {
        markActive: this.data().surveyId === enriched.surveyId,
        enqueueSync: !this.localMode,
        nowIso: ts
      });
      this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
      await this.refreshOfflineStorageStats(false);
    });
    if (this.data().surveyId === clone.surveyId) {
      this.data.set(clone);
    }
  }

  createFollowUpSurveyFrom(sourceSurveyId: string, newDateIso?: string): string | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const source = this.getSurveyById(sourceSurveyId);
    if (!source) return null;
    this.flushAutoSave();
    // Anagrafica, impianti e punti si riprendono; risposte, misure, esiti, azioni e firme vanno rilevati di nuovo.
    const next = createFollowUpSurvey(source);
    const newId = `survey-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const targetDate = newDateIso || new Date().toISOString().split('T')[0];
    const cloned: VracuChecklistData = {
      ...next,
      surveyId: newId,
      previousSurveyId: sourceSurveyId,
      general: { ...next.general, dataSopralluogo: targetDate },
      lastSavedTimestamp: new Date().toISOString()
    };
    this.sanitizeLoadedData(cloned);
    this.data.set(cloned);
    this.executeSaveToLocalStorage(cloned);
    this.showSaveNotification(
      `Nuovo sopralluogo di follow-up creato per "${cloned.general.denominazione || 'Struttura'}" (${targetDate}).`
    );
    return newId;
  }

  loadArchivedSurveys(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(ARCHIVE_STORAGE_KEY);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.archivedSurveys.set(parsed);
          if (parsed.length === 0 && !window.localStorage.getItem(LOCAL_STORAGE_KEY)) {
            this.isPristineEmptyDraft.set(true);
          }
          return;
        }
      }
      // Prima inizializzazione (archivio mai creato): sincronizza eventuale bozza presente
      const hasStoredCurrent = !!window.localStorage.getItem(LOCAL_STORAGE_KEY);
      const current = this.data();
      if (hasStoredCurrent && (current.general.denominazione || current.surveyId)) {
        this.syncToArchiveList({
          ...current,
          lastSavedTimestamp: this.lastSavedTimestamp() || new Date().toISOString()
        });
      }
    } catch (e) {
      console.warn('loadArchivedSurveys error:', e);
    }
  }

  switchArchivedSurvey(surveyId: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
      // 1. Flush auto-save for current survey
      this.flushAutoSave();

      // 2. Load target survey from IndexedDB hydrated cache first (full photos & signatures), then localStorage
      let parsed: VracuChecklistData | null = this.hydratedSurveysMap.get(surveyId) || null;
      if (!parsed && window.localStorage) {
        const raw = window.localStorage.getItem(SURVEY_PREFIX + surveyId);
        if (raw) {
          parsed = JSON.parse(raw) as VracuChecklistData;
        }
      }
      if (!parsed) {
        this.showSaveNotification('Sopralluogo non trovato in archivio locale.');
        return false;
      }
      this.sanitizeLoadedData(parsed);
      this.lastAutosavedData = parsed;
      this.lastPeriodicSnapshotJson = JSON.stringify(parsed);
      this.isPristineEmptyDraft.set(false);
      this.data.set(parsed);
      this.hydratedSurveysMap.set(surveyId, parsed);
      void this.queueIdbTask(async () => {
        await this.offlineRepo.setActiveSurveyId(surveyId);
      });
      if (window.localStorage) {
        try {
          window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // ignore quota error; IndexedDB holds active survey
        }
      }
      this.lastSavedTimestamp.set(parsed.lastSavedTimestamp || new Date().toISOString());
      this.isArchiveModalOpen.set(false);
      this.showSaveNotification(`Sopralluogo "${parsed.general?.denominazione || 'Fascicolo'}" caricato dall'archivio.`);
      return true;
    } catch (e) {
      console.error('switchArchivedSurvey failed:', e);
      this.showSaveNotification('Errore nel caricamento del sopralluogo dall\'archivio locale.', 'error');
      return false;
    }
  }

  createNewSurvey(templateType?: VracuTemplateType): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      this.flushAutoSave();
      let fresh = createInitialChecklistData();
      if (templateType) {
        fresh = applyStructuralTemplate(fresh, templateType);
      }
      this.data.set(fresh);
      this.executeSaveToLocalStorage(fresh);
      this.isArchiveModalOpen.set(false);
      this.isTemplateModalOpen.set(false);
      const label = templateType
        ? templateType === 'sanitaria_rsa' ? 'Struttura Sanitaria / RSA' : templateType === 'recettivo_hotel' ? 'Struttura Ricettiva / Hotel' : 'Edificio Terziario'
        : 'Nuovo sopralluogo vuoto';
      this.showSaveNotification(`Fascicolo inizializzato: ${label}.`);
    } catch (e) {
      console.error('createNewSurvey failed:', e);
    }
  }

  duplicateArchivedSurvey(surveyId: string): void {
    if (typeof window === 'undefined') return;
    try {
      let sourceData: VracuChecklistData | null = null;
      if (this.data().surveyId === surveyId) {
        sourceData = JSON.parse(JSON.stringify(this.data()));
      } else if (this.hydratedSurveysMap.has(surveyId)) {
        sourceData = JSON.parse(JSON.stringify(this.hydratedSurveysMap.get(surveyId)));
      } else if (window.localStorage) {
        const raw = window.localStorage.getItem(SURVEY_PREFIX + surveyId);
        if (raw) sourceData = JSON.parse(raw);
      }
      if (!sourceData) return;

      const newId = `survey-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const nowIso = new Date().toISOString();
      const cloned: VracuChecklistData & { lastSavedTimestamp: string } = {
        ...sourceData,
        issuedRevisions: undefined,
        reviewRequestedAt: undefined,
        surveyId: newId,
        lastSavedTimestamp: nowIso,
        general: {
          ...sourceData.general,
          denominazione: `${sourceData.general.denominazione || 'Sopralluogo'} (Copia)`
        },
        // La copia è un altro documento: chi l'ha firmato non ha firmato questa.
        firme: { ...sourceData.firme, tecnicoFirmaDataUrl: '', referenteFirmaDataUrl: '' }
      };
      this.syncToArchiveList(cloned);
      void this.queueIdbTask(async () => {
        await this.offlineRepo.saveAssessment(cloned, {
          markActive: false,
          enqueueSync: !this.localMode,
          nowIso
        });
        this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
        await this.refreshOfflineStorageStats(false);
      });
      this.showSaveNotification(`Copia creata in archivio: "${cloned.general.denominazione}"`);
    } catch (e) {
      console.error('duplicateArchivedSurvey failed:', e);
    }
  }

  /**
   * Rimuove atomicamente uno, più o tutti i sopralluoghi dall'archivio locale insieme agli snapshot
   * collegati e aggiorna coerentemente il fascicolo attivo in editor senza auto-rigenerare bozze vuote.
   */
  removeSurveysFromLocalStorage(
    surveyIds: string[],
    options: { clearAll?: boolean } = {}
  ): { deletedIds: string[]; removedSnapshotsCount: number; switchedToSurveyId: string | null } {
    const clearAll = !!options.clearAll;
    const deletedIds = clearAll
      ? Array.from(
          new Set([
            ...this.archivedSurveys().map((s) => s.id),
            ...(this.data().surveyId ? [this.data().surveyId!] : [])
          ])
        )
      : Array.from(new Set((surveyIds || []).filter(Boolean)));
    const targetSet = new Set(deletedIds);

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    let removedSnapshotsCount = 0;
    let switchedToSurveyId: string | null = null;

    if (typeof window !== 'undefined') {
      if (clearAll) {
        this.hydratedSurveysMap.clear();
        if (window.localStorage) {
          const keysToRemove: string[] = [];
          for (let i = 0; i < window.localStorage.length; i++) {
            const k = window.localStorage.key(i);
            if (k && k.startsWith(SURVEY_PREFIX)) {
              keysToRemove.push(k);
            }
          }
          for (const k of keysToRemove) {
            window.localStorage.removeItem(k);
          }
        }
      } else {
        for (const id of targetSet) {
          this.hydratedSurveysMap.delete(id);
          window.localStorage?.removeItem(SURVEY_PREFIX + id);
        }
      }

      // Pulizia snapshot collegati
      const prevSnaps = this.snapshots();
      const nextSnaps = clearAll
        ? []
        : prevSnaps.filter((snap) => !snap.data?.surveyId || !targetSet.has(snap.data.surveyId));
      removedSnapshotsCount = prevSnaps.length - nextSnaps.length;
      if (removedSnapshotsCount > 0 || clearAll) {
        this.snapshots.set(nextSnaps);
        if (window.localStorage) {
          if (nextSnaps.length === 0) {
            window.localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
          } else {
            try {
              window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(nextSnaps));
            } catch {
              // ignore
            }
          }
        }
      }

      const updatedArchive = clearAll
        ? []
        : this.archivedSurveys().filter((s) => !targetSet.has(s.id));
      this.archivedSurveys.set(updatedArchive);
      if (window.localStorage) {
        try {
          window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(updatedArchive));
        } catch {
          // ignore
        }
      }

      const currentId = this.data().surveyId || '';
      const activeWasDeleted = clearAll || (!!currentId && targetSet.has(currentId));

      if (clearAll || (activeWasDeleted && updatedArchive.length === 0)) {
        window.localStorage?.removeItem(LOCAL_STORAGE_KEY);
        this.isPristineEmptyDraft.set(true);
        const blank = createInitialChecklistData();
        this.lastAutosavedData = blank;
        this.data.set(blank);
        this.lastSavedTimestamp.set('');
        this.lastPeriodicSnapshotJson = '';
        this.saveStatus.set('idle');
      } else if (activeWasDeleted && updatedArchive.length > 0) {
        const nextId = updatedArchive[0].id;
        const candidate =
          this.hydratedSurveysMap.get(nextId) ||
          (() => {
            const raw = window.localStorage?.getItem(SURVEY_PREFIX + nextId);
            return raw ? (JSON.parse(raw) as VracuChecklistData) : null;
          })();
        if (candidate) {
          try {
            this.sanitizeLoadedData(candidate);
            this.lastAutosavedData = candidate;
            this.isPristineEmptyDraft.set(false);
            this.data.set(candidate);
            try {
              window.localStorage?.setItem(LOCAL_STORAGE_KEY, JSON.stringify(candidate));
            } catch {
              // ignore
            }
            this.lastSavedTimestamp.set(candidate.lastSavedTimestamp || new Date().toISOString());
            this.lastPeriodicSnapshotJson = JSON.stringify(candidate);
            this.saveStatus.set('saved');
            switchedToSurveyId = nextId;
          } catch {
            window.localStorage?.removeItem(LOCAL_STORAGE_KEY);
            this.isPristineEmptyDraft.set(true);
            const blank = createInitialChecklistData();
            this.lastAutosavedData = blank;
            this.data.set(blank);
          }
        }
      }

      void this.queueIdbTask(async () => {
        await this.offlineRepo.deleteAssessments(deletedIds, { clearAll });
        await this.offlineRepo.saveArchiveIndex(updatedArchive);
        await this.offlineRepo.saveSnapshots(nextSnaps);
        await this.offlineRepo.setActiveSurveyId(switchedToSurveyId || (clearAll ? null : this.data().surveyId || null));
        this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
        await this.refreshOfflineStorageStats(false);
      });

      this.archiveRevision.update((v) => v + 1);
    }

    return { deletedIds, removedSnapshotsCount, switchedToSurveyId };
  }

  deleteArchivedSurvey(surveyId: string): void {
    this.openConfirmModal({
      title: 'Elimina Sopralluogo dall\'Archivio',
      message: 'Sei sicuro di voler eliminare definitivamente questo sopralluogo dall\'archivio locale?',
      confirmLabel: 'Elimina Definitivamente',
      isDanger: true,
      onConfirm: () => {
        try {
          this.removeSurveysFromLocalStorage([surveyId]);
          this.showSaveNotification('Sopralluogo eliminato dall\'archivio.', 'warning');
        } catch (e) {
          console.error('deleteArchivedSurvey failed:', e);
          this.showSaveNotification('Errore durante l\'eliminazione dall\'archivio locale.', 'error');
        }
      }
    });
  }

  async exportArchiveJson(managementStore?: ManagementOverlayStore): Promise<string | null> {
    return this.downloadArchive('VRACU_ARCHIVIO_COMPLETO', managementStore);
  }

  /**
   * Builds the complete archive backup (all surveys, media, management data) without downloading it.
   * Throws when the archive is inconsistent or changes while being read.
   */
  async buildArchiveBackup(prefix = 'VRACU_ARCHIVIO_COMPLETO', managementStore?: ManagementOverlayStore):
    Promise<{ filename: string; json: string; stats: { surveysCount: number; photosCount: number; signaturesCount: number } }> {
    if (typeof window === 'undefined') throw new Error('Backup disponibile solo nel browser.');
    this.flushAutoSave();
    await this.idbWriteChain;
    const persistent = typeof indexedDB !== 'undefined' && this.offlineRepo.isSupported;
    if (persistent && this.saveStatus() === 'error') throw new Error('Salvataggio del fascicolo corrente non riuscito.');
    const current = this.data();
    const revision = this.archiveRevision();
    const surveys = persistent ? await this.offlineRepo.loadAllAssessments(true) : this.getAllStoredSurveys();
    const byId = new Map<string, VracuChecklistData>();
    for (const survey of surveys) {
      if (!survey.surveyId || byId.has(survey.surveyId)) throw new Error('Codice fascicolo mancante o duplicato.');
      byId.set(survey.surveyId, survey);
    }
    verifyArchiveIndex(this.archivedSurveys(), byId);
    if (persistent) {
      verifyArchiveIndex((await this.offlineRepo.loadArchiveIndex()) ?? [], byId);
      managementStore ??= (await this.offlineRepo.loadManagementStore()) ?? undefined;
    }
    if (!managementStore) {
      const raw = window.localStorage.getItem('vracu_management_store_v1');
      if (raw) managementStore = JSON.parse(raw);
    }
    const pendingSyncQueue = persistent ? await this.offlineRepo.getSyncQueue() : this.pendingSyncQueue();
    if (current !== this.data() || revision !== this.archiveRevision() || (persistent && this.saveStatus() === 'saving')) {
      throw new Error('Archivio modificato durante l’esportazione. Ripetere il backup.');
    }
    const activeSurveyId = this.isPristineEmptyDraft() ? null : current.surveyId || null;
    const archiveIndex = surveys.map((survey) => this.buildArchivedSummary({
      ...survey, lastSavedTimestamp: survey.lastSavedTimestamp || new Date().toISOString()
    }));
    const bundle = buildOfflineExportBundle({
      activeSurveyId, archiveIndex, surveys, managementStore, pendingSyncQueue,
      alertThresholds: this.alertThresholds(), originOnline: this.isOnline()
    });
    validateArchive(bundle);
    return {
      filename: `${prefix}_${bundle.exportedAt.slice(0, 10)}.json`,
      json: JSON.stringify(bundle, null, 2),
      stats: bundle.stats
    };
  }

  /** Records a completed backup so the reminder and the automatic backup know when the last copy was made. */
  noteManagementChanged(): void {
    const now = new Date();
    markManagementChanged(now);
    this.managementChangedAt.set(now.toISOString());
  }

  recordBackup(record: VracuBackupRecord): void {
    this.lastBackup.set(record);
    saveBackupRecord(record);
  }

  private async downloadArchive(prefix: string, managementStore?: ManagementOverlayStore): Promise<string | null> {
    if (typeof window === 'undefined') return null;
    try {
      const { filename, json, stats } = await this.buildArchiveBackup(prefix, managementStore);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      const { surveysCount, photosCount, signaturesCount } = stats;
      this.recordBackup({ at: new Date().toISOString(), filename, method: 'download' });
      this.showSaveNotification(`Backup preparato (${surveysCount} fascicoli, ${photosCount} foto, ${signaturesCount} firme).`);
      return filename;
    } catch (error) {
      this.showSaveNotification(`Backup interrotto. ${error instanceof Error ? error.message : String(error)}`, 'error');
      return null;
    }
  }

  async importArchiveJson(
    jsonString: string,
    onManagementStoreImported?: (store: ManagementOverlayStore) => void
  ): Promise<boolean> {
    try {
      return await this.restoreValidatedArchive(validateArchive(JSON.parse(jsonString)), onManagementStoreImported);
    } catch (error) {
      this.showSaveNotification(`Ripristino interrotto. ${error instanceof Error ? error.message : String(error)}`, 'error');
      return false;
    }
  }

  private async restoreValidatedArchive(
    { surveys, activeSurveyId, alertThresholds, managementStore }: ReturnType<typeof validateArchive>,
    onManagementStoreImported?: (store: ManagementOverlayStore) => void,
    single = false
  ): Promise<boolean> {
    if (typeof window === 'undefined' || typeof indexedDB === 'undefined' || !this.offlineRepo.isSupported) {
      throw new Error('IndexedDB non disponibile.');
    }
    this.flushAutoSave();
    await this.idbWriteChain;
    if (this.saveStatus() === 'error') throw new Error('Salvare prima le modifiche locali.');
    const current = this.data();
    const revision = this.archiveRevision();
    const now = new Date().toISOString();
    const localSaveRevision = Math.max(Date.now(), this.lastLocalSaveRevision + 1);
    const imported = [...surveys].map(([surveyId, survey]) => {
      this.sanitizeLoadedData(survey);
      return { ...survey, surveyId, lastSavedTimestamp: now, localSaveRevision };
    });
    const active = imported.find((item) => item.surveyId === (activeSurveyId ?? current.surveyId))
      ?? (this.isPristineEmptyDraft() ? imported[0] : undefined);
    const archiveIndex = [
      ...imported.map((item) => this.buildArchivedSummary(item, alertThresholds)),
      ...this.archivedSurveys().filter((item) => !surveys.has(item.id))
    ];
    const restore = await this.offlineRepo.prepareArchiveRestore(
      imported, { archiveIndex, activeSurveyId: active?.surveyId, alertThresholds, managementStore }
    );
    const replacements: string[] = [];
    if (restore.conflicts.length) replacements.push('fascicoli locali o operazioni in coda (' + restore.conflicts.length + ')');
    if (alertThresholds) replacements.push('le soglie di allerta');
    if (managementStore) replacements.push('l’intero archivio gestionale locale');
    if (replacements.length) {
      const accepted = await new Promise<boolean>((resolve) => this.openConfirmModal({
        title: 'Conferma ripristino',
        message: `Il ripristino sostituirà ${replacements.join(', ')}. I fascicoli importati saranno in coda per la sincronizzazione.`,
        confirmLabel: 'Ripristina',
        isDanger: true,
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false)
      }));
      if (!accepted) return false;
    }
    await this.enqueueIdbTask(async () => {
      if (current !== this.data() || revision !== this.archiveRevision() || this.isCloudSyncing() || this.saveStatus() === 'saving') {
        throw new Error('Archivio in aggiornamento. Ripetere l’importazione.');
      }
      await restore.commit();
    });

    // Update the UI and fallback copies only after the IndexedDB transaction completes.
    const mirror = (key: string, value: unknown) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // The complete archive is already committed to IndexedDB.
      }
    };
    for (const survey of imported) {
      this.hydratedSurveysMap.set(survey.surveyId, survey);
      mirror(SURVEY_PREFIX + survey.surveyId, stripHeavyMediaForLocalStorageFallback(survey));
    }
    this.archivedSurveys.set(archiveIndex);
    this.archiveRevision.update((v) => v + 1);
    mirror(ARCHIVE_STORAGE_KEY, archiveIndex);
    if (alertThresholds) {
      this.alertThresholds.set(alertThresholds);
      mirror(ALERT_THRESHOLDS_STORAGE_KEY, alertThresholds);
    }
    if (managementStore) {
      mirror('vracu_management_store_v1', managementStore);
      onManagementStoreImported?.(managementStore);
    }
    if (active && current === this.data()) {
      this.lastLocalSaveRevision = localSaveRevision;
      this.setCommittedCloudSurvey(active);
      this.lastPeriodicSnapshotJson = JSON.stringify(active);
    }
    if (single && active) {
      this.createSnapshot('manuale', current);
      this.createSnapshot('import', active);
    }
    this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue().catch(() => this.pendingSyncQueue()));
    await this.refreshOfflineStorageStats(false);
    this.showSaveNotification(single ? 'File di sopralluogo importato e salvato.' :
      `Ripristino completato. Fascicoli importati nell’archivio locale: ${imported.length}.`);
    return true;
  }

  // --- PHOTOGRAPHIC DOCUMENTATION ---
  addPhoto(photo: VracuPhoto): void {
    this.data.update((d) => {
      const photos = [...(d.photos || []), photo];
      return {
        ...d,
        photos,
        general: {
          ...d.general,
          fotoScatti: String(photos.length),
          fotoEseguita: 'SI'
        }
      };
    });
    this.saveNow('manuale');
    this.showSaveNotification(`Foto allegata con successo (${this.data().photos?.length || 0} totali).`);
  }

  removePhoto(photoId: string): void {
    this.data.update((d) => {
      const photos = (d.photos || []).filter((p) => p.id !== photoId);
      return {
        ...d,
        photos,
        general: {
          ...d.general,
          fotoScatti: String(photos.length),
          fotoEseguita: photos.length > 0 ? 'SI' : 'NON_VERIFICATO'
        }
      };
    });
    if (this.activePhoto()?.id === photoId) {
      this.activePhoto.set(null);
      this.isPhotoModalOpen.set(false);
    }
    this.saveNow('manuale');
    this.showSaveNotification('Foto rimossa dalla check list.');
  }

  updatePhotoCaption(photoId: string, caption: string, sectionRef?: string, componentLabel?: string): void {
    this.data.update((d) => {
      const photos = (d.photos || []).map((p) => {
        if (p.id === photoId) {
          return {
            ...p,
            caption,
            ...(sectionRef ? { sectionRef } : {}),
            ...(componentLabel ? { componentLabel } : {})
          };
        }
        return p;
      });
      return { ...d, photos };
    });
    this.saveNow('manuale');
    this.showSaveNotification('Didascalia fotografica aggiornata.');
  }

  async processImageUpload(file: File, sectionRef = 'generale', componentLabel = 'Rilievo di campo'): Promise<void> {
    if (!file || !file.type.startsWith('image/')) {
      this.showSaveNotification('Seleziona un file immagine valido (JPG, PNG, WebP).', 'warning');
      return;
    }

    try {
      const dataUrl = await this.compressImageFile(file, 1200, 0.72);
      const newPhoto: VracuPhoto = {
        id: `photo-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        dataUrl,
        caption: '',
        sectionRef,
        componentLabel,
        timestamp: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) + ' · ' + new Date().toLocaleDateString('it-IT')
      };
      this.addPhoto(newPhoto);
    } catch (e) {
      console.error('Error compressing image:', e);
      this.showSaveNotification('Impossibile elaborare l\'immagine.', 'error');
    }
  }

  private compressImageFile(file: File, maxDimension: number, quality: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (readerEvent) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(readerEvent.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = readerEvent.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  openPhotoModal(photo: VracuPhoto): void {
    this.activePhoto.set(photo);
    this.isPhotoModalOpen.set(true);
  }

  closePhotoModal(): void {
    this.activePhoto.set(null);
    this.isPhotoModalOpen.set(false);
  }

  // --- STRUCTURAL TEMPLATES ---
  applyTemplate(templateType: VracuTemplateType): void {
    this.openConfirmModal({
      title: 'Applica Template Struttura',
      message: 'Vuoi applicare questo modello preimpostato? Imposta tipologia, classe e tabella di riferimento. Impianti, documenti e misure già scritti restano invariati; quelli non verificati restano da verificare.',
      confirmLabel: 'Applica Template',
      onConfirm: () => {
        const before = this.data();
        const templated = applyStructuralTemplate(before, templateType);
        const updated = this.alignLegionellaLimits({ ...templated, structure: before.structure }, templated.structure);
        this.data.set(updated);
        this.isTemplateModalOpen.set(false);
        this.saveNow('manuale');
        const label =
          templateType === 'sanitaria_rsa'
            ? 'Struttura Sanitaria / RSA'
            : templateType === 'recettivo_hotel'
            ? 'Struttura Ricettiva / Hotel'
            : 'Edificio Terziario / Uffici';
        this.showSaveNotification(`Template "${label}" applicato con successo.`);
      }
    });
  }

  // --- VIEW TOGGLES FOR FIELD MEASUREMENTS ---
  toggleView81(mode: 'table' | 'cards'): void {
    this.isTableView81.set(mode);
  }

  toggleView86(mode: 'table' | 'cards'): void {
    this.isTableView86.set(mode);
  }

  /**
   * Modifica dalla Scheda di campo: scrive nelle sezioni collegate e applica subito le regole
   * automatiche (Sez. 5, 7, 9), senza avviso a ogni tocco: la scheda mostra già l'effetto.
   */
  updateFieldSheet(change: (data: VracuChecklistData) => VracuChecklistData): void {
    const before = this.data();
    const edited = change(before);
    if (edited === before) return;
    const changed = refreshTmvNotes(before, edited, this.alertThresholds());
    const updatedData = applyDeclaredAnswers(applySection8AutoRules(syncFieldPlants(changed), this.alertThresholds()).updatedData);
    updatedData.istisanAssessment = calculateIstisanRisk(updatedData, this.alertThresholds());
    this.data.set(updatedData);
  }

  // --- AUTOMATIC CROSS-SECTION HOOKS (SECTION 8 -> SECTION 5 & SECTION 7) ---
  runSection8AutoRules(): void {
    const current = this.data();
    const { updatedData, notifications } = applySection8AutoRules(current, this.alertThresholds());
    this.data.set({ ...applyDeclaredAnswers(updatedData) });
    if (notifications.length > 0) {
      this.showSaveNotification(`Sincronizzazione automatica: ${notifications.join(' · ')}`);
    }
  }

  // --- AI & DETERMINISTIC GENERATOR FOR § 8.1 ("STATO DI FATTO") IN SECTION 9 ---
  /** Esito con cui generare il testo: quello scelto; «non verificato» (valore iniziale) cede a quello suggerito dai dati. */
  private esitoForGeneration(data: VracuChecklistData, componentId: string): { esito: Sez9Esito; changed: boolean } {
    const current = data.sez9Components[componentId]?.esito || '';
    const suggested = buildComponentStatoDiFattoContext(data, componentId).suggestedEsito;
    if (!current) return { esito: suggested, changed: false };
    if (current === 'non_verificato' && suggested !== 'non_verificato') return { esito: suggested, changed: true };
    return { esito: current, changed: false };
  }

  async generateStatoDiFattoForComponent(componentId: string, onlyIfEmpty = false): Promise<'written' | 'proposed' | 'kept'> {
    const current = this.data();
    const existing = current.sez9Components[componentId]?.statoDiFatto?.trim() || '';
    if (onlyIfEmpty && !isGeneratedStatoDiFatto(current, componentId, existing)) return 'kept';
    const { esito, changed } = this.esitoForGeneration(current, componentId);
    const ctx = buildComponentStatoDiFattoContext(current, componentId, esito);
    this.generatingComponentId.set(componentId);

    try {
      let finalParagraph = ctx.deterministicParagraph;
      let usedAi = false;

      // Per «non presente» e «non verificato» il testo è una dichiarazione fissa: l'IA non aggiunge nulla.
      if (this.isOnline() && esito !== 'non_presente' && esito !== 'non_verificato') {
        try {
          const res = await fetch('/api/ai/generate-stato-di-fatto', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...ctx,
              esitoLabel: SEZ9_ESITO_LABELS[esito],
              strutturaDenominazione: current.general.denominazione,
              strutturaTipologia: current.structure.tipologia
            })
          });
          if (res.ok) {
            const result = await res.json();
            if (result?.text) {
              finalParagraph = result.text;
              usedAi = result.source === 'ai';
            }
          }
        } catch {
          // Fallback to deterministic paragraph silently
        }
      }

      const currentComp = this.data().sez9Components[componentId];
      const latest = currentComp?.statoDiFatto?.trim() || '';
      const notes = [
        changed ? `esito impostato a «${SEZ9_ESITO_LABELS[esito]}» in base ai dati raccolti` : '',
        ...ctx.warnings
      ].filter(Boolean);
      const tail = notes.length ? ` Nota: ${notes.join(' ')}` : '';
      if (latest && latest !== finalParagraph.trim() && !isGeneratedStatoDiFatto(this.data(), componentId, latest)) {
        if (onlyIfEmpty) return 'kept';
        this.generatedProposal.set({ target: componentId, text: finalParagraph, esito });
        this.showSaveNotification(`"${ctx.componentTitle}": il testo che hai scritto è stato conservato. Il testo generato è sotto, da confermare.${tail}`);
        return 'proposed';
      }
      if (this.generatedProposal()?.target === componentId) this.generatedProposal.set(null);
      this.updateSez9Component(componentId, esito, finalParagraph, true);
      if (!onlyIfEmpty || notes.length) {
        this.showSaveNotification(`Stato di fatto per "${ctx.componentTitle}" (${SEZ9_ESITO_LABELS[esito]}) generato dai rilievi${usedAi ? ' e riformulato con IA' : ''}.${tail}`);
      }
      return 'written';
    } finally {
      this.generatingComponentId.set(null);
    }
  }

  /**
   * Scelta dell'esito in Sez. 9: il testo generato in automatico segue l'esito.
   * Se il campo è vuoto o contiene ancora un testo generato, viene riscritto; se l'ha scritto il tecnico,
   * il nuovo testo è proposto sotto, senza toccare il suo.
   */
  selectSez9Esito(componentId: string, esito: Sez9Esito): void {
    const before = this.data();
    const text = before.sez9Components[componentId]?.statoDiFatto?.trim() || '';
    const wasGenerated = !text || isGeneratedStatoDiFatto(before, componentId, text);
    this.updateSez9Component(componentId, esito, before.sez9Components[componentId]?.statoDiFatto);
    const ctx = buildComponentStatoDiFattoContext(this.data(), componentId, esito);
    const warn = ctx.warnings.length ? ` Nota: ${ctx.warnings.join(' ')}` : '';
    if (wasGenerated) {
      if (this.generatedProposal()?.target === componentId) this.generatedProposal.set(null);
      this.updateSez9Component(componentId, esito, ctx.deterministicParagraph, true);
      if (text || warn) this.showSaveNotification(`Stato di fatto di "${ctx.componentTitle}" riscritto per l'esito «${SEZ9_ESITO_LABELS[esito]}».${warn}`);
    } else {
      this.generatedProposal.set({ target: componentId, text: ctx.deterministicParagraph, esito });
      this.showSaveNotification(`"${ctx.componentTitle}": esito «${SEZ9_ESITO_LABELS[esito]}». Il tuo testo è stato conservato; il testo per questo esito è sotto, da confermare.${warn}`);
    }
  }

  async generateAllStatiDiFatto(): Promise<void> {
    this.isGeneratingAllComponents.set(true);
    try {
      let written = 0;
      let kept = 0;
      for (const comp of VRACU_SCHEMA.section9) {
        const outcome = await this.generateStatoDiFattoForComponent(comp.id, true);
        if (outcome === 'written') written++;
        else kept++;
      }
      this.showSaveNotification(
        kept
          ? `Stato di fatto generato per ${written} componenti. ${kept} testi già scritti sono rimasti invariati: per rigenerarli usa il pulsante del singolo componente.`
          : `Stato di fatto generato per tutti i ${written} componenti.`
      );
    } finally {
      this.isGeneratingAllComponents.set(false);
    }
  }

  // --- AI & DETERMINISTIC GENERATOR FOR CAPITOLO 5 (SECTION 3.5) ---
  async generateCapitolo5(): Promise<void> {
    const current = this.data();
    const deterministicText = buildCapitolo5DeterministicText(current);
    this.isGeneratingCap5.set(true);

    try {
      let finalText = deterministicText;
      let usedAi = false;

      if (this.isOnline()) {
        try {
          const res = await fetch('/api/ai/generate-capitolo-5', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              deterministicText,
              strutturaDenominazione: current.general.denominazione,
              strutturaTipologia: this.priorityClassification().tipologiaStrutturaLabel,
              classePriorita: this.priorityClassification().classeLabel
            })
          });
          if (res.ok) {
            const result = await res.json();
            if (result?.text) {
              finalText = result.text;
              usedAi = result.source === 'ai';
            }
          }
        } catch {
          // Fallback to deterministic text
        }
      }

      const existing = this.data().descrizioneLiberaImpianto?.trim() || '';
      if (existing && existing !== finalText.trim()) {
        this.generatedProposal.set({ target: 'cap5', text: finalText });
        this.showSaveNotification('Il testo che hai scritto è stato conservato. La descrizione generata è sotto, da confermare.');
        return;
      }
      this.data.update((d) => ({
        ...d,
        descrizioneLiberaImpianto: finalText
      }));
      this.showSaveNotification(`Descrizione della rete generata dai dati del sopralluogo${usedAi ? ' e riformulata con IA' : ''}. Rileggila prima di emettere la relazione.`);
    } finally {
      this.isGeneratingCap5.set(false);
    }
  }

  /** Applica il testo generato in attesa: lo sostituisce a quello esistente o lo aggiunge in coda. */
  applyGeneratedProposal(mode: 'replace' | 'append'): void {
    const proposal = this.generatedProposal();
    if (!proposal) return;
    const merge = (existing: string) => (mode === 'append' && existing.trim() ? `${existing.trimEnd()}\n\n${proposal.text}` : proposal.text);
    if (proposal.target === 'cap5') {
      this.data.update((d) => ({ ...d, descrizioneLiberaImpianto: merge(d.descrizioneLiberaImpianto || '') }));
    } else {
      const comp = this.data().sez9Components[proposal.target];
      const esito = proposal.esito || comp?.esito || buildComponentStatoDiFattoContext(this.data(), proposal.target).suggestedEsito;
      this.updateSez9Component(proposal.target, esito, merge(comp?.statoDiFatto || ''), mode === 'replace');
    }
    this.generatedProposal.set(null);
  }

  discardGeneratedProposal(): void {
    this.generatedProposal.set(null);
  }

  // --- CHECK-LIST MANUTENZIONE TMV E MISCELATORI (SEZ. 8-TER) ---
  private updateTmvAuditState(updater: (current: TmvAuditData) => TmvAuditData): void {
    this.updateDeclared((d) => {
      const currentTmv = d.tmvAudit || createDefaultTmvAuditData();
      const nextTmv = updater(currentTmv);
      const nextData = refreshTmvNotes(d, { ...d, tmvAudit: nextTmv }, this.alertThresholds());
      nextData.istisanAssessment = calculateIstisanRisk(nextData, this.alertThresholds());
      return nextData;
    });
  }

  setTmvPresence(presente: FourState): void {
    this.updateTmvAuditState((tmv) => ({
      ...tmv,
      presente
    }));
  }

  updateTmvNaMotivo(naMotivo: string): void {
    this.updateTmvAuditState((tmv) => ({
      ...tmv,
      naMotivo
    }));
    this.data.update((d) => ({
      ...d,
      naMotivi: {
        ...(d.naMotivi || {}),
        tmv_presente: naMotivo
      }
    }));
  }

  updateTmvChecklistItem(itemId: string, risposta?: FourState, nota?: string): void {
    const note = risposta === undefined ? nota : this.noteFor('tmv', itemId, risposta, nota);
    this.updateTmvAuditState((tmv) => {
      const prevItem = tmv.checklist?.[itemId] || { id: itemId, risposta: 'NON_VERIFICATO', note: '' };
      const nextRisposta: FourState = risposta ?? prevItem.risposta ?? 'NON_VERIFICATO';
      return {
        ...tmv,
        presente: tmv.presente === 'NON_VERIFICATO' && nextRisposta !== 'NON_VERIFICATO' ? 'SI' : tmv.presente,
        checklist: {
          ...tmv.checklist,
          [itemId]: {
            ...prevItem,
            id: itemId,
            risposta: nextRisposta,
            note: note !== undefined ? note : prevItem.note
          }
        }
      };
    });
  }

  markAllTmvChecksCompliant(): void {
    this.updateTmvAuditState((tmv) => {
      const nextChecklist = { ...tmv.checklist };
      for (const def of VRACU_SCHEMA.tmvChecklist) {
        const prev = nextChecklist[def.id];
        nextChecklist[def.id] = {
          id: def.id,
          risposta: 'SI',
          note: prev?.note || 'Verifica manutenzione/taratura conforme.'
        };
      }
      return {
        ...tmv,
        presente: 'SI',
        checklist: nextChecklist
      };
    });
    this.showSaveNotification('Tutte le 8 voci TMV impostate su "Sì (Conforme)".');
  }

  addTmvDeviceRow(): void {
    const newRow: TmvDeviceRow = {
      id: `tmv-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      ubicazione: '',
      tipologia: 'doccia_miscelatore',
      tempAcsMonteC: '',
      tempAfsMonteC: '',
      tempMiscelataC: '',
      lunghezzaTrattoValleM: '',
      valvoleRitegno: 'NON_VERIFICATO',
      puliziaFiltri: 'NON_VERIFICATO',
      testFailSafe: 'NON_VERIFICATO',
      dataUltimaManutenzione: '',
      note: ''
    };
    this.updateTmvAuditState((tmv) => ({
      ...tmv,
      presente: tmv.presente === 'NON_VERIFICATO' ? 'SI' : tmv.presente,
      devices: [...(tmv.devices || []), newRow]
    }));
  }

  updateTmvDeviceRow(rowId: string, patch: Partial<TmvDeviceRow>): void {
    this.updateTmvAuditState((tmv) => ({
      ...tmv,
      devices: (tmv.devices || []).map((row) => (row.id === rowId ? { ...row, ...patch } : row))
    }));
  }

  removeTmvDeviceRow(rowId: string): void {
    this.updateTmvAuditState((tmv) => ({
      ...tmv,
      devices: (tmv.devices || []).filter((row) => row.id !== rowId)
    }));
  }

  updateTmvGeneralNotes(noteGenerali: string): void {
    this.updateTmvAuditState((tmv) => ({
      ...tmv,
      noteGenerali
    }));
  }

  applyTmvCorrelationToMatrix(): void {
    this.data.update((d) => {
      const updatedNodes = applyTmvCorrelationToThreeStageNodes(d, this.alertThresholds());
      const next: VracuChecklistData = {
        ...d,
        threeStageRiskNodes: updatedNodes
      };
      next.istisanAssessment = calculateIstisanRisk(next, this.alertThresholds());
      return next;
    });
    this.showSaveNotification(
      "Evidenze TMV Sez. 8-ter sincronizzate sull'evento Terminali (Nodo 5): verificare e rivalutare manualmente P e G in Sez. 6."
    );
  }

  setReportTextOverride(
    scope: ReportTextScope,
    key: string,
    value: string,
    defaultText?: string
  ): void {
    this.data.update((d) => ({
      ...d,
      reportTextOverrides: setReportTextOverrideValue(d.reportTextOverrides, scope, key, value, defaultText)
    }));
  }

  /**
   * A text edited in the final report preview shows the printed numbering: it is stored with the default numbering,
   * so its § and chapter references stay right after any later change of order.
   */
  setFinalReportText(scope: ReportTextScope, key: string, value: string): void {
    const numbering = reportNumbering(this.sectionItems(), this.data().reportOrder, this.sectionExcluded());
    this.setReportTextOverride(scope, key, canonicalReferences(value, numbering));
  }

  resetReportTextOverride(scope: ReportTextScope, key: string): void {
    this.data.update((d) => ({
      ...d,
      reportTextOverrides: resetSingleReportTextOverride(d.reportTextOverrides, scope, key)
    }));
  }

  resetAllReportTextOverrides(scope: ReportTextScope): void {
    this.data.update((d) => ({
      ...d,
      reportTextOverrides: resetScopeReportTextOverrides(d.reportTextOverrides, scope)
    }));
    const label = scope === 'word' ? 'Relazione Word' : 'Report A4 / PDF';
    this.showSaveNotification(`Testi personalizzati (${label}) ripristinati ai valori automatici del sopralluogo.`);
  }

  showSaveNotification(msg: string, type: 'success' | 'error' | 'warning' = 'success'): void {
    this.toastType.set(type);
    this.saveMessage.set(msg);
    setTimeout(() => {
      if (this.saveMessage() === msg) {
        this.saveMessage.set('');
      }
    }, 4500);
  }
}

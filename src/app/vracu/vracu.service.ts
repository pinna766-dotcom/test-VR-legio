import { withConfirmedPrescriptions } from './vracu-report-actions';
import type { NonConformityRecord } from './management/vracu-management.types';
import type { ReportSectionId } from './vracu-report-sections';
import { computed, effect, Injectable, signal } from '@angular/core';
import {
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
  VracuTemplateType
} from './vracu.types';
import {
  applySection8AutoRules,
  applyStructuralTemplate,
  applyTmvCorrelationToThreeStageNodes,
  areAlertThresholdsDefault,
  buildCapitolo5DeterministicText,
  buildComponentStatoDiFattoContext,
  buildRecommendedCorrectiveActions,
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
  proposePriorityClassForStructure,
  recalculateSurveyForAlertThresholds,
  recalculateThreeStageNode,
  resolveCasesPresence,
  resolveConfirmationState,
  sanitizeAlertThresholds,
  syncPlantPresence,
  syncRecommendedPointsToSection88,
  toggleCorrectiveActionInList,
  validateSurveyState
} from './vracu.logic';
import {
  CORRECTIVE_ACTIONS_CATALOG,
  DEFAULT_ALERT_THRESHOLDS,
  PRIORITY_STRUCTURE_SUBTYPES,
  VRACU_SCHEMA
} from './vracu.constants';
import {
  createFollowUpSurvey, CROSS_CHECK_RULESET, IssuedSurveyRevision, findRevisionByFileHash, sameSurveyRevision, sha256Hex,
  surveyRevisionSnapshot
} from './vracu-workflow';
import { previewLabImport } from './vracu-lab-import';
import { IS_STANDALONE_HTML } from '../standalone-html';
import type { ExcelExportOptions } from './vracu.excel';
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
  stripHeavyMediaForLocalStorageFallback,
  buildLightLocalStorageMirror,
  restoreStrippedContent,
  SyncQueueEntry,
  SyncQueueRunResult,
  VracuOfflineRepository
} from './vracu.indexeddb';

const LOCAL_STORAGE_KEY = 'vracu_checklist_current_v1';
const SNAPSHOTS_STORAGE_KEY = 'vracu_history_snapshots_v1';
const ARCHIVE_STORAGE_KEY = 'vracu_surveys_archive_v1';
const ALERT_THRESHOLDS_STORAGE_KEY = 'vracu_alert_thresholds_v1';
const SURVEY_PREFIX = 'vracu_survey_';
const MAX_SNAPSHOTS = 15;

// Le librerie Word, PDF ed Excel pesano circa metà dell'app: si caricano solo al primo export.
const loadPdf = () => import('./vracu.pdf');
const loadWord = () => import('./vracu.docx');
const loadExcel = () => import('./vracu.excel');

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
  readonly isPristineEmptyDraft = signal<boolean>(false);
  private suppressNextAutoSaveEffect = false;
  readonly isTableView81 = signal<'table' | 'cards'>('table');
  readonly isTableView86 = signal<'table' | 'cards'>('table');
  readonly isCloudSyncing = signal<boolean>(false);
  readonly serverCloudAvailable = false;
  private readonly cloudDisabledMessage = 'Sincronizzazione cloud disattivata: usa il salvataggio locale o il backup.';
  readonly cloudSurveys = signal<CloudSurveySummary[]>([]);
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
  private userEditedBeforeIdbHydration = false;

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
  private lastSavedJsonHash = '';
  private lastStorageStatsRefresh = 0;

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

  // Prevalenza e interpretazione del lotto microbiologico (Sezione 8.8)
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
    return evaluateCrossConsistencyChecks(this.data(), this.alertThresholds());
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

  private guardDeliveryExport(exportFormat: 'PDF' | 'Word (.docx)' | 'HTML'): boolean {
    const blockers = this.deliveryBlockers();
    if (blockers.length > 0) {
      this.deliveryBlockModalRequest.set({ exportFormat, blockers });
      this.showSaveNotification(
        `Consegna bloccata: risolvi ${blockers.length} ${blockers.length === 1 ? 'incoerenza bloccante' : 'incoerenze bloccanti'} prima di esportare in ${exportFormat}.`,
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

  readonly uncompiledCategoryCounts = computed(() => {
    const list = this.uncompiledFields();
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

    // 2. Load recovery snapshots and local archive synchronously
    this.loadSnapshots();
    this.loadArchivedSurveys();

    // 3. Asynchronous primary hydration from IndexedDB (restores full assessments, photo Blobs, signature Blobs & sync queue)
    if (typeof window !== 'undefined') {
      void this.hydrateFromIndexedDb();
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
          try {
            const remoteData = JSON.parse(event.newValue);
            if (remoteData && typeof remoteData === 'object' && remoteData.general && remoteData.frAnswers) {
              const remoteTs = remoteData.lastSavedTimestamp || '';
              if (remoteTs && remoteTs !== this.lastSavedTimestamp()) {
                this.sanitizeLoadedData(remoteData);
                this.suppressNextAutoSaveEffect = true;
                this.data.set(remoteData);
                this.lastSavedTimestamp.set(remoteTs);
                this.saveStatus.set('saved');
                this.showSaveNotification('Dati sincronizzati da un\'altra finestra del browser.');
              }
            }
          } catch (e) {
            console.warn('Cross-tab sync error:', e);
          }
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
        this.showSaveNotification('VRACU installata con successo come applicazione su questo PC!');
      });
      const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      this.isPwaInstalled.set(isStandalone);
    }

    // 8. Reactive debounced effect for all form input changes (persists to IndexedDB + localStorage mirror)
    effect(() => {
      const current = this.data();
      if (typeof window === 'undefined') return;

      if (this.suppressNextAutoSaveEffect) {
        this.suppressNextAutoSaveEffect = false;
        return;
      }

      if (!this.idbReady()) {
        this.userEditedBeforeIdbHydration = true;
      }

      if (this.isPristineEmptyDraft()) {
        this.isPristineEmptyDraft.set(false);
      }

      if (!this.isAutoSaveActive()) {
        return;
      }

      this.saveStatus.set('saving');
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
      }

      // Fast responsive debounce (350ms) to persist keystrokes, photos & signatures promptly
      this.debounceTimer = setTimeout(() => {
        this.executeSaveToLocalStorage(current);
      }, 350);
    });

    // 9. Start periodic auto-save interval timer (e.g. creates restore snapshots every 30s)
    this.restartPeriodicTimer();
  }

  private queueIdbTask(task: () => Promise<void>): Promise<void> {
    this.idbWriteChain = this.idbWriteChain
      .then(task)
      .catch((err) => {
        console.warn('IndexedDB background persistence error:', err);
      });
    return this.idbWriteChain;
  }

  private async hydrateFromIndexedDb(): Promise<void> {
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
      const [storedThresholds, autoSyncPref, lastSyncAt, storedSnapshots, storedArchiveIndex, storedQueue, allAssessments, activeSurveyId] =
        await Promise.all([
          this.offlineRepo.loadAlertThresholds(),
          this.offlineRepo.getAutoSyncOnReconnect(),
          this.offlineRepo.getLastCloudSyncTimestamp(),
          this.offlineRepo.loadSnapshots(),
          this.offlineRepo.loadArchiveIndex(),
          this.offlineRepo.getSyncQueue(),
          this.offlineRepo.loadAllAssessments(),
          this.offlineRepo.getActiveSurveyId()
        ]);

      if (storedThresholds) {
        this.alertThresholds.set(sanitizeAlertThresholds(storedThresholds));
      }
      this.autoSyncOnReconnect.set(autoSyncPref);
      this.lastCloudSyncTimestamp.set(lastSyncAt);
      this.pendingSyncQueue.set(storedQueue);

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

      // Hydrate active survey (including binary photo Blobs and signature canvas PNGs)
      // unless user already started typing before hydration finished
      if (!this.userEditedBeforeIdbHydration && allAssessments.length > 0) {
        const target =
          (activeSurveyId ? this.hydratedSurveysMap.get(activeSurveyId) : null) ||
          allAssessments[0];
        if (target) {
          this.suppressNextAutoSaveEffect = true;
          this.isPristineEmptyDraft.set(false);
          this.data.set(target);
          const ts = target.lastSavedTimestamp || new Date().toISOString();
          this.lastSavedTimestamp.set(ts);
          this.lastSavedJsonHash = JSON.stringify(target);
          this.saveStatus.set('saved');
        }
      } else if (this.userEditedBeforeIdbHydration) {
        // The user started typing on the lightweight localStorage copy: bring back photos,
        // signatures and issued documents from IndexedDB so the next save does not drop them.
        const current = this.data();
        const stored = current.surveyId ? this.hydratedSurveysMap.get(current.surveyId) : null;
        const restored = restoreStrippedContent(current, stored);
        if (restored !== current) this.data.set(restored);
      }

      this.archiveRevision.update((v) => v + 1);
      this.idbReady.set(true);
      await this.refreshOfflineStorageStats(true);

      // If the app starts online after an offline session, automatically flush queued edits
      if (this.serverCloudAvailable && this.isOnline() && this.autoSyncOnReconnect() && this.pendingSyncCount() > 0) {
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

  private buildArchivedSummary(payload: VracuChecklistData & { lastSavedTimestamp: string }): ArchivedSurveySummary {
    const surveyId = payload.surveyId || `survey-${Date.now()}`;
    const thresholds = this.alertThresholds();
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
    if (!this.serverCloudAvailable) {
      this.showSaveNotification('Connessione ripristinata. I fascicoli restano salvati in locale.');
      return;
    }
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
    if (this.isPristineEmptyDraft()) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    const current = this.data();
    this.executeSaveToLocalStorage(current);
  }

  private executeSaveToLocalStorage(
    currentData: VracuChecklistData,
    options: { enqueueSync?: boolean } = { enqueueSync: true }
  ): boolean {
    if (typeof window === 'undefined') return false;
    const timestamp = new Date().toISOString();
    const surveyId = currentData.surveyId || `survey-${Date.now()}`;
    const payload: VracuChecklistData & { lastSavedTimestamp: string } = {
      ...currentData,
      surveyId,
      lastSavedTimestamp: timestamp
    };

    // Keep in-memory hydrated survey mirror up-to-date immediately (with all photos & signatures intact)
    this.hydratedSurveysMap.set(surveyId, payload);
    this.lastSavedTimestamp.set(timestamp);
    this.isPristineEmptyDraft.set(false);

    // 1. Primary durable persistence in IndexedDB (stores full state + binary photo Blobs + canvas signature Blobs + sync queue)
    const shouldEnqueueSync = !this.localMode && options.enqueueSync !== false;
    if (this.offlineRepo.isSupported) {
      this.saveStatus.set('saving');
      void this.queueIdbTask(async () => {
        try {
          await this.offlineRepo.saveAssessment(payload, {
            markActive: true,
            enqueueSync: shouldEnqueueSync,
            syncStatus: this.localMode ? 'offline_only' : shouldEnqueueSync ? 'pending' : 'synced',
            nowIso: timestamp
          });
          if (this.lastSavedTimestamp() === timestamp) this.saveStatus.set('saved');
          const queue = await this.offlineRepo.getSyncQueue();
          this.pendingSyncQueue.set(queue);
          // Storage estimate is costly: refresh it at most every 30 s during autosave.
          if (Date.now() - this.lastStorageStatsRefresh > 30_000) {
            this.lastStorageStatsRefresh = Date.now();
            await this.refreshOfflineStorageStats(false);
          }
        } catch (idbErr) {
          console.warn('IndexedDB save failed:', idbErr);
          if (this.lastSavedTimestamp() === timestamp) this.saveStatus.set('error');
        }
      });
    }

    // 2. Secondary synchronous localStorage mirror.
    // With IndexedDB active the mirror is lightweight (no photos, signatures or issued Word/PDF):
    // serializing the full survey at every keystroke made typing sluggish on tablets.
    const jsonStr = JSON.stringify(payload);
    this.lastSavedJsonHash = jsonStr;
    let localStorageOk = false;
    if (window.localStorage) {
      try {
        window.localStorage.setItem(
          LOCAL_STORAGE_KEY,
          this.offlineRepo.isSupported ? JSON.stringify(buildLightLocalStorageMirror(payload)) : jsonStr
        );
        localStorageOk = true;
      } catch (err: unknown) {
        if (this.isQuotaExceeded(err)) {
          this.pruneOldSnapshots(5);
          try {
            // IndexedDB already holds all full binary photos & signatures; write lightweight mirror to localStorage
            const lightPayload = stripHeavyMediaForLocalStorageFallback(payload);
            window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(lightPayload));
            localStorageOk = true;
          } catch {
            // IndexedDB remains the primary durable store
            localStorageOk = this.offlineRepo.isSupported;
          }
        } else {
          console.warn('LocalStorage mirror save failed (IndexedDB active):', err);
          localStorageOk = this.offlineRepo.isSupported;
        }
      }
    }

    this.syncToArchiveList(payload);
    if (!this.offlineRepo.isSupported) this.saveStatus.set(localStorageOk ? 'saved' : 'error');
    return localStorageOk || this.offlineRepo.isSupported;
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
          this.lastSavedJsonHash = JSON.stringify(parsed);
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
      const { updatedData } = recalculateSurveyForAlertThresholds(this.data(), normalized, {
        syncLegionellaRowLimits: true
      });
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
      const { updatedData } = recalculateSurveyForAlertThresholds(this.data(), defaults, {
        syncLegionellaRowLimits: true
      });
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

      this.executeSaveToLocalStorage(current);

      // Create snapshot if data changed since last snapshot
      if (currentJson !== this.lastSavedJsonHash) {
        this.createSnapshot('auto_periodico', current);
        this.lastSavedJsonHash = currentJson;
      }
    } catch (e) {
      console.warn('Periodic auto-save snapshot error:', e);
    }
  }

  saveNow(trigger: VracuSnapshot['trigger'] = 'manuale'): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    this.saveStatus.set('saving');
    const current = this.data();
    const success = this.executeSaveToLocalStorage(current);
    if (success) {
      this.createSnapshot(trigger, current);
      this.showSaveNotification(`Check list salvata in locale (${new Date().toLocaleTimeString('it-IT')})`);
    } else {
      this.showSaveNotification('Errore nel salvataggio locale (memoria esaurita o restrizioni browser).');
    }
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
  }): void {
    this.pendingConfirm.set(config);
  }

  cancelConfirmModal(): void {
    this.pendingConfirm.set(null);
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
  async syncToCloud(): Promise<boolean> {
    if (!this.serverCloudAvailable) { this.cloudSyncError.set(this.cloudDisabledMessage); return false; }
    if (!this.isOnline()) {
      this.cloudSyncError.set('Dispositivo offline: impossibile sincronizzare con il server cloud. I dati restano al sicuro in IndexedDB locale.');
      this.flushAutoSave();
      return false;
    }

    this.isCloudSyncing.set(true);
    this.cloudSyncError.set('');

    try {
      const current = this.data();
      const surveyId = current.surveyId || `survey-${Date.now()}`;
      const payloadToSync = { ...current, surveyId, issuedRevisions: undefined, reviewRequestedAt: undefined };
      const res = await fetch('/api/surveys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payloadToSync)
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Errore HTTP ${res.status}`);
      }

      const result = await res.json();
      const syncedAt = result.timestamp || new Date().toISOString();
      await this.queueIdbTask(async () => {
        await this.offlineRepo.markAssessmentSynced(surveyId, syncedAt);
        this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
        this.lastCloudSyncTimestamp.set(syncedAt);
        await this.refreshOfflineStorageStats(false);
      });

      this.showSaveNotification(result.message || 'Sopralluogo sincronizzato con il cloud!');
      await this.fetchCloudSurveys();
      return true;
    } catch (err: unknown) {
      console.error('Cloud sync failed:', err);
      const message = err instanceof Error ? err.message : String(err);
      this.cloudSyncError.set(message || 'Errore di connessione al server cloud');
      this.showSaveNotification(`Sincronizzazione cloud fallita: ${message}`, 'error');
      return false;
    } finally {
      this.isCloudSyncing.set(false);
    }
  }

  async syncPendingQueueNow(silentIfEmpty = false): Promise<SyncQueueRunResult> {
    if (!this.serverCloudAvailable) {
      if (!silentIfEmpty) this.showSaveNotification(this.cloudDisabledMessage, 'warning');
      return { syncedIds: [], failedIds: [], remainingCount: this.pendingSyncCount(), lastSyncedAt: null };
    }
    if (!this.isOnline()) {
      const remaining = this.pendingSyncQueue().length;
      if (!silentIfEmpty) {
        this.showSaveNotification(
          'Dispositivo offline: la coda verrà sincronizzata automaticamente appena torna la connessione.',
          'warning'
        );
      }
      return { syncedIds: [], failedIds: [], remainingCount: remaining, lastSyncedAt: null };
    }

    this.flushAutoSave();
    await this.idbWriteChain;

    const currentQueue = await this.offlineRepo.getSyncQueue();
    if (currentQueue.length === 0) {
      if (!silentIfEmpty) {
        this.showSaveNotification('Tutte le valutazioni locali sono già sincronizzate.');
      }
      return { syncedIds: [], failedIds: [], remainingCount: 0, lastSyncedAt: null };
    }

    this.isCloudSyncing.set(true);
    this.cloudSyncError.set('');

    try {
      const result = await this.offlineRepo.processSyncQueue({
        upsertSurvey: async (survey) => {
          const res = await fetch('/api/surveys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...survey, issuedRevisions: undefined, reviewRequestedAt: undefined })
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            return { ok: false, error: errJson.error || `Errore HTTP ${res.status}` };
          }
          return { ok: true };
        },
        deleteSurvey: async (surveyId) => {
          const res = await fetch(`/api/surveys/${encodeURIComponent(surveyId)}`, {
            method: 'DELETE'
          });
          if (!res.ok && res.status !== 404) {
            return { ok: false, error: `Errore HTTP ${res.status}` };
          }
          return { ok: true };
        }
      });

      this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
      if (result.lastSyncedAt) {
        this.lastCloudSyncTimestamp.set(result.lastSyncedAt);
      }
      await this.refreshOfflineStorageStats(false);
      await this.fetchCloudSurveys();

      if (result.syncedIds.length > 0 && result.failedIds.length === 0) {
        this.showSaveNotification(
          `Sincronizzazione completata: ${result.syncedIds.length} ${result.syncedIds.length === 1 ? 'valutazione caricata' : 'valutazioni caricate'} (inclusi allegati e firme).`
        );
      } else if (result.failedIds.length > 0) {
        this.cloudSyncError.set(
          `${result.failedIds.length} elementi non sincronizzati: verranno ritentati al prossimo avvio o click manuale.`
        );
        this.showSaveNotification(
          `Sincronizzazione parziale: ${result.syncedIds.length} riuscite, ${result.failedIds.length} in errore.`,
          'warning'
        );
      }
      return result;
    } finally {
      this.isCloudSyncing.set(false);
    }
  }

  /**
   * Esporta un pacchetto JSON completo dalla cache IndexedDB contenente tutti i sopralluoghi,
   * le immagini fotografiche e le firme canvas reidratate, utilizzabile anche offline.
   */
  async exportOfflinePackage(): Promise<string | null> {
    if (typeof window === 'undefined') return null;
    try {
      this.flushAutoSave();
      await this.idbWriteChain;

      const surveys = this.offlineRepo.isSupported
        ? await this.offlineRepo.loadAllAssessments()
        : this.getAllStoredSurveys();
      const surveysToExport = surveys.length > 0 ? surveys : [this.data()];
      const managementStore = this.offlineRepo.isSupported
        ? (await this.offlineRepo.loadManagementStore()) ?? undefined
        : undefined;

      const bundle = buildOfflineExportBundle({
        activeSurveyId: this.data().surveyId || null,
        archiveIndex: this.archivedSurveys(),
        surveys: surveysToExport,
        alertThresholds: this.alertThresholds(),
        managementStore,
        pendingSyncQueue: this.pendingSyncQueue(),
        originOnline: this.isOnline()
      });

      const jsonStr = JSON.stringify(bundle, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (this.data().general.denominazione || 'Archivio').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `VRACU_PACCHETTO_OFFLINE_${safeName}_${new Date().toISOString().slice(0, 10)}.json`;
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);

      this.showSaveNotification(
        `Pacchetto offline esportato (${bundle.stats.surveysCount} fascicoli, ${bundle.stats.photosCount} foto, ${bundle.stats.signaturesCount} firme): ${filename}`
      );
      return filename;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.showSaveNotification(`Errore esportazione pacchetto offline: ${msg}`, 'error');
      return null;
    }
  }

  async fetchCloudSurveys(): Promise<void> {
    if (!this.serverCloudAvailable || !this.isOnline()) return;
    try {
      const res = await fetch('/api/surveys');
      if (res.ok) {
        const result = await res.json();
        if (result && Array.isArray(result.surveys)) {
          this.cloudSurveys.set(result.surveys);
        }
      }
    } catch (err) {
      console.warn('Failed to load surveys list from cloud:', err);
    }
  }

  loadFromCloud(id: string): void {
    this.openConfirmModal({
      title: 'Carica Sopralluogo dal Cloud',
      message: 'Vuoi caricare questo sopralluogo dal Cloud? I dati attuali non salvati verranno sovrascritti (verrà comunque creato uno snapshot di sicurezza).',
      confirmLabel: 'Carica dal Cloud',
      onConfirm: async () => {
        this.isCloudSyncing.set(true);
        try {
          this.createSnapshot('manuale', this.data());
          const res = await fetch(`/api/surveys/${encodeURIComponent(id)}`);
          if (!res.ok) throw new Error(`Errore HTTP ${res.status}`);
          const result = await res.json();
          if (result.success && result.survey) {
            this.sanitizeLoadedData(result.survey);
            const local = this.getSurveyById(id);
            this.data.set({
              ...result.survey,
              issuedRevisions: local?.issuedRevisions,
              reviewRequestedAt: local?.reviewRequestedAt
            });
            this.showSaveNotification(`Sopralluogo "${result.survey.general?.denominazione || id}" caricato dal cloud!`);
            this.isCloudModalOpen.set(false);
            return;
          }
          throw new Error(result.error || 'Dati non validi ricevuti dal cloud');
        } catch (err: unknown) {
          console.error('Load from cloud failed:', err);
          const msg = err instanceof Error ? err.message : String(err);
          this.showSaveNotification(`Errore nel caricamento dal cloud: ${msg}`, 'error');
        } finally {
          this.isCloudSyncing.set(false);
        }
      }
    });
  }

  deleteFromCloud(id: string): void {
    this.openConfirmModal({
      title: 'Elimina dal Server Cloud',
      message: 'Sei sicuro di voler eliminare definitivamente questo sopralluogo dal server cloud?',
      confirmLabel: 'Elimina dal Cloud',
      isDanger: true,
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/surveys/${encodeURIComponent(id)}`, {
            method: 'DELETE'
          });
          if (res.ok) {
            this.showSaveNotification('Sopralluogo rimosso dal cloud.', 'warning');
            await this.fetchCloudSurveys();
          } else {
            this.showSaveNotification(`Errore eliminazione dal cloud (HTTP ${res.status}).`, 'error');
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          this.showSaveNotification(`Errore eliminazione: ${msg}`, 'error');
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
  }

  setAltreMisureNonPresente(nonPresente: boolean): void {
    this.data.update((d) => ({
      ...d,
      altreMisureNonPresente: nonPresente
    }));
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

  applyCalculatedSamplingPointsToSection88(
    mode: 'append_missing' | 'replace_empty' = 'append_missing',
    scope: 'all_active' | 'minimo_only' = 'all_active'
  ): void {
    const plan = this.samplingPlan();
    let addedLeg = 0;
    let addedPb = 0;
    this.data.update((d) => {
      const synced = syncRecommendedPointsToSection88(d, plan, mode, scope);
      addedLeg = synced.addedLegionellaCount;
      addedPb = synced.addedLeadCount;
      return {
        ...d,
        legionellaRows: synced.updatedLegionellaRows,
        leadRows: synced.updatedLeadRows
      };
    });
    if (addedLeg === 0 && addedPb === 0) {
      this.showSaveNotification('Tutti i punti attivi del piano selezionato risultano già presenti in Sezione 8.8.');
    } else {
      const parts: string[] = [];
      if (addedLeg > 0) parts.push(`${addedLeg} punti Legionella (${scope === 'minimo_only' ? 'solo minimo' : 'piano completo'})`);
      if (addedPb > 0) parts.push(`${addedPb} punti Piombo (Pb)`);
      this.showSaveNotification(`Programmati in Sezione 8.8 (in attesa di prelievo): ${parts.join(' e ')}.`);
    }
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

  updateStructure<K extends keyof VracuChecklistData['structure']>(key: K, value: VracuChecklistData['structure'][K]): void {
    this.data.update((d) => {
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

      return {
        ...d,
        structure: nextStructure
      };
    });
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
      if (!nextStructure.classePrioritaMotivazione?.trim()) {
        nextStructure.classePrioritaMotivazione = proposal.motivazioneAutomatica;
      }
      return {
        ...d,
        structure: nextStructure
      };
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
        classePrioritaMotivazione:
          d.structure.classePrioritaMotivazione?.trim() ||
          summary.propostaMotivazioneAutomatica
      }
    }));
    this.showSaveNotification(`Classificazione "${summary.classeLabel}" confermata e motivazione registrata.`);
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

  updateColdWater<K extends keyof VracuChecklistData['coldWater']>(key: K, value: VracuChecklistData['coldWater'][K]): void {
    this.data.update((d) => ({
      ...d,
      coldWater: {
        ...d.coldWater,
        [key]: value
      }
    }));
  }

  updateHotWater<K extends keyof VracuChecklistData['hotWater']>(key: K, value: VracuChecklistData['hotWater'][K]): void {
    this.data.update((d) => ({
      ...d,
      hotWater: {
        ...d.hotWater,
        [key]: value
      }
    }));
  }

  updateCoolingTowers<K extends keyof VracuChecklistData['coolingTowers']>(key: K, value: VracuChecklistData['coolingTowers'][K]): void {
    this.data.update((d) => ({
      ...d,
      coolingTowers: {
        ...d.coolingTowers,
        [key]: value
      }
    }));
  }

  updateAeraulic<K extends keyof VracuChecklistData['aeraulic']>(key: K, value: VracuChecklistData['aeraulic'][K]): void {
    this.data.update((d) => ({
      ...d,
      aeraulic: {
        ...d.aeraulic,
        [key]: value
      }
    }));
  }

  updateFrAnswer(code: string, risposta: FourState, note?: string, subValue?: string): void {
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

  updateSez7Answer(cod: string, risposta: FourState, rilievo?: string): void {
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
    this.data.update((d) => {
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

  updateSez9Component(id: string, esito: 'rilevato' | 'rilevato_parte' | 'non_rilevabile' | 'non_presente' | 'non_verificato' | '', statoDiFatto?: string): void {
    this.data.update((d) => {
      const current = d.sez9Components[id] || { esito: '', statoDiFatto: '' };
      return {
        ...d,
        sez9Components: {
          ...d.sez9Components,
          [id]: {
            ...current,
            esito,
            ...(statoDiFatto !== undefined ? { statoDiFatto } : {})
          }
        }
      };
    });
  }

  updateDisinfectionKinetics(partial: Partial<DisinfectionKinetics>): void {
    this.data.update((d) => {
      const current = d.disinfectionKinetics || {
        agenteDisinfettante: 'ipoclorito_sodio',
        concentrazioneResiduo: 0.2,
        tempoContattoMinuti: 30,
        phRilevato: 7.4,
        temperaturaAcqua: 20,
        prodottoCt: 6,
        frazioneAcidoIpoclorosoPercentuale: 57.4,
        condizioneInefficaciaRilevata: false,
        motivazioneInefficacia: '',
        raccomandazioneAzione: '',
        includiNelReport: true
      };
      const merged = { ...current, ...partial };
      const calculated = calculateDisinfectionKinetics(merged);
      return {
        ...d,
        disinfectionKinetics: calculated
      };
    });
  }

  toggleKineticsInReport(include: boolean): void {
    this.data.update((d) => {
      if (!d.disinfectionKinetics) return d;
      return {
        ...d,
        disinfectionKinetics: {
          ...d.disinfectionKinetics,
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

  removeThreeStageRiskNode(nodoId: string): void {
    this.data.update((d) => ({
      ...d,
      threeStageRiskNodes: (d.threeStageRiskNodes || []).filter((n) => n.nodoId !== nodoId)
    }));
  }

  toggleCorrectiveAction(catalogId: string): void {
    const item = CORRECTIVE_ACTIONS_CATALOG.find((c) => c.id === catalogId);
    if (!item) return;
    this.data.update((d) => ({
      ...d,
      selectedCorrectiveActions: toggleCorrectiveActionInList(
        d.selectedCorrectiveActions || [],
        item,
        d
      )
    }));
  }

  selectRecommendedCorrectiveActions(): void {
    let addedCount = 0;
    this.data.update((d) => {
      const existing = d.selectedCorrectiveActions || [];
      const existingIds = new Set(existing.map((a) => a.catalogId || a.id));
      const recommended = buildRecommendedCorrectiveActions(d, this.alertThresholds()).filter(
        (rec) => !existingIds.has(rec.catalogId || rec.id)
      );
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
    this.data.update((d) => ({
      ...d,
      selectedCorrectiveActions: []
    }));
    this.showSaveNotification('Tutte le azioni correttive selezionate sono state rimosse.');
  }

  updateSelectedCorrectiveAction(id: string, patch: Partial<SelectedCorrectiveAction>): void {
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
      isCustom: true
    };
    this.data.update((d) => ({
      ...d,
      selectedCorrectiveActions: [...(d.selectedCorrectiveActions || []), newAction]
    }));
    this.showSaveNotification(`Azione correttiva personalizzata "${cleanTitle}" aggiunta al report finale.`);
  }

  removeSelectedCorrectiveAction(id: string): void {
    this.data.update((d) => ({
      ...d,
      selectedCorrectiveActions: (d.selectedCorrectiveActions || []).filter((a) => a.id !== id)
    }));
  }

  loadDemo(): void {
    const demo = createDemoChecklistData();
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
    if (!this.guardDeliveryExport('HTML')) {
      return;
    }
    try {
      const htmlContent = generateStandaloneHtml(
        this.reportData(),
        this.riskAf(),
        this.riskAc(),
        this.riskTc(),
        this.riskIa(),
        this.riskAltri(),
        this.diagnosticIssues(),
        this.alertThresholds()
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
        promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
          this.isPwaInstalled.set(true);
          this.deferredInstallPrompt.set(null);
          this.showSaveNotification('VRACU installata con successo sul tuo PC!');
        }
      } catch (err) {
        console.warn('PWA prompt error:', err);
        this.isUniversalPcModalOpen.set(true);
      }
    } else {
      this.isUniversalPcModalOpen.set(true);
    }
  }

  async exportPdf(): Promise<void> {
    if (!this.guardDeliveryExport('PDF')) {
      return;
    }
    try {
      const data = this.reportData();
      const doc = await (await loadPdf()).generateVracuPdf(data, this.alertThresholds());
      const filename = `VRACU_Bozza_${data.general.denominazione.replace(/[^a-zA-Z0-9]/g, '_') || 'Report'}_${data.general.dataSopralluogo || 'senza_data'}.pdf`;
      doc.save(filename);
      this.showSaveNotification(`Bozza PDF dei dati correnti generata: ${filename}`);
    } catch (e: unknown) {
      console.error('Error generating PDF:', e);
      const msg = e instanceof Error ? e.message : String(e);
      this.showSaveNotification(`Errore durante la generazione del PDF: ${msg}`, 'error');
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
        !this.guardDeliveryExport('Word (.docx)')) return;
    const current = this.data();
    const reportData = this.reportData();
    const snapshot = surveyRevisionSnapshot(reportData);
    const technician = (current.firme.tecnicoNome || current.general.tecnico || '').trim();
    if (!technician || !current.general.denominazione.trim() || !current.general.dataSopralluogo) {
      this.showSaveNotification('Per emettere la revisione compila struttura, data del sopralluogo e tecnico.', 'error');
      return;
    }
    const thresholds = { ...this.alertThresholds() };
    const checks = this.crossConsistencyReport().checks;
    this.issuingRevision.set(true);
    try {
      const revisions = current.issuedRevisions ?? [];
      const metadata = { number: (revisions.at(-1)?.number ?? 0) + 1, technician, issuedAt: new Date().toISOString() };
      const word = await (await loadWord()).generateVracuWordDoc(snapshot, thresholds, checks, metadata);
      const pdf = await (await loadPdf()).generateVracuPdf(snapshot, thresholds, metadata);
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
      this.suppressNextAutoSaveEffect = true;
      this.data.set(next);
      const persist = this.idbWriteChain.then(async () => {
        await this.offlineRepo.saveAssessment(next, { markActive: true, enqueueSync: !this.localMode });
      });
      this.idbWriteChain = persist.catch(() => undefined);
      try {
        await persist;
      } catch (error) {
        if (this.data().surveyId === next.surveyId) {
          this.data.update(active => ({
            ...active,
            issuedRevisions: active.issuedRevisions?.filter(item => item.id !== revision.id),
            reviewRequestedAt: current.reviewRequestedAt
          }));
        }
        throw error;
      }
      if (this.data() === next) this.syncToArchiveList({ ...next, lastSavedTimestamp: revision.issuedAt });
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
        const pdf = await (await loadPdf()).generateVracuPdf(revision.snapshot, revision.thresholds, revision, true);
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

  importConfirmedLabResults(csv: string): number {
    const data = this.data();
    const matches = new Map(previewLabImport(csv, data.legionellaRows)
      .filter(row => row.issues.length === 0 && row.targetId).map(row => [row.targetId!, row.source]));
    if (!matches.size) return 0;
    this.data.set({
      ...data,
      legionellaRows: data.legionellaRows.map(row => {
        const source = matches.get(row.id);
        return source ? {
          ...row,
          valoreRilevato: source.result,
          metodoLoDUfcL: source.lod,
          metodoLoQUfcL: source.loq,
          labResultSource: source,
          esitoConformita: undefined
        } : row;
      })
    });
    return matches.size;
  }

  startFollowUpSurvey(): void {
    const previous = this.data();
    this.flushAutoSave();
    const next = createFollowUpSurvey(previous);
    this.data.set(next);
    this.executeSaveToLocalStorage(next);
    this.showSaveNotification('Nuovo sopralluogo creato con l’anagrafica e i punti precedenti da verificare.');
  }

  async exportWordDocx(): Promise<void> {
    if (!this.guardDeliveryExport('Word (.docx)')) {
      return;
    }
    try {
      const blob = await (await loadWord()).generateVracuWordDoc(this.reportData(), this.alertThresholds());
      const filename = `Valutazione_Rischio_Legionella_${(this.data().general.denominazione || 'Report').replace(/[^a-zA-Z0-9]/g, '_')}.docx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.showSaveNotification(`File Word (.docx) generato con successo: ${filename}`);
    } catch (e: unknown) {
      console.error('Error generating Word document:', e);
      const msg = e instanceof Error ? e.message : String(e);
      this.showSaveNotification(`Errore durante la generazione del file Word: ${msg}`, 'error');
    }
  }

  async exportExcel(options: ExcelExportOptions = {}): Promise<void> {
    try {
      const filename = await (await loadExcel()).downloadVracuExcel(this.data(), options);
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
    this.data.update((d) => syncPlantPresence(d, plant, status));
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

  importJson(jsonString: string): boolean {
    try {
      const parsed = JSON.parse(jsonString);
      // Support VRACU_OFFLINE_PACKAGE (v3) / Archive packages automatically
      if (parsed && parsed.surveys && typeof parsed.surveys === 'object' && !parsed.general) {
        return this.importArchiveJson(jsonString);
      }
      // Support standard VRACU json or Google Drive manifest wrapped json
      const surveyPayload = parsed.surveyData ? parsed.surveyData : parsed;
      if (surveyPayload && typeof surveyPayload === 'object' && surveyPayload.general && surveyPayload.frAnswers) {
        // Save current as safety snapshot
        this.createSnapshot('manuale', this.data());
        this.sanitizeLoadedData(surveyPayload);
        this.data.set(surveyPayload);
        this.createSnapshot('import', surveyPayload);
        this.showSaveNotification('File di sopralluogo importato con successo.');
        return true;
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
            condizioneRientro: 'Al riavvio dell\'impianto o cessazione dello stato di disattivazione temporanea.'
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
  syncToArchiveList(payload: VracuChecklistData & { lastSavedTimestamp: string }): void {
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
          if (this.isQuotaExceeded(err)) {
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
    const cloned = JSON.parse(JSON.stringify(source)) as VracuChecklistData;
    const newId = `survey-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const targetDate = newDateIso || new Date().toISOString().split('T')[0];
    cloned.surveyId = newId;
    cloned.general = {
      ...cloned.general,
      dataSopralluogo: targetDate,
      oraInizio: '',
      oraFine: ''
    };
    cloned.firme = {
      tecnicoNome: cloned.general.tecnico || '',
      tecnicoData: targetDate,
      tecnicoFirmaDataUrl: '',
      referenteNome: cloned.general.referente || '',
      referenteData: targetDate,
      referenteFirmaDataUrl: ''
    };
    cloned.lastSavedTimestamp = new Date().toISOString();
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
            this.suppressNextAutoSaveEffect = true;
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
      this.suppressNextAutoSaveEffect = true;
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
        }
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
        this.suppressNextAutoSaveEffect = true;
        this.isPristineEmptyDraft.set(true);
        const blank = createInitialChecklistData();
        this.data.set(blank);
        this.lastSavedTimestamp.set('');
        this.lastSavedJsonHash = '';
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
            this.suppressNextAutoSaveEffect = true;
            this.isPristineEmptyDraft.set(false);
            this.data.set(candidate);
            try {
              window.localStorage?.setItem(LOCAL_STORAGE_KEY, JSON.stringify(candidate));
            } catch {
              // ignore
            }
            this.lastSavedTimestamp.set(candidate.lastSavedTimestamp || new Date().toISOString());
            this.lastSavedJsonHash = JSON.stringify(candidate);
            this.saveStatus.set('saved');
            switchedToSurveyId = nextId;
          } catch {
            window.localStorage?.removeItem(LOCAL_STORAGE_KEY);
            this.suppressNextAutoSaveEffect = true;
            this.isPristineEmptyDraft.set(true);
            this.data.set(createInitialChecklistData());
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

  exportArchiveJson(managementStorePayload?: unknown): string | null {
    if (typeof window === 'undefined') return null;
    const archiveData: Record<string, VracuChecklistData> = {};
    for (const item of this.archivedSurveys()) {
      const hydrated = this.hydratedSurveysMap.get(item.id);
      if (hydrated) {
        archiveData[item.id] = hydrated;
        continue;
      }
      const raw = window.localStorage?.getItem(SURVEY_PREFIX + item.id);
      if (raw) {
        try {
          archiveData[item.id] = JSON.parse(raw);
        } catch {
          // ignore invalid
        }
      }
    }
    let mgmtStore = managementStorePayload;
    if (mgmtStore === undefined) {
      const rawMgmt = window.localStorage.getItem('vracu_management_store_v1');
      if (rawMgmt) {
        try {
          mgmtStore = JSON.parse(rawMgmt);
        } catch {
          mgmtStore = undefined;
        }
      }
    }
    const exportPayload = {
      formatVersion: 2,
      archiveIndex: this.archivedSurveys(),
      surveys: archiveData,
      ...(mgmtStore !== undefined ? { managementStore: mgmtStore } : {}),
      exportedAt: new Date().toISOString()
    };
    const jsonStr = JSON.stringify(exportPayload, null, 2);
    const filename = `VRACU_ARCHIVIO_COMPLETO_${new Date().toISOString().split('T')[0]}.json`;
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    this.showSaveNotification(`Backup archivio completo esportato (${filename}).`);
    return filename;
  }

  importArchiveJson(
    jsonString: string,
    onManagementStoreImported?: (rawManagementStore: unknown) => void
  ): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed && parsed.surveys && typeof parsed.surveys === 'object') {
        const surveysMap = parsed.surveys as Record<string, VracuChecklistData>;
        const importedPayloads: (VracuChecklistData & { lastSavedTimestamp: string })[] = [];
        for (const [id, survey] of Object.entries(surveysMap)) {
          if (!id || !survey || typeof survey !== 'object' || !survey.general || !survey.frAnswers) {
            throw new Error('L’archivio contiene un fascicolo non valido.');
          }
          if (this.getSurveyById(id) && !(this.isPristineEmptyDraft() && this.data().surveyId === id)) {
            throw new Error(`Il fascicolo ${id} esiste già. L’importazione non sovrascrive i fascicoli locali.`);
          }
          this.sanitizeLoadedData(survey);
          this.buildArchivedSummary({ ...survey, surveyId: id, lastSavedTimestamp: survey.lastSavedTimestamp || new Date().toISOString() });
          importedPayloads.push({
            ...survey,
            surveyId: id,
            lastSavedTimestamp: survey.lastSavedTimestamp || new Date().toISOString()
          });
        }
        const firstImportedId = importedPayloads[0]?.surveyId;
        if (!firstImportedId) throw new Error('L’archivio non contiene fascicoli.');
        for (const item of importedPayloads) this.syncToArchiveList(item);
        if (parsed.alertThresholds) {
          const sanitizedPrefs = sanitizeAlertThresholds(parsed.alertThresholds);
          this.alertThresholds.set(sanitizedPrefs);
          this.persistAlertThresholds(sanitizedPrefs);
        }
        if (parsed.managementStore && onManagementStoreImported) {
          onManagementStoreImported(parsed.managementStore);
        }
        if (firstImportedId && (this.isPristineEmptyDraft() || parsed.activeSurveyId)) {
          const targetId =
            parsed.activeSurveyId && surveysMap[parsed.activeSurveyId]
              ? parsed.activeSurveyId
              : firstImportedId;
          this.switchArchivedSurvey(targetId);
        }
        void this.queueIdbTask(async () => {
          for (const item of importedPayloads) {
            await this.offlineRepo.saveAssessment(item, {
              markActive: item.surveyId === this.data().surveyId,
              enqueueSync: !this.localMode
            });
          }
          this.pendingSyncQueue.set(await this.offlineRepo.getSyncQueue());
          await this.refreshOfflineStorageStats(false);
        });
        this.showSaveNotification(`Importati ${importedPayloads.length} fascicoli nell’archivio locale.`);
        return true;
      }
      throw new Error('File non riconosciuto come archivio VRACU valido.');
    } catch (e) {
      console.error('importArchiveJson error:', e);
      this.showSaveNotification(e instanceof Error ? e.message : 'Errore durante l’importazione dell’archivio.', 'error');
      return false;
    }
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
      message: 'Vuoi applicare questo modello preimpostato? Verranno impostati i parametri tipici di struttura (potrai comunque modificarli liberamente).',
      confirmLabel: 'Applica Template',
      onConfirm: () => {
        const updated = applyStructuralTemplate(this.data(), templateType);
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

  // --- AUTOMATIC CROSS-SECTION HOOKS (SECTION 8 -> SECTION 5 & SECTION 7) ---
  runSection8AutoRules(): void {
    const current = this.data();
    const { updatedData, notifications } = applySection8AutoRules(current, this.alertThresholds());
    this.data.set({ ...updatedData });
    if (notifications.length > 0) {
      this.showSaveNotification(`Sincronizzazione automatica: ${notifications.join(' · ')}`);
    }
  }

  // --- AI & DETERMINISTIC GENERATOR FOR § 8.1 ("STATO DI FATTO") IN SECTION 9 ---
  async generateStatoDiFattoForComponent(componentId: string): Promise<void> {
    const current = this.data();
    const ctx = buildComponentStatoDiFattoContext(current, componentId);
    this.generatingComponentId.set(componentId);

    try {
      let finalParagraph = ctx.deterministicParagraph;
      let usedAi = false;

      if (this.isOnline()) {
        try {
          const res = await fetch('/api/ai/generate-stato-di-fatto', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...ctx,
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

      const currentComp = current.sez9Components[componentId];
      const nextEsito = currentComp?.esito || ctx.suggestedEsito;
      this.updateSez9Component(componentId, nextEsito, finalParagraph);
      this.showSaveNotification(
        `Stato di fatto per "${ctx.componentTitle}" generato (${usedAi ? 'AI + Rilievi Sez. 7/8' : 'Sintesi Deterministica Sez. 7/8'})!`
      );
    } finally {
      this.generatingComponentId.set(null);
    }
  }

  async generateAllStatiDiFatto(): Promise<void> {
    this.isGeneratingAllComponents.set(true);
    try {
      for (const comp of VRACU_SCHEMA.section9) {
        await this.generateStatoDiFattoForComponent(comp.id);
      }
      this.showSaveNotification('Generati tutti i 13 paragrafi "Stato di Fatto" per il § 8.1 del VRACU!');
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

      this.data.update((d) => ({
        ...d,
        descrizioneLiberaImpianto: finalText
      }));
      this.showSaveNotification(
        `Capitolo 5 generato con successo dai dati impianto (${usedAi ? 'Redazione AI @google/genai' : 'Compilazione Deterministica'})!`
      );
    } finally {
      this.isGeneratingCap5.set(false);
    }
  }

  // --- CHECK-LIST MANUTENZIONE TMV E MISCELATORI (SEZ. 8-TER) ---
  private updateTmvAuditState(updater: (current: TmvAuditData) => TmvAuditData): void {
    this.data.update((d) => {
      const currentTmv = d.tmvAudit || createDefaultTmvAuditData();
      const nextTmv = updater(currentTmv);
      const nextData: VracuChecklistData = {
        ...d,
        tmvAudit: nextTmv
      };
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

  updateTmvChecklistItem(itemId: string, risposta?: FourState, note?: string): void {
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

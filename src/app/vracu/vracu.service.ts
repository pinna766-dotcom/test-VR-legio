import { computed, effect, Injectable, signal } from '@angular/core';
import {
  AlertThresholdsPreferences,
  ArchivedSurveySummary,
  BeforeInstallPromptEvent,
  CloudSurveySummary,
  CorrectiveActionPriority,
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
import { generateVracuPdf } from './vracu.pdf';
import { generateVracuWordDoc } from './vracu.docx';
import { downloadVracuExcel, ExcelExportOptions } from './vracu.excel';
import { generateStandaloneHtml } from './vracu.html-export';
import {
  resetScopeReportTextOverrides,
  resetSingleReportTextOverride,
  setReportTextOverrideValue
} from './vracu.report-text';

const LOCAL_STORAGE_KEY = 'vracu_checklist_current_v1';
const SNAPSHOTS_STORAGE_KEY = 'vracu_history_snapshots_v1';
const ARCHIVE_STORAGE_KEY = 'vracu_surveys_archive_v1';
const ALERT_THRESHOLDS_STORAGE_KEY = 'vracu_alert_thresholds_v1';
const SURVEY_PREFIX = 'vracu_survey_';
const MAX_SNAPSHOTS = 15;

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
  readonly isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  readonly collapsedSections = signal<Record<string, boolean>>({});
  readonly generatingComponentId = signal<string | null>(null);
  readonly isGeneratingAllComponents = signal<boolean>(false);
  readonly isGeneratingCap5 = signal<boolean>(false);

  // Persisted Custom Alert Threshold Preferences (Temperature & Legionella concentrations)
  readonly alertThresholds = signal<AlertThresholdsPreferences>(this.loadAlertThresholds());
  readonly hasCustomAlertThresholds = computed<boolean>(() => !areAlertThresholdsDefault(this.alertThresholds()));

  // Form State Signal initialized with local storage or initial defaults
  readonly data = signal<VracuChecklistData>(this.loadInitialData());

  private autoSaveTimer: ReturnType<typeof setInterval> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSavedJsonHash = '';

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
    // 1. Client hydration check: ensure client localStorage draft is loaded
    this.hydrateFromLocalStorage();

    // 2. Load recovery snapshots and local archive
    this.loadSnapshots();
    this.loadArchivedSurveys();

    // 3. Online/offline event handlers
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.isOnline.set(true));
      window.addEventListener('offline', () => this.isOnline.set(false));

      // 4. Critical page lifecycle listeners: immediate auto-save flush
      window.addEventListener('beforeunload', () => this.flushAutoSave());
      window.addEventListener('pagehide', () => this.flushAutoSave());
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          this.flushAutoSave();
        }
      });

      // 5. Cross-tab synchronization via storage event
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

      // 6. PWA Install & Standalone Display Mode Detection
      window.addEventListener('beforeinstallprompt', (e: Event) => {
        e.preventDefault();
        this.deferredInstallPrompt.set(e as BeforeInstallPromptEvent);
      });
      window.addEventListener('appinstalled', () => {
        this.isPwaInstalled.set(true);
        this.deferredInstallPrompt.set(null);
        this.showSaveNotification('VRACU installata con successo come applicazione su questo PC!');
      });
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      this.isPwaInstalled.set(isStandalone);
    }

    // 6. Reactive debounced effect for all form input changes
    effect(() => {
      const current = this.data();
      if (typeof window === 'undefined' || !window.localStorage) return;

      if (this.suppressNextAutoSaveEffect) {
        this.suppressNextAutoSaveEffect = false;
        return;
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

      // Fast responsive debounce (350ms) to persist keystrokes promptly
      this.debounceTimer = setTimeout(() => {
        this.executeSaveToLocalStorage(current);
      }, 350);
    });

    // 7. Start periodic auto-save interval timer (e.g. creates restore snapshots every 30s)
    this.restartPeriodicTimer();
  }

  flushAutoSave(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (this.isPristineEmptyDraft()) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    const current = this.data();
    this.executeSaveToLocalStorage(current);
  }

  private executeSaveToLocalStorage(currentData: VracuChecklistData): boolean {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      const timestamp = new Date().toISOString();
      const payload: VracuChecklistData & { lastSavedTimestamp: string } = {
        ...currentData,
        lastSavedTimestamp: timestamp
      };
      const jsonStr = JSON.stringify(payload);
      window.localStorage.setItem(LOCAL_STORAGE_KEY, jsonStr);
      this.lastSavedTimestamp.set(timestamp);
      this.saveStatus.set('saved');
      this.lastSavedJsonHash = jsonStr;
      this.isPristineEmptyDraft.set(false);
      this.syncToArchiveList(payload);
      return true;
    } catch (err: unknown) {
      console.warn('LocalStorage save failed:', err);
      // Attempt quota recovery by pruning old snapshots if storage is full
      if (this.isQuotaExceeded(err)) {
        this.pruneOldSnapshots(5);
        try {
          const timestamp = new Date().toISOString();
          const fallbackPayload: VracuChecklistData & { lastSavedTimestamp: string } = {
            ...currentData,
            lastSavedTimestamp: timestamp
          };
          window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fallbackPayload));
          this.lastSavedTimestamp.set(timestamp);
          this.saveStatus.set('saved');
          this.syncToArchiveList(fallbackPayload);
          return true;
        } catch {
          this.saveStatus.set('error');
          return false;
        }
      }
      this.saveStatus.set('error');
      return false;
    }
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
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      window.localStorage.setItem(ALERT_THRESHOLDS_STORAGE_KEY, JSON.stringify(prefs));
      return true;
    } catch (e) {
      console.warn('Failed to persist alert thresholds:', e);
      return false;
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
      window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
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
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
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
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
        }
        this.showSaveNotification('Storico snapshot ripulito.', 'warning');
      }
    });
  }

  // --- CLOUD SYNC & REPOSITORY (Express /api/surveys) ---
  async syncToCloud(): Promise<boolean> {
    if (!this.isOnline()) {
      this.cloudSyncError.set('Dispositivo offline: impossibile sincronizzare con il server cloud. I dati restano al sicuro in locale.');
      return false;
    }

    this.isCloudSyncing.set(true);
    this.cloudSyncError.set('');

    try {
      const current = this.data();
      const res = await fetch('/api/surveys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(current)
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Errore HTTP ${res.status}`);
      }

      const result = await res.json();
      this.showSaveNotification(result.message || 'Sopralluogo sincronizzato con il cloud!');
      await this.fetchCloudSurveys();
      return true;
    } catch (err: unknown) {
      console.error('Cloud sync failed:', err);
      const message = err instanceof Error ? err.message : String(err);
      this.cloudSyncError.set(message || 'Errore di connessione al server cloud');
      this.showSaveNotification(`Sincronizzazione cloud fallita: ${message}`);
      return false;
    } finally {
      this.isCloudSyncing.set(false);
    }
  }

  async fetchCloudSurveys(): Promise<void> {
    if (!this.isOnline()) return;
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
            this.data.set(result.survey);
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
    try {
      const htmlContent = generateStandaloneHtml(
        this.data(),
        this.riskAf(),
        this.riskAc(),
        this.riskTc(),
        this.riskIa(),
        this.riskAltri(),
        this.diagnosticIssues()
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
    try {
      const doc = await generateVracuPdf(this.data());
      const filename = `VRACU_Sopralluogo_${this.data().general.denominazione.replace(/[^a-zA-Z0-9]/g, '_') || 'Report'}_${this.data().general.dataSopralluogo || '2026'}.pdf`;
      doc.save(filename);
      this.showSaveNotification(`Documento PDF ufficiale generato: ${filename}`);
    } catch (e: unknown) {
      console.error('Error generating PDF:', e);
      const msg = e instanceof Error ? e.message : String(e);
      this.showSaveNotification(`Errore durante la generazione del PDF: ${msg}`, 'error');
    }
  }

  async exportWordDocx(): Promise<void> {
    try {
      const blob = await generateVracuWordDoc(this.data());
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
      const filename = await downloadVracuExcel(this.data(), options);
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

  // --- MULTI-SURVEY ARCHIVE MANAGEMENT ---
  syncToArchiveList(payload: VracuChecklistData & { lastSavedTimestamp: string }): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const surveyId = payload.surveyId || `survey-${Date.now()}`;
      if (!payload.surveyId) {
        payload.surveyId = surveyId;
      }
      // Save individual survey payload
      window.localStorage.setItem(SURVEY_PREFIX + surveyId, JSON.stringify(payload));

      const thresholds = this.alertThresholds();
      const errors = validateSurveyState(payload, thresholds);
      const af = calculatePlantRisk('FR_AF', payload.frAnswers, true);
      const ac = calculatePlantRisk('FR_AC', payload.frAnswers, true);
      const tc = calculatePlantRisk('FR_TC', payload.frAnswers, payload.coolingTowers.presente);
      const ia = calculatePlantRisk('FR_IA', payload.frAnswers, payload.aeraulic.presente);
      const istisan = calculateIstisanRisk(payload, thresholds);

      const summary: ArchivedSurveySummary = {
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

      const existingList = this.archivedSurveys();
      const filtered = existingList.filter((s) => s.id !== surveyId);
      const updatedList = [summary, ...filtered];
      this.archivedSurveys.set(updatedList);
      window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(updatedList));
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
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const summary of archived) {
        if (!summary?.id || seen.has(summary.id)) continue;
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
    this.syncToArchiveList({ ...clone, lastSavedTimestamp: ts });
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
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      // 1. Flush auto-save for current survey
      this.flushAutoSave();

      // 2. Load target survey
      const raw = window.localStorage.getItem(SURVEY_PREFIX + surveyId);
      if (!raw) {
        this.showSaveNotification('Sopralluogo non trovato in archivio locale.');
        return false;
      }
      const parsed = JSON.parse(raw);
      this.sanitizeLoadedData(parsed);
      this.data.set(parsed);
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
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
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      let sourceData: VracuChecklistData | null = null;
      if (this.data().surveyId === surveyId) {
        sourceData = JSON.parse(JSON.stringify(this.data()));
      } else {
        const raw = window.localStorage.getItem(SURVEY_PREFIX + surveyId);
        if (raw) sourceData = JSON.parse(raw);
      }
      if (!sourceData) return;

      const newId = `survey-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const cloned: VracuChecklistData = {
        ...sourceData,
        surveyId: newId,
        general: {
          ...sourceData.general,
          denominazione: `${sourceData.general.denominazione || 'Sopralluogo'} (Copia)`
        }
      };
      this.syncToArchiveList({
        ...cloned,
        lastSavedTimestamp: new Date().toISOString()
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

    if (typeof window !== 'undefined' && window.localStorage) {
      if (clearAll) {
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
      } else {
        for (const id of targetSet) {
          window.localStorage.removeItem(SURVEY_PREFIX + id);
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
        if (nextSnaps.length === 0) {
          window.localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
        } else {
          window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(nextSnaps));
        }
      }

      const updatedArchive = clearAll
        ? []
        : this.archivedSurveys().filter((s) => !targetSet.has(s.id));
      this.archivedSurveys.set(updatedArchive);
      window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(updatedArchive));

      const currentId = this.data().surveyId || '';
      const activeWasDeleted = clearAll || (!!currentId && targetSet.has(currentId));

      if (clearAll || (activeWasDeleted && updatedArchive.length === 0)) {
        window.localStorage.removeItem(LOCAL_STORAGE_KEY);
        this.suppressNextAutoSaveEffect = true;
        this.isPristineEmptyDraft.set(true);
        const blank = createInitialChecklistData();
        this.data.set(blank);
        this.lastSavedTimestamp.set('');
        this.lastSavedJsonHash = '';
        this.saveStatus.set('idle');
      } else if (activeWasDeleted && updatedArchive.length > 0) {
        const nextId = updatedArchive[0].id;
        const raw = window.localStorage.getItem(SURVEY_PREFIX + nextId);
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as VracuChecklistData;
            this.sanitizeLoadedData(parsed);
            this.suppressNextAutoSaveEffect = true;
            this.isPristineEmptyDraft.set(false);
            this.data.set(parsed);
            window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
            this.lastSavedTimestamp.set(parsed.lastSavedTimestamp || new Date().toISOString());
            this.lastSavedJsonHash = JSON.stringify(parsed);
            this.saveStatus.set('saved');
            switchedToSurveyId = nextId;
          } catch {
            // fallback bozza vuota se il record residuo è corrotto
            window.localStorage.removeItem(LOCAL_STORAGE_KEY);
            this.suppressNextAutoSaveEffect = true;
            this.isPristineEmptyDraft.set(true);
            this.data.set(createInitialChecklistData());
          }
        }
      }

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
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const archiveData: Record<string, VracuChecklistData> = {};
    for (const item of this.archivedSurveys()) {
      const raw = window.localStorage.getItem(SURVEY_PREFIX + item.id);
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
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed && parsed.surveys && typeof parsed.surveys === 'object') {
        const surveysMap = parsed.surveys as Record<string, VracuChecklistData>;
        let count = 0;
        let firstImportedId: string | null = null;
        for (const [id, survey] of Object.entries(surveysMap)) {
          if (survey && survey.general && survey.frAnswers) {
            this.sanitizeLoadedData(survey);
            this.syncToArchiveList({
              ...survey,
              surveyId: id,
              lastSavedTimestamp: survey.lastSavedTimestamp || new Date().toISOString()
            });
            if (!firstImportedId) firstImportedId = id;
            count++;
          }
        }
        if (parsed.managementStore && onManagementStoreImported) {
          onManagementStoreImported(parsed.managementStore);
        }
        if (firstImportedId && this.isPristineEmptyDraft()) {
          this.switchArchivedSurvey(firstImportedId);
        }
        this.loadArchivedSurveys();
        this.showSaveNotification(`Importati ${count} fascicoli di sopralluogo nell'archivio locale.`);
        return true;
      }
      throw new Error('File non riconosciuto come archivio VRACU valido.');
    } catch (e) {
      console.error('importArchiveJson error:', e);
      this.showSaveNotification('Errore durante l\'importazione dell\'archivio: formato non valido.', 'error');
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

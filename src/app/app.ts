import { ReportSectionsPanel } from './vracu/components/report-sections-panel';
import { FieldQuickModeBar } from './vracu/components/field-quick-mode-bar';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from './vracu/vracu.service';
import { APP_VERSION, APP_VERSION_TITLE } from './app-version';
import { CORRECTIVE_ACTIONS_CATALOG, VRACU_SCHEMA } from './vracu/vracu.constants';
import {
  AnalyticalCasesState,
  AnalyticalConfirmationState,
  ControlMeasureEffectiveness,
  CorrectiveActionCatalogItem,
  CorrectiveActionCategory,
  CorrectiveActionPriority,
  CrossConsistencyCheckResult,
  DiagnosticIssue,
  FourState,
  IstisanRiskLevel,
  LeadSamplingRow,
  PlantPresenceFourState,
  ReviewTarget,
  SampleSystemScope,
  Section11RowCongruenceResult,
  SelectedCorrectiveAction,
  UncompiledCategory,
  UncompiledFieldItem,
  VracuChecklistData
} from './vracu/vracu.types';
import {
  classifyIstisanMatrixCell,
  evaluateSampleConformity,
  evaluateSection11MatrixRow,
  formatControlEffectivenessLabel,
  formatLegionellaLimitLabel,
  getDefaultLegionellaLimit,
  getIstisanLevelDisplayLabel,
  getIstisanLevelShortCode,
  INCOMPLETE_EVALUATION_MESSAGE,
  isUnverifiedState,
  normalizeLeadPipeState,
  resolveLeadNormativeCriterion
} from './vracu/vracu.logic';
import { formatFourStateLabel, isNaState } from './vracu/vracu.labels';
import { GuideModal } from './vracu/components/guide-modal';
import { DiagnosticModal } from './vracu/components/diagnostic-modal';
import { SignaturePad } from './vracu/components/signature-pad';
import { SnapshotModal } from './vracu/components/snapshot-modal';
import { CloudSyncModal } from './vracu/components/cloud-sync-modal';
import { ExcelExportModal } from './vracu/components/excel-modal';
import { SurveyArchiveModal } from './vracu/components/survey-archive-modal';
import { BackupReminder } from './vracu/components/backup-panel';
import { TemplateModal } from './vracu/components/template-modal';
import { PhotoViewerModal } from './vracu/components/photo-viewer-modal';
import { UniversalPcModal } from './vracu/components/universal-pc-modal';
import { ReportPreviewModal } from './vracu/components/report-preview-modal';
import { MissingDataAlert, type MissingDataTarget } from './vracu/components/missing-data-alert';
import { FinalReportCheck } from './vracu/components/final-report-check';
import { ReportSections } from './vracu/components/report-sections';
import { WordPreviewModal } from './vracu/components/word-preview-modal';
import { ResetConfirmModal } from './vracu/components/reset-confirm-modal';
import { SettingsModal } from './vracu/components/settings-modal';
import { SamplingCalculatorSection } from './vracu/components/sampling-calculator-section';
import { TmvChecklistSection } from './vracu/components/tmv-checklist-section';
import { PlantSurveySection } from './vracu/components/plant-survey-section';
import { MatrixChoiceSection } from './vracu/components/matrix-choice-section';
import { StorageSituationSection } from './vracu/components/storage-situation-section';
import { SamplingHistorySection } from './vracu/components/sampling-history-section';
import { WorkerExposureSection } from './vracu/components/worker-exposure-section';
import { AnswerHintBox, AnswerHintsBar } from './vracu/components/answer-hint';
import { DeclarationConflictBox } from './vracu/components/declaration-conflict';
import { NoteSuggestionsBox } from './vracu/components/note-suggestions';
import { FieldSheetSection } from './vracu/components/field-sheet-section';
import { VracuManagementHub } from './vracu/management/vracu-management-hub';
import { VracuManagementService } from './vracu/management/vracu-management.service';
import { NonConformitiesRegister } from './vracu/management/non-conformities-register';
import { ArchiveDeleteConfirmModal } from './vracu/components/archive-delete-confirm-modal';
import { LabReportsSection } from './vracu/components/lab-reports-section';
import { resultsInReports } from './vracu/vracu.lab-reports';
import { SurveyWorkflowSection } from './vracu/components/survey-workflow-section';
import { CROSS_CHECK_RULESET, CROSS_CHECK_SOURCES, samplingPointCode } from './vracu/vracu-workflow';
import { DeliveryBlockModal } from './vracu/components/delivery-block-modal';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    NgTemplateOutlet,
    ReactiveFormsModule,
    GuideModal,
    DiagnosticModal,
    SignaturePad,
    SnapshotModal,
    CloudSyncModal,
    ExcelExportModal,
    SurveyArchiveModal,
    BackupReminder,
    TemplateModal,
    PhotoViewerModal,
    UniversalPcModal,
    ReportPreviewModal,
    ReportSectionsPanel,
    FieldQuickModeBar,
    WordPreviewModal,
    ReportSections,
    FinalReportCheck,
    MissingDataAlert,
    ResetConfirmModal,
    SettingsModal,
    SamplingCalculatorSection,
    TmvChecklistSection,
    PlantSurveySection,
    WorkerExposureSection,
    MatrixChoiceSection,
    StorageSituationSection,
    SamplingHistorySection,
    FieldSheetSection,
    VracuManagementHub,
    NonConformitiesRegister,
    ArchiveDeleteConfirmModal,
    DeliveryBlockModal,
    LabReportsSection,
    SurveyWorkflowSection,
    AnswerHintBox,
    AnswerHintsBar,
    DeclarationConflictBox,
    NoteSuggestionsBox
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(document:keydown.escape)': 'closeMobileNavOnEscape()' }
})
export class App {
  private readonly injector = inject(Injector);
  readonly vracuService = inject(VracuService);
  readonly crossCheckRuleset = CROSS_CHECK_RULESET;
  readonly crossCheckSources = CROSS_CHECK_SOURCES;
  readonly samplingPointCode = samplingPointCode;
  readonly managementService = inject(VracuManagementService);
  readonly appViewMode = signal<'survey' | 'management'>('survey');

  readonly headerRef = viewChild.required<ElementRef<HTMLElement>>('appHeader');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const header = this.headerRef().nativeElement;
      const rootStyle = header.ownerDocument.documentElement.style;
      const updateHeight = () => rootStyle.setProperty('--vracu-header-height', `${header.offsetHeight}px`);
      const observer = new ResizeObserver(updateHeight);
      observer.observe(header);
      updateHeight();
      destroyRef.onDestroy(() => {
        observer.disconnect();
        rootStyle.removeProperty('--vracu-header-height');
      });
    });
  }

  setAppViewMode(mode: 'survey' | 'management'): void {
    if (mode === 'management') {
      this.vracuService.flushAutoSave();
    }
    this.appViewMode.set(mode);
    this.isMobileNavOpen.set(false);
    this.isStrumentiOpen.set(false);
  }
  readonly appVersion = APP_VERSION;
  readonly appVersionTitle = APP_VERSION_TITLE;
  readonly schema = VRACU_SCHEMA;
  readonly priorityClasses = VRACU_SCHEMA.priorityClasses;
  readonly prioritySubtypes = VRACU_SCHEMA.prioritySubtypes;
  readonly internalNonPriorityClasses = VRACU_SCHEMA.internalNonPriorityClasses;
  readonly referenceTables = VRACU_SCHEMA.referenceTables;

  readonly section7Groups = ['A', 'B', 'C', 'D', 'E', 'F'].map((letter) => ({
    letter,
    title: VRACU_SCHEMA.section7.find((i) => i.sectionLetter === letter)?.sectionTitle ?? '',
    items: VRACU_SCHEMA.section7.filter((i) => i.sectionLetter === letter)
  }));

  hasLinkedFrNo(frCodes: readonly string[]): boolean {
    const answers = this.vracuService.data().frAnswers;
    return frCodes.some((code) => answers[code]?.risposta === 'NO');
  }

  readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('fileInputEl');

  // Active section tabs
  readonly navSections = [
    { id: 'sec-0', badge: '0', label: 'Guida Metodologica', icon: 'menu_book' },
    { id: 'sec-1', badge: '1', label: 'Dati Generali', icon: 'business' },
    { id: 'sec-2', badge: '2', label: 'Identificazione Struttura', icon: 'domain' },
    { id: 'sec-campo', badge: 'SC', label: 'Scheda di Campo', icon: 'pin_drop' },
    { id: 'sec-3', badge: '3', label: 'Dati Impianti', icon: 'precision_manufacturing' },
    { id: 'sec-4', badge: '4', label: 'Valori Temperature', icon: 'device_thermostat' },
    { id: 'sec-5', badge: '5', label: 'Fattori di Rischio (FR)', icon: 'rule' },
    { id: 'sec-6', badge: '6', label: 'Livelli di Rischio', icon: 'analytics' },
    { id: 'sec-7', badge: '7', label: 'Rilievi per Componente', icon: 'fact_check' },
    { id: 'sec-8', badge: '8', label: 'Misure di Campo', icon: 'straighten' },
    { id: 'sec-campionamento', badge: '8b', label: 'Calcolo Punti Campionamento', icon: 'calculate' },
    { id: 'sec-tmv', badge: '8t', label: 'Check-list TMV e Miscelatori', icon: 'thermostat' },
    { id: 'sec-9', badge: '9', label: 'Stato Corretto e di Fatto', icon: 'compare' },
    { id: 'sec-10', badge: '10', label: 'Note e Firme', icon: 'draw' },
    { id: 'sec-nc', badge: 'NC', label: 'Registro Non Conformità', icon: 'report_problem' },
    { id: 'sec-azioni', badge: 'AC', label: 'Azioni Correttive', icon: 'playlist_add_check' },
    { id: 'sec-11', badge: '11', label: 'Matrice Congruenza', icon: 'grid_on' },
    { id: 'sec-diag', badge: 'DG', label: 'Diagnostica Sito', icon: 'troubleshoot' }
  ];

  // UI-only sidebar display counters (derived directly from existing service risk signals)
  readonly sidebarActiveSectionId = computed(() => {
    const current = this.vracuService.activeSection();
    if (this.workspaceMode() === 'all') {
      return current;
    }
    const stepSections = this.stepsConfig.find((s) => s.step === this.activeStep())?.sections ?? [];
    return stepSections.includes(current) ? current : (stepSections[0] ?? current);
  });

  readonly sidebarFrCompiledCount = computed(() => {
    const unanswered =
      this.vracuService.riskAf().unansweredCount +
      this.vracuService.riskAc().unansweredCount +
      this.vracuService.riskTc().unansweredCount +
      this.vracuService.riskIa().unansweredCount +
      this.vracuService.riskAltri().unansweredCount;
    return Math.max(0, Math.min(23, 23 - unanswered));
  });

  readonly sidebarFrProgressPercent = computed(() => Math.round((this.sidebarFrCompiledCount() / 23) * 100));

  readonly sidebarTotalFrNoCount = computed(
    () =>
      this.vracuService.riskAf().noCount +
      this.vracuService.riskAc().noCount +
      this.vracuService.riskTc().noCount +
      this.vracuService.riskIa().noCount +
      this.vracuService.riskAltri().noCount
  );

  setSection(sectionId: string): void {
    const targetStep = this.getStepForSection(sectionId);
    if (this.activeStep() !== targetStep) {
      this.activeStep.set(targetStep);
    }
    this.vracuService.activeSection.set(sectionId);
    this.isMobileNavOpen.set(false);
    if (this.vracuService.isSectionCollapsed(sectionId)) {
      this.vracuService.setSectionCollapsed(sectionId, false);
    }
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 30);
  }

  scrollToSectionElement(sectionId: string, elementId: string): void {
    const targetStep = this.getStepForSection(sectionId);
    if (this.activeStep() !== targetStep) {
      this.activeStep.set(targetStep);
    }
    this.vracuService.activeSection.set(sectionId);
    if (this.vracuService.isSectionCollapsed(sectionId)) {
      this.vracuService.setSectionCollapsed(sectionId, false);
    }
    if (this.isCollapsed(elementId)) this.vracuService.setSectionCollapsed(elementId, false);
    setTimeout(() => {
      const el = document.getElementById(elementId) || document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  }

  toggleSection(sectionId: string): void {
    this.vracuService.toggleSection(sectionId);
  }

  isCollapsed(sectionId: string): boolean {
    return this.vracuService.isSectionCollapsed(sectionId);
  }

  expandAll(): void {
    this.vracuService.expandAllSections();
  }

  collapseAll(): void {
    this.vracuService.collapseAllSections();
  }

  exportPdf(): void {
    this.vracuService.exportPdf();
  }

  togglePlantPresence(
    plant: 'torri' | 'aeraulici' | 'riuniti' | 'piscine' | 'vasche' | 'irrigazione' | 'fontane',
    status: boolean | FourState | PlantPresenceFourState
  ): void {
    this.vracuService.setPlantPresence(plant, status);
  }

  updateNaMotivo(key: string, motivo: string): void {
    this.vracuService.updateNaMotivo(key, motivo);
  }

  getNaMotivo(key: string): string {
    return this.vracuService.data().naMotivi?.[key] || '';
  }

  normalizeLeadPipe(val: unknown): string {
    return normalizeLeadPipeState(val);
  }

  isUnverified(val: unknown): boolean {
    return isUnverifiedState(val);
  }

  isNa(val: unknown): boolean {
    return isNaState(val);
  }

  formatFourState(val: unknown, naKey?: string): string {
    return formatFourStateLabel(val, naKey ? this.getNaMotivo(naKey) : undefined);
  }

  readonly matrixGravitaLevels = [
    { level: 5, label: '5 - Critica' },
    { level: 4, label: '4 - Elevata' },
    { level: 3, label: '3 - Moderata' },
    { level: 2, label: '2 - Minore' },
    { level: 1, label: '1 - Trascurabile' }
  ];

  readonly matrixProbabilitaLevels = [
    { level: 1, label: '1 - Rara' },
    { level: 2, label: '2 - Bassa' },
    { level: 3, label: '3 - Media' },
    { level: 4, label: '4 - Alta' },
    { level: 5, label: '5 - Frequente' }
  ];

  readonly incompleteEvaluationMessage = INCOMPLETE_EVALUATION_MESSAGE;

  updateIstisanOverride(partial: Partial<{ attivaOverride: boolean; probabilita: number; gravita: number; motivo: string }>): void {
    this.vracuService.updateIstisanOverride(partial);
  }

  getMatrixCellClass(g: number, p: number, activeG: number | null, activeP: number | null): string {
    const level = classifyIstisanMatrixCell(p, g);
    const isActive = activeG !== null && activeP !== null && g === activeG && p === activeP;
    if (level === 'ELEVATO') {
      return isActive
        ? 'bg-red-600 text-white ring-4 ring-red-400 ring-offset-2 scale-110 z-10 font-black'
        : 'bg-red-100 text-red-900 font-semibold hover:bg-red-200';
    }
    if (level === 'ALTO') {
      return isActive
        ? 'bg-orange-500 text-white ring-4 ring-orange-400 ring-offset-2 scale-110 z-10 font-black'
        : 'bg-orange-100 text-orange-900 font-semibold hover:bg-orange-200';
    }
    if (level === 'MEDIO') {
      return isActive
        ? 'bg-amber-500 text-slate-900 ring-4 ring-amber-400 ring-offset-2 scale-110 z-10 font-black'
        : 'bg-amber-100 text-amber-900 font-semibold hover:bg-amber-200';
    }
    return isActive
      ? 'bg-emerald-600 text-white ring-4 ring-emerald-400 ring-offset-2 scale-110 z-10 font-black'
      : 'bg-emerald-100 text-emerald-900 font-semibold hover:bg-emerald-200';
  }

  getMatrixCellCode(g: number, p: number): string {
    return getIstisanLevelShortCode(classifyIstisanMatrixCell(p, g));
  }

  getIstisanLevelLabel(level: IstisanRiskLevel): string {
    return getIstisanLevelDisplayLabel(level);
  }

  getIstisanLevelShort(level: IstisanRiskLevel): string {
    return getIstisanLevelShortCode(level);
  }

  getIstisanBadgeClasses(level: IstisanRiskLevel): string {
    switch (level) {
      case 'BASSO':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      case 'MEDIO':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'ALTO':
        return 'bg-orange-100 text-orange-900 border-orange-300';
      case 'ELEVATO':
        return 'bg-red-100 text-red-900 border-red-300';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-300';
    }
  }

  readonly showDidacticExamples = signal<boolean>(false);

  readonly realThreeStageNodes = computed(() =>
    (this.vracuService.data().threeStageRiskNodes || []).filter((n) => !n?.isExample)
  );

  readonly hasPsaData = computed(() => {
    const override = this.vracuService.data().istisanOverride;
    return this.realThreeStageNodes().length > 0 || !!(
      override?.attivaOverride || override?.probabilita || override?.gravita || override?.motivo?.trim()
    );
  });

  readonly hasRemafData = computed(() => {
    const { structure, naMotivi } = this.vracuService.data();
    const remfa = structure.remfa;
    return !isUnverifiedState(remfa?.conformitaDm174) || !isUnverifiedState(remfa?.archiviazione5Anni) ||
      !!(remfa?.tipoBiocida?.trim() || remfa?.noteReMaF?.trim() ||
        naMotivi?.['conformitaDm174']?.trim() || naMotivi?.['archiviazione5Anni']?.trim());
  });

  hasPipeMaterialData(circuit: 'coldWater' | 'hotWater'): boolean {
    const materials = this.vracuService.data()[circuit].materialeCondutture;
    return !!(materials && Object.values(materials).some(value => typeof value === 'string' ? value.trim() : value));
  }

  /** I risultati delle analisi stanno nei referti allegati: i campi dei valori non servono. */
  readonly resultsInReports = computed(() => resultsInReports(this.vracuService.data()));

  readonly hasLegionellaSamplingData = computed(() => {
    const { legionellaHeader, legionellaRows } = this.vracuService.data();
    const standardLimit = this.getRecommendedLegionellaLimit();
    return !!(legionellaHeader.laboratorio?.trim() || legionellaHeader.dataConsegna?.trim() ||
      legionellaHeader.rapportiAttesiEntro?.trim() || legionellaHeader.esitoReferti || legionellaHeader.risultatiInApp) ||
      legionellaRows.some(row => {
        const limit = row.limiteRiferimento?.trim();
        return !!(row.puntoPrelievo?.trim() || row.valoreRilevato?.trim() || row.planPointId ||
          row.controlPointCode || row.labResultSource || row.circuito || row.tipologiaPrelievo ||
          row.tempPrelievo?.trim() || row.configurazione || row.impiantoAssociato ||
          row.metodoLoDUfcL != null || row.metodoLoQUfcL != null ||
          (row.parametroRicercato && row.parametroRicercato !== 'legionella_spp') ||
          (limit && limit !== standardLimit && limit !== '≤ 100 UFC/L'));
      });
  });

  readonly hasLeadSamplingData = computed(() => {
    const data = this.vracuService.data();
    const standardLimit = `${resolveLeadNormativeCriterion(data.general.dataSopralluogo).valoreParametricoUgL} µg/L`;
    return (data.leadRows ?? []).some(row => {
      const limit = row.limiteUgL?.trim();
      const stagnation = row.tempoRistagnoOre?.trim();
      return !!(row.puntoPrelievo?.trim() || row.valoreRilevatoUgL?.trim() || row.noteAzioni?.trim() ||
        row.dataPrelievo?.trim() || row.metodoLoDUgL != null || row.metodoLoQUgL != null ||
        row.circuito === 'ACS' || (stagnation && stagnation !== 'notturno (> 8h)') ||
        (limit && limit !== '10 µg/L' && limit !== standardLimit));
    });
  });

  readonly psaExpanded = computed(() => this.hasPsaData() || !this.isCollapsed('istisan-risk-box'));

  readonly allegato12SummaryRows = computed(() => [
    {
      id: 'FR_AF' as const,
      title: 'Acqua fredda sanitaria (FR.AF)',
      thresholds: '6 voci totali (≤1 = Verde, 2–4 = Giallo, ≥5 = Rosso)',
      scopeBadge: '',
      scopeBadgeClass: '',
      eval: this.vracuService.riskAf()
    },
    {
      id: 'FR_AC' as const,
      title: 'Acqua calda sanitaria (FR.AC)',
      thresholds: '7 voci totali (≤1 = Verde, 2–4 = Giallo, ≥5 = Rosso)',
      scopeBadge: '',
      scopeBadgeClass: '',
      eval: this.vracuService.riskAc()
    },
    {
      id: 'FR_TC' as const,
      title: 'Torri evaporative (FR.TC)',
      thresholds: '3 voci totali (≤1 = Verde, 2 = Giallo, 3 = Rosso)',
      scopeBadge: 'Tabella 7 LG 2015 · Scorporata da PSA Potabilità',
      scopeBadgeClass: 'bg-purple-100 text-purple-900 border-purple-200',
      eval: this.vracuService.riskTc()
    },
    {
      id: 'FR_IA' as const,
      title: 'Impianti aeraulici (FR.IA)',
      thresholds: '2 voci totali (0 = Verde, 1 = Giallo, 2 = Rosso)',
      scopeBadge: 'Escluso da PSA Potabile · Valutato per Legionella',
      scopeBadgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
      eval: this.vracuService.riskIa()
    },
    {
      id: 'FR_ALTRI' as const,
      title: 'Altri impianti idrici (Riuniti, Piscine, Idromassaggi, Irrigazione, Fontane)',
      thresholds: '5 voci totali (0 = Verde, ≥1 = Rosso · Giallo non previsto)',
      scopeBadge: 'Idromassaggi: Tabella 8 · Riuniti/Fontane/Irrigazione: LG 2015 · Esclusi da PSA Potabile',
      scopeBadgeClass: 'bg-teal-100 text-teal-900 border-teal-200',
      eval: this.vracuService.riskAltri()
    }
  ]);

  toggleDidacticExamples(): void {
    this.showDidacticExamples.update((open) => !open);
  }

  getControlEffLabel(eff: ControlMeasureEffectiveness | null | undefined): string {
    return formatControlEffectivenessLabel(eff);
  }

  parseOptionalScore(raw: string): number | null {
    const n = Number(raw);
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  }

  navigateToIssue(issue: DiagnosticIssue): void {
    this.vracuService.isDiagnosticPanelOpen.set(false);
    if (issue.sectionId) {
      this.activeStep.set(this.getStepForSection(issue.sectionId));
      this.vracuService.setSectionCollapsed(issue.sectionId, false);
      this.vracuService.activeSection.set(issue.sectionId);
    }

    if (issue.targetId && this.isCollapsed(issue.targetId)) this.vracuService.setSectionCollapsed(issue.targetId, false);
    setTimeout(() => {
      const targetId = issue.targetId || issue.sectionId;
      if (targetId) {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-4', 'ring-red-500', 'bg-red-50/70', 'transition-all');
          setTimeout(() => {
            el.classList.remove('ring-4', 'ring-red-500', 'bg-red-50/70');
          }, 3500);
        }
      }
    }, 150);
  }

  updateCondizioni(key: keyof VracuChecklistData['general']['condizioni'], value: boolean | string): void {
    this.vracuService.setData((d) => ({
      ...d,
      general: {
        ...d.general,
        condizioni: {
          ...d.general.condizioni,
          [key]: value
        }
      }
    }));
  }

  updateDocConsegnata(key: keyof VracuChecklistData['general']['documentazioneConsegnata'], value: boolean): void {
    this.vracuService.setData((d) => ({
      ...d,
      general: {
        ...d.general,
        documentazioneConsegnata: {
          ...d.general.documentazioneConsegnata,
          [key]: value
        }
      }
    }));
  }

  updateColdWaterMateriale(key: keyof VracuChecklistData['coldWater']['materialeCondutture'], value: boolean | string): void {
    this.vracuService.setData((d) => ({
      ...d,
      coldWater: {
        ...d.coldWater,
        materialeCondutture: {
          ...d.coldWater.materialeCondutture,
          [key]: value
        }
      }
    }));
  }

  updateHotWaterMateriale(key: keyof VracuChecklistData['hotWater']['materialeCondutture'], value: boolean | string): void {
    this.vracuService.setData((d) => ({
      ...d,
      hotWater: {
        ...d.hotWater,
        materialeCondutture: {
          ...d.hotWater.materialeCondutture,
          [key]: value
        }
      }
    }));
  }

  updateRicircoloFooter<K extends keyof VracuChecklistData['ricircoloFooter']>(key: K, value: VracuChecklistData['ricircoloFooter'][K]): void {
    this.vracuService.setData((d) => ({
      ...d,
      ricircoloFooter: {
        ...d.ricircoloFooter,
        [key]: value
      }
    }));
    this.vracuService.runSection8AutoRules();
  }

  updateLegionellaHeader<K extends keyof VracuChecklistData['legionellaHeader']>(key: K, value: VracuChecklistData['legionellaHeader'][K]): void {
    this.vracuService.setData((d) => ({
      ...d,
      legionellaHeader: {
        ...d.legionellaHeader,
        [key]: value
      }
    }));
  }

  updateFirme<K extends keyof VracuChecklistData['firme']>(key: K, value: VracuChecklistData['firme'][K]): void {
    this.vracuService.setData((d) => ({
      ...d,
      firme: {
        ...d.firme,
        [key]: value
      }
    }));
    if (key === 'tecnicoFirmaDataUrl' || key === 'referenteFirmaDataUrl') {
      this.vracuService.flushAutoSave();
    }
  }

  updateDescrizioneLibera(text: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      descrizioneLiberaImpianto: text
    }));
  }

  updateAnnotazioniLibere(text: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      annotazioniLibere: text
    }));
  }

  // File import handler
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        if (content) {
          void this.vracuService.importJson(content, archive => this.managementService.importFullArchiveJson(archive));
        }
      };
      reader.readAsText(file);
      input.value = '';
    }
  }

  // Row additions for dynamic tables
  addGeneratorRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      hotWater: {
        ...d.hotWater,
        compartiGeneratori: [
          ...d.hotWater.compartiGeneratori,
          {
            id: `gen-${Date.now()}`,
            compartoEdificio: '',
            generatore: '',
            utenzeServite: ''
          }
        ]
      }
    }));
  }

  removeGeneratorRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      hotWater: {
        ...d.hotWater,
        compartiGeneratori: d.hotWater.compartiGeneratori.filter((r) => r.id !== id)
      }
    }));
  }

  addTempRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      temperatureRows: [
        ...d.temperatureRows,
        {
          id: `temp-${Date.now()}`,
          puntoControllo: '',
          tempAcs: '',
          tempAfs: '',
          tempoScorrimento: '',
          oraRilievo: '',
          acsConforme: false,
          afsConforme: false
        }
      ]
    }));
  }

  removeTempRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      temperatureRows: d.temperatureRows.filter((r) => r.id !== id)
    }));
    this.vracuService.runSection8AutoRules();
  }

  onTempRowChange(): void {
    this.vracuService.runSection8AutoRules();
  }

  readonly humidifierStates = [
    { value: 'NON_VERIFICATO', label: 'Non verificato' },
    { value: 'in_funzione', label: 'In funzione' },
    { value: 'non_in_funzione', label: 'Ferma, non scollegata' },
    { value: 'dismessa', label: 'Scollegata in modo definitivo' }
  ] as const;

  /** La modalità di produzione ACS dice già se un accumulo c'è: si suggerisce, non si compila. */
  storageHint(): { value: 'SI' | 'NO'; note: string } | null {
    const h = this.vracuService.data().hotWater;
    if (!isUnverifiedState(h.bollitoriAccumuloPresenti)) return null;
    if (h.modalitaProduzione === 'istantanea') return { value: 'NO', note: 'Hai indicato produzione istantanea: se non ci sono altri accumuli, la risposta coerente è No.' };
    if (h.modalitaProduzione === 'bollitore_accumulo' || h.modalitaProduzione === 'boiler_elettrico') return { value: 'SI', note: 'La modalità di produzione indicata comporta un accumulo: la risposta coerente è Sì.' };
    return null;
  }

  /** 8.2, 8.3, 8.7: a valore completo, non a ogni tasto. */
  onMeasureRowChange(): void {
    this.vracuService.runSection8AutoRules();
  }

  addFlowRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      portataRows: [
        ...d.portataRows,
        {
          id: `flow-${Date.now()}`,
          terminale: '',
          linea: '',
          portataSingola: '',
          portataContemporanea: '',
          esito: ''
        }
      ]
    }));
  }

  removeFlowRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      portataRows: d.portataRows.filter((r) => r.id !== id)
    }));
  }

  addFilterRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      filtriRows: [
        ...d.filtriRows,
        {
          id: `filt-${Date.now()}`,
          componenteUbicazione: '',
          tipo: '',
          statoElemento: '',
          deltaP: '',
          durezzaValle: '',
          manutenzioneDocumentata: 'NON_VERIFICATO',
          noteAddolcitore: ''
        }
      ]
    }));
  }

  removeFilterRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      filtriRows: d.filtriRows.filter((r) => r.id !== id)
    }));
  }

  addDisinfectantRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      disinfettanteRows: [
        ...d.disinfettanteRows,
        {
          id: `dis-${Date.now()}`,
          puntoMisura: '',
          disinfettanteResiduo: '',
          ph: '',
          conducibilita: '',
          torbiditaAspetto: ''
        }
      ]
    }));
  }

  removeDisinfectantRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      disinfettanteRows: d.disinfettanteRows.filter((r) => r.id !== id)
    }));
  }

  addDeadLegRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      ramiMortiRows: [
        ...d.ramiMortiRows,
        {
          id: `dead-${Date.now()}`,
          ubicazione: '',
          linea: '',
          condizione: '',
          intercettabileMonte: 'NON_VERIFICATO'
        }
      ]
    }));
  }

  removeDeadLegRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      ramiMortiRows: d.ramiMortiRows.filter((r) => r.id !== id)
    }));
    this.vracuService.runSection8AutoRules();
  }

  onDeadLegRowChange(): void {
    this.vracuService.runSection8AutoRules();
  }

  addRecirculationRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      ricircoloRows: [
        ...d.ricircoloRows,
        {
          id: `rec-${Date.now()}`,
          colonnaMontante: '',
          tempMandata: '',
          tempRitorno: '',
          deltaMandataRitorno: '',
          esito: ''
        }
      ]
    }));
  }

  removeRecirculationRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      ricircoloRows: d.ricircoloRows.filter((r) => r.id !== id)
    }));
    this.vracuService.runSection8AutoRules();
  }

  /** Differenza ed esito si calcolano in un solo punto, con le regole automatiche di Sez. 8. */
  onRecirculationTempChange(): void {
    this.vracuService.runSection8AutoRules();
  }

  copyStatoDiFatto(compId: string): void {
    const text = this.vracuService.data().sez9Components[compId]?.statoDiFatto || '';
    if (!text.trim()) {
      this.vracuService.showSaveNotification('Nessun testo Stato di Fatto presente da copiare.');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        this.vracuService.showSaveNotification('Paragrafo § 8.1 copiato negli appunti!');
      });
    }
  }

  copyCapitolo5(): void {
    const text = this.vracuService.data().descrizioneLiberaImpianto || '';
    if (!text.trim()) {
      this.vracuService.showSaveNotification('Nessuna descrizione impianto presente da copiare.');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        this.vracuService.showSaveNotification('Testo del Capitolo 5 copiato negli appunti!');
      });
    }
  }

  updateGidi<K extends keyof VracuChecklistData['general']['gidi']>(key: K, value: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      general: {
        ...d.general,
        gidi: {
          ...d.general.gidi,
          [key]: value
        }
      }
    }));
  }

  updateStructureRemfa<K extends keyof NonNullable<VracuChecklistData['structure']['remfa']>>(key: K, value: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      structure: {
        ...d.structure,
        remfa: {
          ...(d.structure.remfa || { conformitaDm174: '', tipoBiocida: '', archiviazione5Anni: '', noteReMaF: '' }),
          [key]: value
        }
      }
    }));
  }

  updateColdWaterLead<K extends 'epocaCostruzioneEdificio' | 'presenzaTubazioniPiombo' | 'descrizionePiombo'>(key: K, value: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      coldWater: {
        ...d.coldWater,
        [key]: value
      }
    }));
  }

  updateHotWaterLead<K extends 'epocaCostruzioneEdificio' | 'presenzaTubazioniPiombo' | 'descrizionePiombo'>(key: K, value: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      hotWater: {
        ...d.hotWater,
        [key]: value
      }
    }));
  }

  getRecommendedLegionellaLimit(): string {
    const s = this.vracuService.data().structure;
    return getDefaultLegionellaLimit(
      s.tabellaRiferimento || 'TABELLA_6',
      s.repartiCriticiPartoAcqua,
      this.vracuService.alertThresholds(),
      s.legionellaMetodoLoDUfcL
    );
  }

  getRecommendedCriticalLimit(): string {
    const s = this.vracuService.data().structure;
    return getDefaultLegionellaLimit(
      'CRITICI_PARTO_ACQUA',
      'SI',
      this.vracuService.alertThresholds(),
      s.legionellaMetodoLoDUfcL
    );
  }

  updateLegionellaCasi(value: string): void {
    const nextVal = (value === 'SI' || value === 'NO' || value === 'NON_VERIFICATO'
      ? value
      : 'NON_VERIFICATO') as AnalyticalCasesState;
    this.vracuService.updateStructure('legionellaCasiSegnalati', nextVal);
  }

  updateLegionellaConferma(value: string): void {
    const nextVal = (value === 'primo_rilievo' ||
    value === 'confermato' ||
    value === 'non_confermato' ||
    value === 'NON_SPECIFICATO'
      ? value
      : 'NON_SPECIFICATO') as AnalyticalConfirmationState;
    this.vracuService.updateStructure('legionellaConfermaEsito', nextVal);
  }

  updateLegionellaLod(rawValue: string): void {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      this.vracuService.updateStructure('legionellaMetodoLoDUfcL', null);
      return;
    }
    const parsed = Number(trimmed);
    const sanitized = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
    this.vracuService.updateStructure('legionellaMetodoLoDUfcL', sanitized);
  }

  formatLegLimit(ufc: number): string {
    return formatLegionellaLimitLabel(ufc);
  }

  addLegionellaRow(): void {
    const defaultLimit = this.getRecommendedLegionellaLimit();
    this.vracuService.setData((d) => ({
      ...d,
      legionellaRows: [
        ...d.legionellaRows,
        {
          id: `leg-${Date.now()}`,
          puntoPrelievo: '',
          circuito: 'ACS',
          impiantoAssociato: '' as SampleSystemScope | '',
          tipologiaPrelievo: 'dopo_scorrimento',
          tempPrelievo: '',
          configurazione: 'con_terminale',
          parametroRicercato: 'legionella_spp',
          valoreRilevato: '',
          limiteRiferimento: defaultLimit,
          esitoConformita: ''
        }
      ]
    }));
  }

  removeLegionellaRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      legionellaRows: d.legionellaRows.filter((r) => r.id !== id)
    }));
  }

  onLegionellaValueInput(index: number, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    const thresholds = this.vracuService.alertThresholds();
    this.vracuService.setData((d) => {
      const rows = [...d.legionellaRows];
      if (rows[index]) {
        const limit = rows[index].limiteRiferimento || this.getRecommendedLegionellaLimit();
        const esito = evaluateSampleConformity(val, limit, false, thresholds, {
          lod: rows[index].metodoLoDUfcL ?? d.structure?.legionellaMetodoLoDUfcL ?? null
        });
        rows[index] = {
          ...rows[index],
          valoreRilevato: val,
          esitoConformita: esito
        };
      }
      // Svuotare l'ultimo valore non deve far sparire la colonna mentre si scrive.
      return { ...d, legionellaRows: rows, legionellaHeader: { ...d.legionellaHeader, risultatiInApp: true } };
    });
  }

  onLegionellaFieldChange(index: number, field: string, value: string): void {
    const thresholds = this.vracuService.alertThresholds();
    this.vracuService.setData((d) => {
      const rows = [...d.legionellaRows];
      if (rows[index]) {
        const updatedRow = { ...rows[index], [field]: value };
        if (field === 'impiantoAssociato') {
          const s = d.structure;
          const scopeTable =
            value === 'TORRE_EVAPORATIVA'
              ? 'TABELLA_7'
              : value === 'VASCA_IDROMASSAGGIO'
              ? 'TABELLA_8'
              : value === 'REPARTO_CRITICO_PARTO'
              ? 'CRITICI_PARTO_ACQUA'
              : s.tabellaRiferimento || 'TABELLA_6';
          const scopeCrit = value === 'REPARTO_CRITICO_PARTO' ? 'SI' : value ? 'NO' : s.repartiCriticiPartoAcqua;
          updatedRow.limiteRiferimento = getDefaultLegionellaLimit(
            scopeTable,
            scopeCrit,
            thresholds,
            s.legionellaMetodoLoDUfcL
          );
          updatedRow.esitoConformita = evaluateSampleConformity(
            updatedRow.valoreRilevato || '',
            updatedRow.limiteRiferimento,
            false,
            thresholds,
            { lod: updatedRow.metodoLoDUfcL ?? s.legionellaMetodoLoDUfcL ?? null }
          );
        } else if (field === 'limiteRiferimento' || field === 'valoreRilevato') {
          updatedRow.esitoConformita = evaluateSampleConformity(
            updatedRow.valoreRilevato || '',
            updatedRow.limiteRiferimento || this.getRecommendedLegionellaLimit(),
            false,
            thresholds,
            { lod: updatedRow.metodoLoDUfcL ?? d.structure?.legionellaMetodoLoDUfcL ?? null }
          );
        }
        rows[index] = updatedRow;
      }
      return { ...d, legionellaRows: rows };
    });
  }

  setLegionellaRowLimit(index: number, newLimit: string): void {
    const thresholds = this.vracuService.alertThresholds();
    this.vracuService.setData((d) => {
      const rows = [...d.legionellaRows];
      if (rows[index]) {
        const esito = evaluateSampleConformity(rows[index].valoreRilevato || '', newLimit, false, thresholds, {
          lod: rows[index].metodoLoDUfcL ?? d.structure?.legionellaMetodoLoDUfcL ?? null
        });
        rows[index] = {
          ...rows[index],
          limiteRiferimento: newLimit,
          esitoConformita: esito
        };
      }
      return { ...d, legionellaRows: rows };
    });
  }

  applyDefaultLegionellaLimitToAll(targetLimit?: string): void {
    const limit = targetLimit || this.getRecommendedLegionellaLimit();
    const thresholds = this.vracuService.alertThresholds();
    this.vracuService.setData((d) => {
      const rows = d.legionellaRows.map((r) => ({
        ...r,
        limiteRiferimento: limit,
        esitoConformita: evaluateSampleConformity(r.valoreRilevato || '', limit, false, thresholds, {
          lod: r.metodoLoDUfcL ?? d.structure?.legionellaMetodoLoDUfcL ?? null
        })
      }));
      return { ...d, legionellaRows: rows };
    });
    this.vracuService.showSaveNotification(`Applicato limite ${limit} a tutti i punti campionati.`);
  }

  // --- Campionamento Piombo (Pb) a primo getto (D.Lgs. 18/2023 & D.Lgs. 102/2025) ---
  addLeadRow(): void {
    this.vracuService.setData((d) => {
      const crit = resolveLeadNormativeCriterion(d.general?.dataSopralluogo);
      return {
        ...d,
        leadRows: [
          ...(d.leadRows || []),
          {
            id: `lead-${Date.now()}`,
            puntoPrelievo: '',
            circuito: 'AFS',
            tempoRistagnoOre: '',
            valoreRilevatoUgL: '',
            limiteUgL: `${crit.valoreParametricoUgL} µg/L`,
            esitoConformita: '',
            noteAzioni: ''
          }
        ]
      };
    });
  }

  removeLeadRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      leadRows: (d.leadRows || []).filter((r) => r.id !== id)
    }));
  }

  onLeadValueInput(index: number, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.vracuService.setData((d) => {
      const rows = [...(d.leadRows || [])];
      if (rows[index]) {
        const refDate = rows[index].dataPrelievo || d.general?.dataSopralluogo;
        const crit = resolveLeadNormativeCriterion(refDate);
        const limit = rows[index].limiteUgL || `${crit.valoreParametricoUgL} µg/L`;
        const esito = evaluateSampleConformity(val, limit, true, undefined, {
          lod: rows[index].metodoLoDUgL ?? null,
          loq: rows[index].metodoLoQUgL ?? null,
          referenceDate: refDate
        });
        rows[index] = {
          ...rows[index],
          valoreRilevatoUgL: val,
          esitoConformita: esito
        };
      }
      return { ...d, leadRows: rows, legionellaHeader: { ...d.legionellaHeader, risultatiInApp: true } };
    });
  }

  onLeadFieldChange(index: number, field: keyof LeadSamplingRow, value: string): void {
    this.vracuService.setData((d) => {
      const rows = [...(d.leadRows || [])];
      if (rows[index]) {
        rows[index] = { ...rows[index], [field]: value };
        if (field === 'limiteUgL' || field === 'valoreRilevatoUgL' || field === 'dataPrelievo') {
          const refDate = rows[index].dataPrelievo || d.general?.dataSopralluogo;
          const crit = resolveLeadNormativeCriterion(refDate);
          rows[index].esitoConformita = evaluateSampleConformity(
            rows[index].valoreRilevatoUgL || '',
            rows[index].limiteUgL || `${crit.valoreParametricoUgL} µg/L`,
            true,
            undefined,
            {
              lod: rows[index].metodoLoDUgL ?? null,
              loq: rows[index].metodoLoQUgL ?? null,
              referenceDate: refDate
            }
          );
        }
      }
      return { ...d, leadRows: rows };
    });
  }

  addNaCommitmentRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      naCommitments: [
        ...d.naCommitments,
        {
          id: `na-${Date.now()}`,
          voceFr: '',
          condizioneRientro: ''
        }
      ]
    }));
  }

  removeNaCommitmentRow(id: string): void {
    this.vracuService.setData((d) => ({
      ...d,
      naCommitments: d.naCommitments.filter((r) => r.id !== id)
    }));
  }

  // Cross-consistency filter state for Section 11
  readonly crossConsistencyFilter = signal<'ALL' | 'BLOCCO' | 'INCOERENZA' | 'CONFORME'>('ALL');

  readonly filteredCrossConsistencyChecks = computed<CrossConsistencyCheckResult[]>(() => {
    const all = this.vracuService.crossConsistencyReport().checks;
    const filter = this.crossConsistencyFilter();
    if (filter === 'ALL') return all;
    return all.filter((c) => c.status === filter);
  });

  setCrossConsistencyFilter(filter: 'ALL' | 'BLOCCO' | 'INCOERENZA' | 'CONFORME'): void {
    this.crossConsistencyFilter.set(filter);
  }

  navigateToReviewTarget(target: ReviewTarget): void {
    this.setAppViewMode('survey');
    this.isMobileNavOpen.set(false);
    this.activeStep.set(this.getStepForSection(target.sectionId));
    this.vracuService.activeSection.set(target.sectionId);
    this.vracuService.setSectionCollapsed(target.sectionId, false);

    setTimeout(() => {
      const field = document.getElementById(target.targetId);
      const element = field?.getClientRects().length ? field : document.getElementById(target.sectionId);
      if (!element) return;
      if (!element.matches('input, textarea, select, button')) element.tabIndex = -1;
      element.focus({ preventScroll: true });
      element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      element.classList.add('cross-check-target');
      setTimeout(() => element.classList.remove('cross-check-target'), 3500);
    }, 60);
  }

  /** Dall'avviso dei dati mancanti alla domanda: chiude le anteprime e mostra il campo anche se era nascosto. */
  openMissingData({ sectionId, targetId }: MissingDataTarget): void {
    this.vracuService.isWordPreviewModalOpen.set(false);
    this.vracuService.isReportPreviewModalOpen.set(false);
    this.fieldQuickMode.set(false);
    if (targetId && this.isCollapsed(targetId)) this.vracuService.setSectionCollapsed(targetId, false);
    if (sectionId === 'sec-azioni') {
      this.correctiveFilterCategory.set('all');
      this.correctiveSearchQuery.set('');
    }
    this.navigateToReviewTarget({ sectionId, targetId: targetId || sectionId, label: '' });
  }

  navigateToCrossCheck(check: CrossConsistencyCheckResult): void {
    this.vracuService.dismissDeliveryBlockModal();
    this.vracuService.isWordPreviewModalOpen.set(false);
    this.vracuService.isReportPreviewModalOpen.set(false);
    this.setAppViewMode('survey');
    this.navigateToIssue({
      severity: check.blocking ? 'ERROR' : 'WARNING',
      section: check.sectionsInvolved,
      sectionId: check.sectionId,
      targetId: check.targetId,
      code: check.code,
      message: check.message
    });
  }

  openSection11FromBlockModal(): void {
    this.vracuService.dismissDeliveryBlockModal();
    this.vracuService.isWordPreviewModalOpen.set(false);
    this.vracuService.isReportPreviewModalOpen.set(false);
    this.setAppViewMode('survey');
    this.activeStep.set(this.getStepForSection('sec-11'));
    this.vracuService.setSectionCollapsed('sec-11', false);
    this.vracuService.activeSection.set('sec-11');
    setTimeout(() => {
      const el = document.getElementById('sec-11');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  }

  // Congruence status check for Section 11 row (structural + automatic cross-consistency checks)
  getRowCongruenceStatus(row: typeof VRACU_SCHEMA.section11[0]): Section11RowCongruenceResult {
    return evaluateSection11MatrixRow(
      this.vracuService.data(),
      row,
      this.vracuService.alertThresholds(),
      this.vracuService.crossConsistencyReport()
    );
  }

  printReport(): void {
    this.vracuService.isReportPreviewModalOpen.set(true);
    afterNextRender(() => this.vracuService.printReport(), { injector: this.injector });
  }

  onPhotoSelected(event: Event, sectionRef = 'generale', label = 'Rilievo fotografico'): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.vracuService.processImageUpload(input.files[0], sectionRef, label);
      input.value = '';
    }
  }

  getPhotosCount(sectionRef?: string): number {
    const photos = this.vracuService.data().photos || [];
    if (!sectionRef) return photos.length;
    return photos.filter((p) => p.sectionRef === sectionRef).length;
  }

  readonly activeStep = signal<number>(1);
  readonly workspaceMode = signal<'step' | 'all'>('step');
  readonly isMobileNavOpen = signal<boolean>(false);
  readonly isStrumentiOpen = signal<boolean>(false);
  readonly isUncompiledBannerExpanded = signal<boolean>(false);

  /** Field mode: Sez. 5 and Sez. 7 show only what is still to verify or to justify. */
  readonly fieldQuickMode = signal(false);

  showFrFactor(code: string): boolean {
    if (!this.fieldQuickMode()) return true;
    const answer = this.vracuService.data().frAnswers[code];
    if (!answer || isUnverifiedState(answer.risposta)) return true;
    return (answer.risposta === 'NO' || answer.risposta === 'NA') && !answer.note?.trim();
  }

  plantHasOpenFactors(factors: readonly { code: string }[]): boolean {
    return factors.some(f => this.showFrFactor(f.code));
  }

  groupHasOpenItems(items: readonly { cod: string }[]): boolean {
    return items.some(i => this.showSez7Item(i.cod));
  }

  showSez7Item(cod: string): boolean {
    if (!this.fieldQuickMode()) return true;
    const state = this.vracuService.data().sez7Answers[cod];
    if (!state || isUnverifiedState(state.risposta)) return true;
    return (state.risposta === 'NO' || state.risposta === 'NA') && !state.rilievoStatoDiFatto?.trim();
  }
  readonly uncompiledFilter = signal<'all' | UncompiledCategory>('all');

  readonly filteredUncompiledFields = computed<UncompiledFieldItem[]>(() => {
    const all = this.vracuService.otherUncompiledFields();
    const filter = this.uncompiledFilter();
    if (filter === 'all') return all;
    return all.filter((item) => item.category === filter);
  });

  readonly stepsConfig = [
    { step: 1, title: 'Struttura e GIDI', sections: ['sec-0', 'sec-1', 'sec-2'], icon: 'domain' },
    { step: 2, title: 'Impianti e Rilievi', sections: ['sec-campo', 'sec-3', 'sec-7'], icon: 'precision_manufacturing' },
    { step: 3, title: 'Fattori di Rischio', sections: ['sec-5', 'sec-6'], icon: 'rule' },
    { step: 4, title: 'Misure e Analisi', sections: ['sec-4', 'sec-8', 'sec-campionamento', 'sec-tmv', 'sec-9'], icon: 'straighten' },
    { step: 5, title: 'Matrice e DVR Finale', sections: ['sec-10', 'sec-nc', 'sec-azioni', 'sec-11', 'sec-diag'], icon: 'verified' }
  ];

  readonly correctiveActionsCatalog = CORRECTIVE_ACTIONS_CATALOG;
  readonly correctiveFilterCategory = signal<'all' | 'selected' | 'recommended' | CorrectiveActionCategory>('all');
  readonly correctiveSearchQuery = signal<string>('');
  readonly isCustomActionFormOpen = signal<boolean>(false);

  readonly customActionForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true }),
    priorita: new FormControl<CorrectiveActionPriority>('Media', { nonNullable: true }),
    responsabile: new FormControl('', { nonNullable: true }),
    scadenza: new FormControl('Entro 60 giorni', { nonNullable: true }),
    evidenzaChiusura: new FormControl('Verbale di intervento e verifica chiusura', { nonNullable: true }),
    verificaEfficacia: new FormControl('', { nonNullable: true })
  });

  readonly filteredCatalogActions = computed<CorrectiveActionCatalogItem[]>(() => {
    const filter = this.correctiveFilterCategory();
    const query = this.correctiveSearchQuery().trim().toLowerCase();
    const selectedIds = new Set(
      (this.vracuService.data().selectedCorrectiveActions || []).map((a) => a.catalogId || a.id)
    );
    const recommendedIds = new Set(this.vracuService.recommendedActionIds());

    return this.correctiveActionsCatalog.filter((item) => {
      // Voci uniche sostituite da azioni distinte per impianto: restano visibili solo nelle pratiche che le hanno già.
      if (item.superata && !selectedIds.has(item.id)) return false;
      if (filter === 'selected' && !selectedIds.has(item.id)) return false;
      if (filter === 'recommended' && !recommendedIds.has(item.id)) return false;
      if (
        filter !== 'all' &&
        filter !== 'selected' &&
        filter !== 'recommended' &&
        item.category !== filter
      ) {
        return false;
      }
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.id.toLowerCase().includes(query) ||
        item.categoryLabel.toLowerCase().includes(query)
      );
    });
  });

  readonly visibleCatalogCount = computed(() => this.correctiveActionsCatalog.filter((x) => !x.superata || this.isCorrectiveActionSelected(x.id)).length);

  readonly customSelectedActions = computed<SelectedCorrectiveAction[]>(() => {
    return (this.vracuService.data().selectedCorrectiveActions || []).filter((a) => !!a.isCustom);
  });

  isCorrectiveActionSelected(catalogId: string): boolean {
    return (this.vracuService.data().selectedCorrectiveActions || []).some(
      (a) => a.catalogId === catalogId || a.id === catalogId
    );
  }

  getSelectedCorrectiveAction(id: string): SelectedCorrectiveAction | undefined {
    return (this.vracuService.data().selectedCorrectiveActions || []).find(
      (a) => a.catalogId === id || a.id === id
    );
  }

  isCorrectiveActionRecommended(catalogId: string): boolean {
    return this.vracuService.recommendedActionIds().includes(catalogId);
  }

  submitCustomCorrectiveAction(): void {
    if (this.customActionForm.invalid) return;
    const val = this.customActionForm.getRawValue();
    this.vracuService.addCustomCorrectiveAction(val);
    this.customActionForm.reset({
      title: '',
      description: '',
      priorita: 'Media',
      responsabile: '',
      scadenza: 'Entro 60 giorni',
      evidenzaChiusura: 'Verbale di intervento e verifica chiusura',
      verificaEfficacia: ''
    });
    this.isCustomActionFormOpen.set(false);
  }

  getStepForSection(sectionId: string): number {
    const found = this.stepsConfig.find((s) => s.sections.includes(sectionId));
    return found ? found.step : 1;
  }

  getNavSectionInfo(sectionId: string): { id: string; badge: string; label: string; icon: string } {
    return (
      this.navSections.find((n) => n.id === sectionId) || {
        id: sectionId,
        badge: '•',
        label: sectionId,
        icon: 'article'
      }
    );
  }

  getActiveSectionLabel(): string {
    return this.getNavSectionInfo(this.vracuService.activeSection()).label;
  }

  isSectionVisible(sectionId: string): boolean {
    if (this.workspaceMode() === 'all') return true;
    const cfg = this.stepsConfig.find((s) => s.step === this.activeStep());
    return cfg ? cfg.sections.includes(sectionId) : true;
  }

  setWorkspaceMode(mode: 'step' | 'all'): void {
    this.workspaceMode.set(mode);
  }

  toggleMobileNav(): void {
    const open = !this.isMobileNavOpen();
    this.isMobileNavOpen.set(open);
    requestAnimationFrame(() => {
      document.getElementById(open ? 'survey-menu-close' : 'survey-menu-toggle')?.focus();
    });
  }

  closeMobileNavOnEscape(): void {
    if (this.isMobileNavOpen()) this.toggleMobileNav();
  }

  setStep(step: number): void {
    this.activeStep.set(step);
    this.isMobileNavOpen.set(false);
    const cfg = this.stepsConfig.find((s) => s.step === step);
    if (cfg && cfg.sections.length > 0) {
      this.vracuService.activeSection.set(cfg.sections[0]);
      this.vracuService.setSectionCollapsed(cfg.sections[0], false);
      setTimeout(() => {
        const el = document.getElementById('workspace-step-bar') || document.getElementById(cfg.sections[0]);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 30);
    }
  }

  nextStep(): void {
    if (this.activeStep() < 5) {
      this.setStep(this.activeStep() + 1);
    }
  }

  prevStep(): void {
    if (this.activeStep() > 1) {
      this.setStep(this.activeStep() - 1);
    }
  }

  toggleStrumenti(): void {
    this.isStrumentiOpen.update((v) => !v);
  }

  closeStrumenti(): void {
    this.isStrumentiOpen.set(false);
  }

  toggleUncompiledBanner(): void {
    this.isUncompiledBannerExpanded.update((v) => !v);
  }

  setUncompiledFilter(filter: 'all' | UncompiledCategory): void {
    this.uncompiledFilter.set(filter);
  }

  openSettingsModal(): void {
    this.closeStrumenti();
    this.vracuService.isSettingsModalOpen.set(true);
  }

  openResetConfirmModal(): void {
    this.closeStrumenti();
    this.vracuService.resetAll();
  }

  onConfirmReset(saveSnapshot: boolean): void {
    this.vracuService.executeResetAll(saveSnapshot);
    this.activeStep.set(1);
    this.uncompiledFilter.set('all');
  }

  navigateToUncompiledField(item: UncompiledFieldItem): void {
    this.activeStep.set(item.step);
    if (item.sectionId) {
      this.vracuService.setSectionCollapsed(item.sectionId, false);
      this.vracuService.activeSection.set(item.sectionId);
    }

    if (item.targetId && this.isCollapsed(item.targetId)) this.vracuService.setSectionCollapsed(item.targetId, false);
    setTimeout(() => {
      const targetId = item.targetId || item.sectionId;
      if (targetId) {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-2', 'ring-amber-500', 'bg-amber-50/60', 'rounded-xl', 'transition-all');
          setTimeout(() => {
            el.classList.remove('ring-2', 'ring-amber-500', 'bg-amber-50/60');
          }, 3000);
        }
      }
    }, 150);
  }

  getSectionStatus(sectionId: string): 'complete' | 'in_progress' | 'error' {
    const d = this.vracuService.data();
    if (sectionId === 'sec-1') {
      return d.general.denominazione && d.general.tecnico ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-2') {
      return d.general.gidi.denominazioneReferente ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-campo') {
      return d.schedaCampo?.punti.length ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-3') {
      return !isUnverifiedState(d.coolingTowers.presente) && !isUnverifiedState(d.aeraulic.presente)
        ? 'complete'
        : 'in_progress';
    }
    if (sectionId === 'sec-5') {
      const allDefinitive =
        !this.vracuService.riskAf().definitiveLevelImpossible &&
        !this.vracuService.riskAc().definitiveLevelImpossible &&
        !this.vracuService.riskTc().definitiveLevelImpossible &&
        !this.vracuService.riskIa().definitiveLevelImpossible &&
        !this.vracuService.riskAltri().definitiveLevelImpossible;
      return allDefinitive ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-6') {
      const allegato12Complete =
        !this.vracuService.riskAf().definitiveLevelImpossible &&
        !this.vracuService.riskAc().definitiveLevelImpossible &&
        !this.vracuService.riskTc().definitiveLevelImpossible &&
        !this.vracuService.riskIa().definitiveLevelImpossible &&
        !this.vracuService.riskAltri().definitiveLevelImpossible;
      const istisanComplete = !this.vracuService.istisanRisk().isIncompleta;
      return allegato12Complete && istisanComplete ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-7') {
      const answered7 = Object.values(d.sez7Answers || {}).filter((a) => !isUnverifiedState(a?.risposta)).length;
      return answered7 > 10 ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-8') {
      const hasTemp = d.temperatureRows.some((r) => !!(r.puntoControllo || r.tempAcs || r.tempAfs));
      const hasFlow = d.portataRows.some((r) => !!(r.terminale || r.portataSingola || r.portataContemporanea));
      return hasTemp || hasFlow ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-campionamento') {
      const sp = this.vracuService.samplingPlan();
      if (sp.configurazioneIncompleta) return 'in_progress';
      if (sp.impiantiAssenti) return 'complete';
      return sp.puntiInseritiSez88 >= sp.totaleMinimoNormativo ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-tmv') {
      const ev = this.vracuService.tmvEvaluation();
      if (ev.rischioTmvLivello === 'ALTO') return 'error';
      if (ev.rischioTmvLivello === 'BASSO' || ev.rischioTmvLivello === 'NON_PRESENTE') return 'complete';
      return 'in_progress';
    }
    if (sectionId === 'sec-9') {
      const compiled9 = Object.values(d.sez9Components || {}).filter(
        (c) => !!c?.esito && c.esito !== 'non_verificato'
      ).length;
      return compiled9 > 0 ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-nc') {
      return this.managementService.activeSurveyOpenNcCount() > 0 ? 'error' : 'complete';
    }
    if (sectionId === 'sec-azioni') {
      return (d.selectedCorrectiveActions?.length ?? 0) > 0 ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-11') {
      const report = this.vracuService.crossConsistencyReport();
      if (report.blockingCount > 0) return 'error';
      if (report.warningCount > 0) return 'in_progress';
      return 'complete';
    }
    if (sectionId === 'sec-diag') {
      return this.vracuService.errorCount() === 0 ? 'complete' : 'error';
    }
    return 'complete';
  }
}

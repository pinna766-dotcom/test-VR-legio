import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from './vracu/vracu.service';
import { CORRECTIVE_ACTIONS_CATALOG, VRACU_SCHEMA } from './vracu/vracu.constants';
import {
  CorrectiveActionCatalogItem,
  CorrectiveActionCategory,
  CorrectiveActionPriority,
  DiagnosticIssue,
  FourState,
  LeadSamplingRow,
  PlantPresenceFourState,
  RecirculationRow,
  SelectedCorrectiveAction,
  UncompiledCategory,
  UncompiledFieldItem,
  VracuChecklistData
} from './vracu/vracu.types';
import {
  evaluateSampleConformity,
  formatFourStateLabel,
  formatLegionellaLimitLabel,
  getDefaultLegionellaLimit,
  isNaState,
  isUnverifiedState,
  normalizeLeadPipeState
} from './vracu/vracu.logic';
import { GuideModal } from './vracu/components/guide-modal';
import { DiagnosticModal } from './vracu/components/diagnostic-modal';
import { SignaturePad } from './vracu/components/signature-pad';
import { SnapshotModal } from './vracu/components/snapshot-modal';
import { CloudSyncModal } from './vracu/components/cloud-sync-modal';
import { ExcelExportModal } from './vracu/components/excel-modal';
import { SurveyArchiveModal } from './vracu/components/survey-archive-modal';
import { TemplateModal } from './vracu/components/template-modal';
import { PhotoViewerModal } from './vracu/components/photo-viewer-modal';
import { UniversalPcModal } from './vracu/components/universal-pc-modal';
import { ReportPreviewModal } from './vracu/components/report-preview-modal';
import { WordPreviewModal } from './vracu/components/word-preview-modal';
import { ResetConfirmModal } from './vracu/components/reset-confirm-modal';
import { SettingsModal } from './vracu/components/settings-modal';
import { SamplingCalculatorSection } from './vracu/components/sampling-calculator-section';
import { TmvChecklistSection } from './vracu/components/tmv-checklist-section';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    ReactiveFormsModule,
    GuideModal,
    DiagnosticModal,
    SignaturePad,
    SnapshotModal,
    CloudSyncModal,
    ExcelExportModal,
    SurveyArchiveModal,
    TemplateModal,
    PhotoViewerModal,
    UniversalPcModal,
    ReportPreviewModal,
    WordPreviewModal,
    ResetConfirmModal,
    SettingsModal,
    SamplingCalculatorSection,
    TmvChecklistSection
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly vracuService = inject(VracuService);
  readonly schema = VRACU_SCHEMA;
  readonly priorityClasses = VRACU_SCHEMA.priorityClasses;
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
    { id: 'sec-0', label: '0. Guida Metodologica', icon: 'menu_book' },
    { id: 'sec-1', label: '1. Dati Generali', icon: 'business' },
    { id: 'sec-2', label: '2. Identificazione Struttura', icon: 'domain' },
    { id: 'sec-3', label: '3. Dati Impianti', icon: 'precision_manufacturing' },
    { id: 'sec-4', label: '4. Valori Temperature', icon: 'device_thermostat' },
    { id: 'sec-5', label: '5. Fattori di Rischio (FR)', icon: 'rule' },
    { id: 'sec-6', label: '6. Livelli di Rischio', icon: 'analytics' },
    { id: 'sec-7', label: '7. Rilievi per Componente', icon: 'fact_check' },
    { id: 'sec-8', label: '8. Misure di Campo', icon: 'straighten' },
    { id: 'sec-campionamento', label: '8-bis. Calcolo Punti Campionamento', icon: 'calculate' },
    { id: 'sec-tmv', label: '8-ter. Check-list TMV e Miscelatori', icon: 'thermostat' },
    { id: 'sec-9', label: '9. Stato Corretto e di Fatto', icon: 'compare' },
    { id: 'sec-10', label: '10. Note e Firme', icon: 'draw' },
    { id: 'sec-azioni', label: 'Azioni Correttive', icon: 'playlist_add_check' },
    { id: 'sec-11', label: '11. Matrice Congruenza', icon: 'grid_on' },
    { id: 'sec-diag', label: 'Diagnostica Sito', icon: 'troubleshoot' }
  ];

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

  updateIstisanOverride(partial: Partial<{ attivaOverride: boolean; probabilita: number; gravita: number; motivo: string }>): void {
    this.vracuService.updateIstisanOverride(partial);
  }

  getMatrixCellClass(g: number, p: number, activeG: number, activeP: number): string {
    const score = g * p;
    const isActive = g === activeG && p === activeP;
    let bg = '';
    if (score >= 13) {
      bg = isActive ? 'bg-red-600 text-white ring-4 ring-red-400 ring-offset-2 scale-110 z-10 font-black' : 'bg-red-100 text-red-900 font-semibold hover:bg-red-200';
    } else if (score >= 7) {
      bg = isActive ? 'bg-amber-500 text-slate-900 ring-4 ring-amber-400 ring-offset-2 scale-110 z-10 font-black' : 'bg-amber-100 text-amber-900 font-semibold hover:bg-amber-200';
    } else {
      bg = isActive ? 'bg-emerald-600 text-white ring-4 ring-emerald-400 ring-offset-2 scale-110 z-10 font-black' : 'bg-emerald-100 text-emerald-900 font-semibold hover:bg-emerald-200';
    }
    return bg;
  }

  navigateToIssue(issue: DiagnosticIssue): void {
    this.vracuService.isDiagnosticPanelOpen.set(false);
    if (issue.sectionId) {
      this.activeStep.set(this.getStepForSection(issue.sectionId));
      this.vracuService.setSectionCollapsed(issue.sectionId, false);
      this.vracuService.activeSection.set(issue.sectionId);
    }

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
          this.vracuService.importJson(content);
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

  onRecirculationTempChange(row: RecirculationRow): void {
    const tMan = parseFloat(row.tempMandata.replace(',', '.'));
    const tRit = parseFloat(row.tempRitorno.replace(',', '.'));
    let delta = '';
    if (!isNaN(tMan) && !isNaN(tRit)) {
      delta = (tMan - tRit).toFixed(1);
    }
    row.deltaMandataRitorno = delta;

    if (!isNaN(tRit)) {
      const minRec = this.vracuService.alertThresholds().acsRicircoloMinC;
      row.esito = tRit >= minRec ? 'CONFORME_GE_50' : 'CRITICO_LT_50';
    }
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
      this.vracuService.alertThresholds()
    );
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
        const esito = evaluateSampleConformity(val, limit, false, thresholds);
        rows[index] = {
          ...rows[index],
          valoreRilevato: val,
          esitoConformita: esito
        };
      }
      return { ...d, legionellaRows: rows };
    });
  }

  onLegionellaFieldChange(index: number, field: string, value: string): void {
    const thresholds = this.vracuService.alertThresholds();
    this.vracuService.setData((d) => {
      const rows = [...d.legionellaRows];
      if (rows[index]) {
        rows[index] = { ...rows[index], [field]: value };
        if (field === 'limiteRiferimento' || field === 'valoreRilevato') {
          rows[index].esitoConformita = evaluateSampleConformity(
            rows[index].valoreRilevato || '',
            rows[index].limiteRiferimento || formatLegionellaLimitLabel(thresholds.legionellaOrdinarioUfcL),
            false,
            thresholds
          );
        }
      }
      return { ...d, legionellaRows: rows };
    });
  }

  setLegionellaRowLimit(index: number, newLimit: string): void {
    const thresholds = this.vracuService.alertThresholds();
    this.vracuService.setData((d) => {
      const rows = [...d.legionellaRows];
      if (rows[index]) {
        const esito = evaluateSampleConformity(rows[index].valoreRilevato || '', newLimit, false, thresholds);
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
        esitoConformita: evaluateSampleConformity(r.valoreRilevato || '', limit, false, thresholds)
      }));
      return { ...d, legionellaRows: rows };
    });
    this.vracuService.showSaveNotification(`Applicato limite ${limit} a tutti i punti campionati.`);
  }

  // --- Campionamento Piombo (Pb) a primo getto (D.Lgs. 18/2023) ---
  addLeadRow(): void {
    this.vracuService.setData((d) => ({
      ...d,
      leadRows: [
        ...(d.leadRows || []),
        {
          id: `lead-${Date.now()}`,
          puntoPrelievo: '',
          circuito: 'AFS',
          tempoRistagnoOre: 'notturno (> 8h)',
          valoreRilevatoUgL: '',
          limiteUgL: '10 µg/L',
          esitoConformita: '',
          noteAzioni: ''
        }
      ]
    }));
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
        const limit = rows[index].limiteUgL || '10 µg/L';
        const esito = evaluateSampleConformity(val, limit, true);
        rows[index] = {
          ...rows[index],
          valoreRilevatoUgL: val,
          esitoConformita: esito
        };
      }
      return { ...d, leadRows: rows };
    });
  }

  onLeadFieldChange(index: number, field: keyof LeadSamplingRow, value: string): void {
    this.vracuService.setData((d) => {
      const rows = [...(d.leadRows || [])];
      if (rows[index]) {
        rows[index] = { ...rows[index], [field]: value };
        if (field === 'limiteUgL' || field === 'valoreRilevatoUgL') {
          rows[index].esitoConformita = evaluateSampleConformity(
            rows[index].valoreRilevatoUgL || '',
            rows[index].limiteUgL || '10 µg/L',
            true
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

  // Congruence status check for Section 11 row
  getRowCongruenceStatus(row: typeof VRACU_SCHEMA.section11[0]): { status: 'OK' | 'DISCORDANZA' | 'NON_COMPILATO'; message: string } {
    const d = this.vracuService.data();

    // Check FR factors for this component
    const anyFrNo = row.frCodes.some((code) => d.frAnswers[code]?.risposta === 'NO');

    // Check Section 7 answers
    const anySez7No = row.sez7Codes.some((cod) => d.sez7Answers[cod]?.risposta === 'NO');

    // Check Section 9 counterpart
    const matchingSez9 = VRACU_SCHEMA.section9.find((c) =>
      row.frCodes.some((fc) => c.frCodes.includes(fc))
    );
    const sez9State = matchingSez9 ? d.sez9Components[matchingSez9.id] : null;

    if (anyFrNo && (!sez9State?.statoDiFatto || sez9State.statoDiFatto.trim().length < 5)) {
      return {
        status: 'DISCORDANZA',
        message: 'Fattore FR critico a «NO» senza dettagliata descrizione nello Stato di Fatto in Sez. 9.'
      };
    }

    if (anyFrNo && !anySez7No && row.sez7Codes.length > 0) {
      // Possible inconsistency between FR and Inspection
      return {
        status: 'DISCORDANZA',
        message: 'FR segnato a «NO» ma voci di rilievo correlate marcate come conformi in Sez. 7.'
      };
    }

    // Check if answered (excluding NON_VERIFICATO / blank states)
    const anySez7Answered = row.sez7Codes.some((cod) => !isUnverifiedState(d.sez7Answers[cod]?.risposta));
    const anyFrAnswered = row.frCodes.some((code) => !isUnverifiedState(d.frAnswers[code]?.risposta));

    if (!anySez7Answered && !anyFrAnswered) {
      return {
        status: 'NON_COMPILATO',
        message: 'Dati di rilievo e fattori FR non ancora verificati.'
      };
    }

    return {
      status: 'OK',
      message: 'Coerenza tra rilievi di campo, misure e fattori di rischio.'
    };
  }

  printReport(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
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
  readonly uncompiledFilter = signal<'all' | UncompiledCategory>('all');

  readonly filteredUncompiledFields = computed<UncompiledFieldItem[]>(() => {
    const all = this.vracuService.uncompiledFields();
    const filter = this.uncompiledFilter();
    if (filter === 'all') return all;
    return all.filter((item) => item.category === filter);
  });

  readonly stepsConfig = [
    { step: 1, title: 'Struttura e GIDI', sections: ['sec-0', 'sec-1', 'sec-2'], icon: 'domain' },
    { step: 2, title: 'Impianti e Rilievi', sections: ['sec-3', 'sec-7'], icon: 'precision_manufacturing' },
    { step: 3, title: 'Fattori di Rischio', sections: ['sec-5', 'sec-6'], icon: 'rule' },
    { step: 4, title: 'Misure e Analisi', sections: ['sec-4', 'sec-8', 'sec-campionamento', 'sec-tmv', 'sec-9'], icon: 'straighten' },
    { step: 5, title: 'Matrice e DVR Finale', sections: ['sec-10', 'sec-azioni', 'sec-11', 'sec-diag'], icon: 'verified' }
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
    evidenzaChiusura: new FormControl('Verbale di intervento e verifica chiusura', { nonNullable: true })
  });

  readonly filteredCatalogActions = computed<CorrectiveActionCatalogItem[]>(() => {
    const filter = this.correctiveFilterCategory();
    const query = this.correctiveSearchQuery().trim().toLowerCase();
    const selectedIds = new Set(
      (this.vracuService.data().selectedCorrectiveActions || []).map((a) => a.catalogId || a.id)
    );
    const recommendedIds = new Set(this.vracuService.recommendedActionIds());

    return this.correctiveActionsCatalog.filter((item) => {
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
      evidenzaChiusura: 'Verbale di intervento e verifica chiusura'
    });
    this.isCustomActionFormOpen.set(false);
  }

  getStepForSection(sectionId: string): number {
    const found = this.stepsConfig.find((s) => s.sections.includes(sectionId));
    return found ? found.step : 1;
  }

  getNavSectionInfo(sectionId: string): { id: string; label: string; icon: string } {
    return this.navSections.find((n) => n.id === sectionId) || { id: sectionId, label: sectionId, icon: 'article' };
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
    this.isMobileNavOpen.update((v) => !v);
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
    if (sectionId === 'sec-3') {
      return !isUnverifiedState(d.coolingTowers.presente) && !isUnverifiedState(d.aeraulic.presente)
        ? 'complete'
        : 'in_progress';
    }
    if (sectionId === 'sec-5') {
      const answered = Object.values(d.frAnswers || {}).filter((a) => !isUnverifiedState(a?.risposta)).length;
      return answered > 10 ? 'complete' : 'in_progress';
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
      return this.vracuService.samplingPlan().scostamentoMinimo >= 0 ? 'complete' : 'in_progress';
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
    if (sectionId === 'sec-azioni') {
      return (d.selectedCorrectiveActions?.length ?? 0) > 0 ? 'complete' : 'in_progress';
    }
    if (sectionId === 'sec-diag') {
      return this.vracuService.errorCount() === 0 ? 'complete' : 'error';
    }
    return 'complete';
  }
}

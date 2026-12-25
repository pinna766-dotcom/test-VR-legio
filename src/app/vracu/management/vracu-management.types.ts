import {
  CorrectiveActionPriority,
  IstisanRiskLevel,
  PriorityClass,
  RiskLevel
} from '../vracu.types';

/**
 * Separazione a 3 livelli:
 * 1. ClientEntity (Anagrafica Cliente / Committente)
 * 2. FacilityPlantEntity (Singola Struttura / Impianto del Cliente)
 * 3. SurveyIndexItem (Riferimento al singolo Sopralluogo, senza duplicare VracuChecklistData)
 */

export interface ClientMetadataOverride {
  clientId: string;
  ragioneSociale?: string;
  cfPiva?: string;
  referente?: string;
  emailPec?: string;
  recapito?: string;
  indirizzoSedeLegale?: string;
  note?: string;
  updatedAt: string;
}

export interface ClientEntity {
  clientId: string;
  ragioneSociale: string;
  cfPiva: string;
  referente: string;
  emailPec: string;
  recapito: string;
  indirizzoSedeLegale: string;
  note: string;
  facilityIds: string[];
  surveyIds: string[];
  latestSurveyDate: string;
  openNonConformitiesCount: number;
  openCorrectiveActionsCount: number;
  overdueDeadlinesCount: number;
}

export interface FacilityMetadataOverride {
  facilityId: string;
  clientId?: string;
  denominazione?: string;
  indirizzo?: string;
  gidiReferente?: string;
  frequenzaCampionamentoMesi?: number | null;
  prossimoRiesameDvr?: string;
  noteImpianto?: string;
  updatedAt: string;
}

export interface FacilityPlantEntity {
  facilityId: string;
  clientId: string;
  clientName: string;
  denominazione: string;
  indirizzo: string;
  indirizziSopralluoghi: string[];
  tipologia: string;
  classePriorita: PriorityClass;
  classePrioritaLabel: string;
  gidiReferente: string;
  impiantiAttivi: string[];
  frequenzaMonitoraggioTesto: string;
  frequenzaCampionamentoMesi: number | null;
  prossimoRiesameDvr: string;
  noteImpianto: string;
  surveyIds: string[];
  latestSurveyId: string;
  latestSurveyDate: string;
  latestIstisanLevel: IstisanRiskLevel;
  latestAfLevel: RiskLevel;
  latestAcLevel: RiskLevel;
  openNonConformitiesCount: number;
  openCorrectiveActionsCount: number;
}

export interface SurveyIndexItem {
  surveyId: string;
  clientId: string;
  clientName: string;
  facilityId: string;
  facilityName: string;
  indirizzo: string;
  indirizzoSopralluogo: string;
  dataSopralluogo: string;
  tecnico: string;
  lastSavedTimestamp: string;
  classePriorita: PriorityClass;
  classePrioritaLabel: string;
  afLevel: RiskLevel;
  afLevelLabel: string;
  afNoCount: number;
  acLevel: RiskLevel;
  acLevelLabel: string;
  acNoCount: number;
  tcLevel: RiskLevel;
  iaLevel: RiskLevel;
  altriLevel: RiskLevel;
  istisanLevel: IstisanRiskLevel;
  istisanLabel: string;
  istisanScore: number | null;
  istisanIncomplete: boolean;
  tempTotalCount: number;
  tempOutOfRangeCount: number;
  recircOutOfRangeCount: number;
  deadLegsCount: number;
  tmvRiskLevel: string;
  tmvCriticalDevices: number;
  legionellaSamplesCount: number;
  legionellaPositivesCount: number;
  legionellaMaxUfcL: number | null;
  leadSamplesCount: number;
  leadExceedancesCount: number;
  ncCount: number;
  correctiveActionsCount: number;
  diagnosticErrorsCount: number;
  diagnosticWarningsCount: number;
  samplingMinPlanned: number;
  samplingTotalPlanned: number;
  samplingExecuted: number;
  samplingFrequencyLabel: string;
  isCurrentActive: boolean;
}

export type NonConformitySource =
  | 'FR_ALLEGATO_12'
  | 'RILIEVI_SEZ_7'
  | 'TEMPERATURE_SEZ_8_1'
  | 'FILTRI_TRATTAMENTI_SEZ_8_3'
  | 'CINETICA_DISINFEZIONE_SEZ_8_4'
  | 'RICIRCOLO_SEZ_8_6'
  | 'RAMI_MORTI_SEZ_8_5'
  | 'TMV_SEZ_8_TER'
  | 'ANALITICA_LEGIONELLA'
  | 'ANALITICA_PIOMBO'
  | 'REQUISITI_DOCUMENTALI_SEZ_2'
  | 'RISCHIO_ISTISAN_SEZ_6'
  | 'ALTRI_RILIEVI';

/** La stessa gravità della scheda e della relazione. */
export type NonConformitySeverity = 'ALTA' | 'MEDIA' | 'BASSA';
export type NonConformityStatus = 'aperta' | 'in_gestione' | 'chiusa';

export interface NonConformityProgressNote {
  id: string;
  timestamp: string; // ISO-8601
  author: string;
  text: string;
  statusAtNote: NonConformityStatus;
}

export interface NonConformityOverlay {
  ncKey: string;
  status: NonConformityStatus;
  assignedTo?: string;
  targetDate?: string;
  closedAt?: string;
  resolutionNote?: string;
  prescribedAction?: string;
  progressNotes?: NonConformityProgressNote[];
  updatedAt: string;
}

/** Intervento della scheda da attuare: si compila nella scheda, il registro lo legge soltanto. */
export interface RegisterIntervention {
  id: string;
  title: string;
  responsabile: string;
  scadenza: string;
  evidenzaChiusura: string;
  mitigante: boolean;
}

/** Rilievo di una criticità, con lo stato di attuazione. Le voci con la stessa `cardKey` formano una scheda. */
export interface NonConformityRecord {
  /** Criticità della relazione a cui appartiene il rilievo. */
  findingKey: string;
  cardKey: string;
  /** C1, C2… come nel § 8.4. Vuoto se il rilievo non è più una criticità. */
  cardId: string;
  cardTitle: string;
  interventi: RegisterIntervention[];
  /** Il rilievo è stato corretto: resta solo perché il registro contiene già note o una chiusura. */
  superato: boolean;
  relazioneEmessa: boolean;
  ncKey: string;
  surveyId: string;
  surveyDate: string;
  clientId: string;
  clientName: string;
  facilityId: string;
  facilityName: string;
  source: NonConformitySource;
  sourceLabel: string;
  sourceSectionId: string;
  sourceTargetId?: string;
  code: string;
  title: string;
  detail: string;
  severity: NonConformitySeverity;
  status: NonConformityStatus;
  assignedTo: string;
  targetDate: string;
  closedAt: string;
  resolutionNote: string;
  suggestedAction: string;
  prescribedAction?: string;
  progressNotes: NonConformityProgressNote[];
  normativeOrTechnicalBasis: string;
}

export type CorrectiveActionTrackingStatus =
  | 'da_avviare'
  | 'in_corso'
  | 'da_verificare'
  | 'verificata_chiusa'
  | 'annullata';

export interface CorrectiveActionOverlay {
  actionKey: string;
  status: CorrectiveActionTrackingStatus;
  dueDateIso?: string;
  responsabileOverride?: string;
  completedDateIso?: string;
  verificationNote?: string;
  verifiedPrescription?: string;
  updatedAt: string;
}

export interface CorrectiveActionRegisterItem {
  actionKey: string;
  sourceType: 'PIANO_AZIONI_CORRETTIVE' | 'NODO_ISTISAN_3_STADI';
  sourceActionId: string;
  surveyId: string;
  surveyDate: string;
  clientId: string;
  clientName: string;
  facilityId: string;
  facilityName: string;
  title: string;
  description: string;
  priorita: CorrectiveActionPriority;
  responsabile: string;
  scadenzaOriginale: string;
  dueDateIso: string;
  evidenzaChiusura: string;
  status: CorrectiveActionTrackingStatus;
  completedDateIso: string;
  verificationNote: string;
  prescriptionChanged: boolean;
  isOverdue: boolean;
  daysRemaining: number | null;
}

export type DeadlineUrgency = 'scaduta' | 'in_scadenza' | 'programmata' | 'completata' | 'da_definire';

export type DeadlineCategory =
  | 'AZIONE_CORRETTIVA'
  | 'CAMPIONAMENTO'
  | 'RIESAME_DVR'
  | 'MANUTENZIONE_SERBATOI'
  | 'DISINFEZIONE_BOLLITORI'
  | 'VERIFICA_TMV'
  | 'CONTROLLO_TEMPERATURE';

export interface DeadlineMonitorItem {
  id: string;
  category: DeadlineCategory;
  categoryLabel: string;
  clientId: string;
  clientName: string;
  facilityId: string;
  facilityName: string;
  surveyId?: string;
  title: string;
  description: string;
  dueDateIso: string;
  urgency: DeadlineUrgency;
  daysRemaining: number | null;
  basisType: 'OBBLIGO_NORMATIVO' | 'RACCOMANDAZIONE_TECNICA' | 'SCELTA_PROFESSIONALE';
  basisReference: string;
}

export interface PeriodicVerificationCalendarGroup {
  monthKey: string; // YYYY-MM o 'DA_PIANIFICARE'
  monthLabel: string;
  items: DeadlineMonitorItem[];
}

export type SamplingReminderStatus = 'scaduto' | 'in_scadenza' | 'programmato' | 'da_pianificare';

export interface SamplingReminderItem {
  facilityId: string;
  clientId: string;
  clientName: string;
  facilityName: string;
  classePrioritaLabel: string;
  latestSurveyId: string;
  lastSamplingDateIso: string;
  lastSamplingSourceLabel: string;
  intervalMonths: number | null;
  intervalLabel: string;
  intervalBasis: string;
  nextDueDateIso: string;
  daysRemaining: number | null;
  status: SamplingReminderStatus;
  plannedMinimumPoints: number;
  plannedTotalPoints: number;
  lastExecutedSamples: number;
  lastPositivesCount: number;
}

export interface AnalyticalHistoryRow {
  rowKey: string;
  surveyId: string;
  sampleDate: string;
  clientId: string;
  clientName: string;
  facilityId: string;
  facilityName: string;
  parameterGroup: 'LEGIONELLA' | 'PIOMBO';
  parameterLabel: string;
  puntoPrelievo: string;
  circuito: string;
  tempPrelievo: string;
  valoreRilevato: string;
  valoreNumerico: number | null;
  limiteRiferimento: string;
  esitoConformita: 'conforme' | 'superamento' | 'in_attesa' | 'verifica_manuale' | '';
  laboratorio: string;
  impiantoAssociato: string;
}

export type MaintenanceInterventionType =
  | 'pulizia_serbatoi'
  | 'disinfezione_bollitori'
  | 'manutenzione_tmv'
  | 'flussaggio'
  | 'addolcitore_filtri'
  | 'sanificazione_rete'
  | 'torri_uta'
  | 'controllo_temperature'
  | 'altro';

export type MaintenanceStatus = 'eseguita' | 'programmata' | 'non_conforme';

export interface MaintenanceLogEntry {
  id: string;
  clientId: string;
  clientName: string;
  facilityId: string;
  facilityName: string;
  surveyId?: string;
  dataIntervento: string;
  tipo: MaintenanceInterventionType;
  tipoLabel: string;
  descrizione: string;
  esecutore: string;
  esito: MaintenanceStatus;
  prossimaScadenza: string;
  riferimentoVerbale: string;
  note: string;
  source: 'REGISTRO_MANUALE' | 'RILEVATO_DA_SOPRALLUOGO';
  createdAt: string;
}

export type DvrRevisionStatus = 'bozza' | 'in_verifica' | 'emesso' | 'superato';

export interface DvrRevisionRecord {
  id: string;
  clientId: string;
  clientName: string;
  facilityId: string;
  facilityName: string;
  surveyId: string;
  revisionCode: string; // e.g., "Rev. 00", "Rev. 01"
  dataEmissione: string;
  redattore: string;
  approvatoreGidi: string;
  motivoRevisione: string;
  stato: DvrRevisionStatus;
  dataProssimoRiesame: string;
  istisanLevelSnapshot: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface SurveyComparisonDelta {
  olderSurvey: SurveyIndexItem;
  newerSurvey: SurveyIndexItem;
  daysBetween: number | null;
  deltaFrAfNo: number;
  deltaFrAcNo: number;
  deltaIstisanScore: number | null;
  istisanTrend: 'MIGLIORATO' | 'STABILE' | 'PEGGIORATO' | 'NON_CONFRONTABILE';
  deltaTempOutOfRange: number;
  deltaRecircOutOfRange: number;
  deltaDeadLegs: number;
  deltaTmvCriticalDevices: number;
  deltaLegionellaPositives: number;
  deltaLegionellaMaxUfcL: number | null;
  deltaLeadExceedances: number;
  deltaNcCount: number;
  deltaCorrectiveActions: number;
  resolvedFrCodes: string[];
  newFrCodes: string[];
  persistentFrCodes: string[];
  resolvedNcSummaries: string[];
  newNcSummaries: string[];
  summaryNotes: string[];
}

export interface ClientSummaryReport {
  generatedAt: string;
  client: ClientEntity;
  facilities: FacilityPlantEntity[];
  surveys: SurveyIndexItem[];
  openNonConformities: NonConformityRecord[];
  openCorrectiveActions: CorrectiveActionRegisterItem[];
  upcomingDeadlines: DeadlineMonitorItem[];
  samplingReminders: SamplingReminderItem[];
  recentAnalyticalRows: AnalyticalHistoryRow[];
  recentMaintenanceEntries: MaintenanceLogEntry[];
  latestDvrRevisions: DvrRevisionRecord[];
  kpis: {
    totalFacilities: number;
    totalSurveys: number;
    openNcCount: number;
    criticalNcCount: number;
    openActionsCount: number;
    overdueActionsCount: number;
    overdueDeadlinesCount: number;
    legionellaSamplesTotal: number;
    legionellaPositivesTotal: number;
    leadSamplesTotal: number;
    leadExceedancesTotal: number;
    activeDvrIssuedCount: number;
  };
}

export type ManagementAuditCategory =
  | 'SOPRALLUOGO'
  | 'CLIENTE'
  | 'IMPIANTO'
  | 'NON_CONFORMITA'
  | 'AZIONE_CORRETTIVA'
  | 'MANUTENZIONE'
  | 'REVISIONE_DVR'
  | 'ESPORTAZIONE';

export interface ManagementAuditEntry {
  id: string;
  timestamp: string;
  category: ManagementAuditCategory;
  action: string;
  summary: string;
  actor: string;
  clientId?: string;
  facilityId?: string;
  surveyId?: string;
}

export interface ManagementDashboardMetrics {
  totalClients: number;
  totalFacilities: number;
  totalSurveys: number;
  openNonConformities: number;
  criticalNonConformities: number;
  openCorrectiveActions: number;
  overdueCorrectiveActions: number;
  overdueDeadlines: number;
  dueSoonDeadlines: number;
  overdueSamplingReminders: number;
  dueSoonSamplingReminders: number;
  analyticalPositivesTotal: number;
  analyticalSamplesTotal: number;
  issuedDvrCount: number;
  maintenanceEntriesCount: number;
  surveysByIstisanLevel: Record<IstisanRiskLevel, number>;
}

/**
 * Store leggero persistito in localStorage ('vracu_management_store_v1').
 * NON duplica mai i payload VracuChecklistData, ma conserva solo metadati gestionali,
 * stati di chiusura, manutenzioni manuali, revisioni DVR e cronologia audit.
 */
export interface ManagementOverlayStore {
  version: 1;
  clientOverrides: Record<string, ClientMetadataOverride>;
  facilityOverrides: Record<string, FacilityMetadataOverride>;
  nonConformityOverlays: Record<string, NonConformityOverlay>;
  correctiveActionOverlays: Record<string, CorrectiveActionOverlay>;
  maintenanceEntries: MaintenanceLogEntry[];
  dvrRevisions: DvrRevisionRecord[];
  auditLog: ManagementAuditEntry[];
}

export type ArchiveDeletionMode = 'single' | 'multiple' | 'clear_all';

export interface ArchiveDeletionImpact {
  mode: ArchiveDeletionMode;
  targetSurveyIds: string[];
  targetSurveyLabels: { id: string; title: string; date: string; clientName: string }[];
  surveysCount: number;
  affectsActiveSurvey: boolean;
  remainingSurveysCount: number;
  ncOverlaysCount: number;
  ncProgressNotesCount: number;
  correctiveActionOverlaysCount: number;
  dvrRevisionsCount: number;
  orphanedMaintenanceCount: number;
  orphanedFacilitiesCount: number;
  orphanedClientsCount: number;
  snapshotsCount: number;
}

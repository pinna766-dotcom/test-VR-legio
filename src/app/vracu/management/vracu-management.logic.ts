import { reviewFrequency } from '../vracu.frequencies';
import { readMeasure } from '../vracu.measure';
import { alertLimit, controlPointKind, outOfAlert, returnOutOfAlert, rowOutOfAlert } from '../vracu.readings';
import { criticalityCards, findingTitle } from '../vracu.cards';
import { registerKey, reviewFindings, sameFinding } from '../vracu.findings';
import { withConfirmedPrescriptions } from '../vracu-report-actions';
import { correctiveActionForCheck } from './non-conformity-actions';
import {
  AlertThresholdsPreferences,
  FindingSeverity,
  IstisanRiskLevel,
  PlantPresenceFourState,
  VracuChecklistData,
  VracuSnapshot
} from '../vracu.types';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from '../vracu.constants';
import {
  calculateIstisanRisk,
  calculateLeadAssessment,
  calculatePlantRisk,
  calculateSamplingPointsPlan,
  evaluateAnalyticalResultsForSurvey,
  evaluateSampleConformity,
  evaluateStructurePriorityClassification,
  evaluateTmvMaintenance,
  getDefaultLegionellaLimit,
  resolveLeadNormativeCriterion,
  validateSurveyState
} from '../vracu.logic';
import {
  AnalyticalHistoryRow,
  ArchiveDeletionImpact,
  ArchiveDeletionMode,
  ClientEntity,
  ClientMetadataOverride,
  ClientSummaryReport,
  CorrectiveActionOverlay,
  CorrectiveActionRegisterItem,
  CorrectiveActionTrackingStatus,
  DeadlineMonitorItem,
  DeadlineUrgency,
  DvrRevisionRecord,
  FacilityMetadataOverride,
  FacilityPlantEntity,
  MaintenanceInterventionType,
  MaintenanceLogEntry,
  ManagementAuditCategory,
  ManagementAuditEntry,
  ManagementDashboardMetrics,
  ManagementOverlayStore,
  NonConformityOverlay,
  NonConformityProgressNote,
  NonConformityRecord,
  NonConformitySeverity,
  NonConformityStatus,
  PeriodicVerificationCalendarGroup,
  SamplingReminderItem,
  SamplingReminderStatus,
  SurveyComparisonDelta,
  SurveyIndexItem
} from './vracu-management.types';

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceInterventionType, string> = {
  pulizia_serbatoi: 'Pulizia e disinfezione serbatoi AFS',
  disinfezione_bollitori: 'Pulizia / disinfezione bollitori ACS',
  manutenzione_tmv: 'Taratura, fail-safe e filtri TMV / miscelatori',
  flussaggio: 'Flussaggio periodico terminali / rami a basso utilizzo',
  addolcitore_filtri: 'Manutenzione filtri, addolcitore e dosaggio',
  sanificazione_rete: 'Bonifica / shock termico o chimico rete idrica',
  torri_uta: 'Manutenzione torri evaporative / UTA',
  controllo_temperature: 'Verifica periodica temperature ACS / AFS / ricircolo',
  altro: 'Altro intervento manutentivo / gestionale'
};

export function createEmptyManagementStore(): ManagementOverlayStore {
  return {
    version: 1,
    clientOverrides: {},
    facilityOverrides: {},
    nonConformityOverlays: {},
    correctiveActionOverlays: {},
    maintenanceEntries: [],
    dvrRevisions: [],
    auditLog: []
  };
}

export function sanitizeManagementStore(raw: unknown): ManagementOverlayStore {
  const base = createEmptyManagementStore();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<ManagementOverlayStore>;
  return {
    version: 1,
    clientOverrides:
      obj.clientOverrides && typeof obj.clientOverrides === 'object' ? { ...obj.clientOverrides } : {},
    facilityOverrides:
      obj.facilityOverrides && typeof obj.facilityOverrides === 'object' ? { ...obj.facilityOverrides } : {},
    nonConformityOverlays: (() => {
      const sanitized: Record<string, NonConformityOverlay> = {};
      if (obj.nonConformityOverlays && typeof obj.nonConformityOverlays === 'object') {
        for (const [k, ov] of Object.entries(obj.nonConformityOverlays)) {
          if (!ov || typeof ov !== 'object') continue;
          const rawNotes = Array.isArray(ov.progressNotes) ? ov.progressNotes : [];
          const cleanNotes: NonConformityProgressNote[] = rawNotes
            .filter((n): n is NonConformityProgressNote => !!n && typeof n === 'object' && typeof n.text === 'string' && n.text.trim().length > 0)
            .map((n) => ({
              id: typeof n.id === 'string' && n.id ? n.id : `ncn_${Math.random().toString(36).substring(2, 8)}`,
              timestamp: typeof n.timestamp === 'string' && n.timestamp ? n.timestamp : new Date().toISOString(),
              author: typeof n.author === 'string' && n.author.trim() ? n.author.trim() : 'Tecnico VRACU',
              text: n.text.trim(),
              statusAtNote:
                n.statusAtNote === 'aperta' || n.statusAtNote === 'in_gestione' || n.statusAtNote === 'chiusa'
                  ? n.statusAtNote
                  : ov.status || 'aperta'
            }));
          sanitized[k] = {
            ...ov,
            ncKey: ov.ncKey || k,
            status:
              ov.status === 'aperta' || ov.status === 'in_gestione' || ov.status === 'chiusa'
                ? ov.status
                : 'aperta',
            prescribedAction: typeof ov.prescribedAction === 'string' ? ov.prescribedAction.trim() || undefined : undefined,
            progressNotes: cleanNotes,
            updatedAt: typeof ov.updatedAt === 'string' && ov.updatedAt ? ov.updatedAt : new Date().toISOString()
          };
        }
      }
      return sanitized;
    })(),
    correctiveActionOverlays:
      obj.correctiveActionOverlays && typeof obj.correctiveActionOverlays === 'object'
        ? { ...obj.correctiveActionOverlays }
        : {},
    maintenanceEntries: Array.isArray(obj.maintenanceEntries) ? [...obj.maintenanceEntries] : [],
    dvrRevisions: Array.isArray(obj.dvrRevisions) ? [...obj.dvrRevisions] : [],
    auditLog: Array.isArray(obj.auditLog) ? [...obj.auditLog] : []
  };
}

/**
 * Aggiunge in modo deterministico una nota di avanzamento cronologica a una specifica Non Conformità,
 * aggiornando facoltativamente anche lo stato operativo della voce.
 */
export function appendNonConformityProgressNoteToStore(
  store: ManagementOverlayStore,
  input: {
    ncKey: string;
    text: string;
    author: string;
    nextStatus?: NonConformityStatus;
    timestampIso?: string;
    noteId?: string;
  }
): { store: ManagementOverlayStore; note: NonConformityProgressNote } | null {
  const cleanText = (input.text || '').trim();
  if (!input.ncKey || !cleanText) return null;

  const existing = store.nonConformityOverlays[input.ncKey];
  const nowIso = input.timestampIso || new Date().toISOString();
  const effectiveStatus: NonConformityStatus = input.nextStatus || existing?.status || 'aperta';
  const note: NonConformityProgressNote = {
    id: input.noteId || `ncn_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: nowIso,
    author: (input.author || '').trim() || 'Tecnico / Operatore VRACU',
    text: cleanText,
    statusAtNote: effectiveStatus
  };

  const closedAt =
    effectiveStatus === 'chiusa'
      ? existing?.closedAt || nowIso.slice(0, 10)
      : '';

  const updatedOverlay: NonConformityOverlay = {
    ...existing,
    ncKey: input.ncKey,
    status: effectiveStatus,
    closedAt,
    progressNotes: [note, ...(existing?.progressNotes || [])],
    updatedAt: nowIso
  };

  return {
    note,
    store: {
      ...store,
      nonConformityOverlays: {
        ...store.nonConformityOverlays,
        [input.ncKey]: updatedOverlay
      }
    }
  };
}

/**
 * Rimuove una specifica nota di avanzamento da una Non Conformità mantenendo invariati stato e altri metadati.
 */
export function removeNonConformityProgressNoteFromStore(
  store: ManagementOverlayStore,
  ncKey: string,
  noteId: string,
  timestampIso?: string
): ManagementOverlayStore {
  const existing = store.nonConformityOverlays[ncKey];
  if (!existing || !Array.isArray(existing.progressNotes)) return store;
  const filtered = existing.progressNotes.filter((n) => n.id !== noteId);
  if (filtered.length === existing.progressNotes.length) return store;
  return {
    ...store,
    nonConformityOverlays: {
      ...store.nonConformityOverlays,
      [ncKey]: {
        ...existing,
        progressNotes: filtered,
        updatedAt: timestampIso || new Date().toISOString()
      }
    }
  };
}

export function normalizeSlug(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function deriveClientId(survey: VracuChecklistData): string {
  const rawName = (survey.general?.committente || '').trim();
  const rawCf = (survey.general?.gidi?.cfPiva || '').trim();
  const fallbackName = (survey.general?.denominazione || '').trim();
  const key = normalizeSlug(rawName) || normalizeSlug(rawCf) || normalizeSlug(fallbackName) || 'cliente-non-definito';
  return `cli_${key}`;
}

export function deriveFacilityId(survey: VracuChecklistData, clientId?: string): string {
  const cid = clientId || deriveClientId(survey);
  const rawDenom = (survey.general?.denominazione || '').trim();
  const key = normalizeSlug(rawDenom) || normalizeSlug(survey.surveyId || '') || 'struttura-non-definita';
  return `fac_${cid.replace(/^cli_/, '')}__${key}`;
}

export function parseNumericMeasurement(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const compact = String(raw).replace(/\s+/g, '').replace(/^(<=|>=|<|>|≤|≥)/, '');
  const cleaned = (/^0\.\d/.test(compact) ? compact : compact.replace(/\.(?=\d{3}(?:\D|$))/g, ''))
    .replace(',', '.');
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const val = Number(match[0]);
  return Number.isFinite(val) ? val : null;
}

export function parseIsoDate(raw: string | undefined | null): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const itMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (itMatch) {
    const d = new Date(Number(itMatch[3]), Number(itMatch[2]) - 1, Number(itMatch[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseDateIso: string, days: number): string {
  const base = parseIsoDate(baseDateIso);
  if (!base) return '';
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return formatIsoDate(next);
}

export function addMonthsIso(baseDateIso: string, months: number): string {
  const base = parseIsoDate(baseDateIso);
  if (!base) return '';
  const next = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  return formatIsoDate(next);
}

export function diffDaysBetweenIso(fromIso: string, toIso: string): number | null {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  if (!a || !b) return null;
  const msPerDay = 24 * 60 * 60 * 1000;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / msPerDay);
}

/**
 * Converte espressioni di scadenza testuali (es. "Entro 30 giorni", "Entro 48 ore", "2026-09-15")
 * in data ISO deterministica rispetto alla data del sopralluogo.
 */
export function resolveDeadlineIsoFromText(scadenzaText: string, surveyDateIso: string): string {
  const text = (scadenzaText || '').trim();
  if (!text) return '';
  const direct = parseIsoDate(text);
  if (direct) return formatIsoDate(direct);

  const lower = text.toLowerCase();
  if (!parseIsoDate(surveyDateIso)) return '';

  if (lower.includes('immediat') || lower.includes('24/48') || lower.includes('48 ore') || lower.includes('24 ore')) {
    return addDaysIso(surveyDateIso, 2);
  }
  const daysMatch = lower.match(/(\d+)\s*(?:gg|giorn)/);
  if (daysMatch) {
    return addDaysIso(surveyDateIso, Number(daysMatch[1]));
  }
  const weeksMatch = lower.match(/(\d+)\s*settiman/);
  if (weeksMatch) {
    return addDaysIso(surveyDateIso, Number(weeksMatch[1]) * 7);
  }
  const monthsMatch = lower.match(/(\d+)\s*mes/);
  if (monthsMatch) {
    return addMonthsIso(surveyDateIso, Number(monthsMatch[1]));
  }
  if (lower.includes('trimestral') || lower.includes('3 mesi')) {
    return addMonthsIso(surveyDateIso, 3);
  }
  if (lower.includes('semestral') || lower.includes('6 mesi')) {
    return addMonthsIso(surveyDateIso, 6);
  }
  if (lower.includes('annual') || lower.includes('12 mesi')) {
    return addMonthsIso(surveyDateIso, 12);
  }
  return '';
}

export function classifyUrgency(
  dueDateIso: string,
  referenceDateIso: string,
  isCompleted = false,
  dueSoonWindowDays = 30
): { urgency: DeadlineUrgency; daysRemaining: number | null } {
  if (isCompleted) {
    return { urgency: 'completata', daysRemaining: null };
  }
  if (!dueDateIso) {
    return { urgency: 'da_definire', daysRemaining: null };
  }
  const days = diffDaysBetweenIso(referenceDateIso, dueDateIso);
  if (days === null) {
    return { urgency: 'da_definire', daysRemaining: null };
  }
  if (days < 0) {
    return { urgency: 'scaduta', daysRemaining: days };
  }
  if (days <= dueSoonWindowDays) {
    return { urgency: 'in_scadenza', daysRemaining: days };
  }
  return { urgency: 'programmata', daysRemaining: days };
}

function resolveOtherPlantsPresence(survey: VracuChecklistData): PlantPresenceFourState {
  const p = survey.otherPlantsPresence;
  if (!p) return 'non_verificato';
  const states = [p.riuniti, p.piscine, p.vasche, p.irrigazione, p.fontane];
  if (states.includes('presente')) return 'presente';
  if (states.some((s) => !s || s === 'non_verificato')) return 'non_verificato';
  if (states.includes('na')) return 'na';
  return 'assente';
}

function listActivePlants(survey: VracuChecklistData): string[] {
  const plants: string[] = ['AFS', 'ACS'];
  if (survey.hotWater?.reteRicircoloPresente === 'SI') {
    plants.push('Ricircolo ACS');
  }
  if (survey.coolingTowers?.presente === 'SI') {
    plants.push('Torri evaporative');
  }
  if (survey.aeraulic?.presente === 'SI') {
    plants.push('UTA / Aeraulici');
  }
  const op = survey.otherPlantsPresence;
  if (op?.riuniti === 'presente') plants.push('Riuniti odontoiatrici');
  if (op?.piscine === 'presente') plants.push('Piscine');
  if (op?.vasche === 'presente') plants.push('Vasche idromassaggio');
  if (op?.irrigazione === 'presente') plants.push('Irrigazione');
  if (op?.fontane === 'presente') plants.push('Fontane');
  if (survey.tmvAudit?.presente === 'SI') plants.push('Valvole TMV / Miscelatori');
  return plants;
}

/**
 * Deduplica l'elenco dei sopralluoghi per surveyId (senza duplicare payload).
 */
export function deduplicateSurveys(surveys: VracuChecklistData[]): VracuChecklistData[] {
  const map = new Map<string, VracuChecklistData>();
  for (const s of surveys) {
    if (!s || !s.general) continue;
    const id = s.surveyId || `survey-anon-${map.size + 1}`;
    const existing = map.get(id);
    if (!existing) {
      map.set(id, s);
    } else {
      const prevTs = existing.lastSavedTimestamp || '';
      const nextTs = s.lastSavedTimestamp || '';
      if (nextTs >= prevTs) {
        map.set(id, s);
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Estrae il registro dell'attuazione direttamente dai sopralluoghi esistenti: i rilievi delle criticità della relazione,
 * applicando solo lo stato/nota di chiusura dallo store leggero senza duplicazioni.
 */
export function extractNonConformitiesRegister(
  surveys: VracuChecklistData[],
  store: ManagementOverlayStore,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): NonConformityRecord[] {
  const uniqueSurveys = deduplicateSurveys(surveys);
  const records: NonConformityRecord[] = [];
  const frLabelMap = new Map<string, { plantTitle: string; label: string }>();
  for (const section of VRACU_SCHEMA.section5) {
    for (const f of section.factors) {
      frLabelMap.set(f.code, { plantTitle: section.title, label: f.label });
    }
  }
  const sez7DefMap = new Map(VRACU_SCHEMA.section7.map((item) => [item.cod, item]));
  const tmvChecklistMap = new Map(VRACU_SCHEMA.tmvChecklist.map((item) => [item.id, item]));

  for (const survey of uniqueSurveys) {
    const surveyId = survey.surveyId || 'survey-unknown';
    const clientId = deriveClientId(survey);
    const facilityId = deriveFacilityId(survey, clientId);
    const clientOverride = store.clientOverrides[clientId];
    const facilityOverride = store.facilityOverrides[facilityId];
    const clientName =
      clientOverride?.ragioneSociale || survey.general?.committente || 'Committente non specificato';
    const facilityName =
      facilityOverride?.denominazione || survey.general?.denominazione || 'Struttura senza nome';
    const surveyDate = survey.general?.dataSopralluogo || '';
    const defaultOwner =
      facilityOverride?.gidiReferente ||
      survey.general?.gidi?.denominazioneReferente ||
      survey.general?.referente ||
      'GIDI / Gestore';

    const firstRecord = records.length;
    const pushNc = (input: {
      code: string;
      source: NonConformityRecord['source'];
      sourceLabel: string;
      sourceSectionId: string;
      sourceTargetId?: string;
      title: string;
      detail: string;
      severity: NonConformitySeverity;
      normativeOrTechnicalBasis: string;
      suggestedAction: string;
    }) => {
      const ncKey = `${surveyId}::${input.source}::${normalizeSlug(input.code)}`;
      const ov = store.nonConformityOverlays[ncKey];
      const progressNotes = Array.isArray(ov?.progressNotes)
        ? [...ov.progressNotes].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
        : [];
      records.push({
        ncKey,
        findingKey: registerKey(input.code),
        cardKey: ncKey,
        cardId: '',
        cardTitle: input.title,
        interventi: [],
        superato: false,
        relazioneEmessa: !!survey.issuedRevisions?.length,
        surveyId,
        surveyDate,
        clientId,
        clientName,
        facilityId,
        facilityName,
        source: input.source,
        sourceLabel: input.sourceLabel,
        sourceSectionId: input.sourceSectionId,
        sourceTargetId: input.sourceTargetId,
        code: input.code,
        title: input.title,
        detail: input.detail,
        severity: input.severity,
        status: ov?.status || 'aperta',
        assignedTo: ov?.assignedTo || defaultOwner,
        targetDate: ov?.targetDate || '',
        closedAt: ov?.closedAt || '',
        resolutionNote: ov?.resolutionNote || '',
        progressNotes,
        suggestedAction: input.suggestedAction,
        prescribedAction: ov?.prescribedAction,
        normativeOrTechnicalBasis: input.normativeOrTechnicalBasis
      });
    };

    // 1. Fattori di rischio Allegato 12 con risposta NO (Sez. 5)
    for (const [code, ans] of Object.entries(survey.frAnswers || {})) {
      if (ans?.risposta === 'NO') {
        const meta = frLabelMap.get(code);
        pushNc({
          code,
          suggestedAction: correctiveActionForCheck(code),
          source: 'FR_ALLEGATO_12',
          sourceLabel: 'Fattore di Rischio (All. 12 LG 2015)',
          sourceSectionId: 'sec-5',
          sourceTargetId: `fr-${code}`,
          title: `${code} — ${meta?.label || 'Fattore di rischio non conforme'}`,
          detail: ans.note?.trim() || `Risposta «NO» rilevata in ${meta?.plantTitle || 'Sez. 5'}.`,
          severity: code.startsWith('FR.AC') || code.startsWith('FR.TC') ? 'ALTA' : 'MEDIA',
          normativeOrTechnicalBasis: 'Accordo Stato-Regioni 07/05/2015 — Allegato 12'
        });
      }
    }

    // 2. Rilievi per componente con esito NO (Sez. 7)
    for (const [cod, ans] of Object.entries(survey.sez7Answers || {})) {
      if (ans?.risposta === 'NO') {
        const def = sez7DefMap.get(cod);
        const severity: NonConformitySeverity =
          cod === 'F6'
            ? 'ALTA'
            : cod === 'B5' || cod === 'B6' || cod === 'B8' || cod === 'A11' || cod === 'C8' || cod === 'F1' || cod === 'F2'
            ? 'ALTA'
            : 'MEDIA';
        pushNc({
          code: `SEZ7-${cod}`,
          suggestedAction: correctiveActionForCheck(cod),
          source: 'RILIEVI_SEZ_7',
          sourceLabel: `Rilievi Componente Sez. 7 (${def?.sectionLetter || 'Gen.'})`,
          sourceSectionId: 'sec-7',
          sourceTargetId: `sez7-${cod}`,
          title: `${cod} — ${def?.domanda || 'Verifica componente non conforme'}`,
          detail:
            ans.rilievoStatoDiFatto?.trim() ||
            `Esito «NO» registrato in ${def?.sectionTitle || 'Sezione 7'} (metodo: ${def?.metodo || 'Vista/Doc.'}).`,
          severity,
          normativeOrTechnicalBasis:
            def?.regulatoryTooltip || 'Verifica ispettiva componenti Sez. 7 — LG 2015 / D.Lgs. 18/2023'
        });
      }
    }

    // 3. Anomalie termiche Sez. 8.1
    for (const row of survey.temperatureRows || []) {
      const tAcs = readMeasure(row.tempAcs).value;
      const tAfs = readMeasure(row.tempAfs).value;
      const kind = controlPointKind(survey, row);
      const acsBad = rowOutOfAlert(survey, row, 'ACS', thresholds) === true;
      const afsBad = rowOutOfAlert(survey, row, 'AFS', thresholds) === true;
      const acsLimit = alertLimit({ kind, circuit: 'ACS' }, thresholds);
      if (acsBad || afsBad) {
        const parts: string[] = [];
        if (acsBad) parts.push(`ACS ${row.tempAcs.trim()} °C, soglia ≥ ${acsLimit} °C`);
        if (afsBad) parts.push(`AFS ${row.tempAfs.trim()} °C, soglia ≤ ${thresholds.afsMaxC} °C`);
        pushNc({
          code: `TEMP-${row.id}`,
          suggestedAction: [
            acsBad && correctiveActionForCheck(kind === 'accumulo' ? 'B5' : kind === 'ricircolo' ? 'B8' : 'B6'),
            afsBad && correctiveActionForCheck('FR.AF.5')
          ].filter(Boolean).join(' '),
          source: 'TEMPERATURE_SEZ_8_1',
          sourceLabel: 'Temperature (Sez. 8.1)',
          sourceSectionId: 'sec-8',
          title: `Temperatura fuori soglia: ${row.puntoControllo || 'Punto non specificato'}`,
          detail: parts.join(' · '),
          severity: (acsBad && tAcs !== null && tAcs < acsLimit - 5) || (afsBad && tAfs !== null && tAfs > 25) ? 'ALTA' : 'MEDIA',
          normativeOrTechnicalBasis: 'LG 2015 / Soglie di controllo termico ACS/AFS'
        });
      }
    }

    // 4. Filtri, addolcitori e stazioni di dosaggio non conformi (Sez. 8.3)
    for (const row of survey.filtriRows || []) {
      const needsReplace = row.statoElemento === 'da_sostituire';
      const needsClean = row.statoElemento === 'da_pulire';
      const missingMaint = row.manutenzioneDocumentata === 'NO';
      if (needsReplace || needsClean || missingMaint) {
        const issues: string[] = [];
        if (needsReplace) issues.push('elemento da sostituire');
        if (needsClean) issues.push('elemento da pulire');
        if (missingMaint) issues.push('manutenzione non documentata');
        if (row.deltaP) issues.push(`ΔP ${row.deltaP}`);
        if (row.durezzaValle) issues.push(`durezza valle ${row.durezzaValle}`);
        pushNc({
          code: `FILT-${row.id}`,
          suggestedAction: [
            needsReplace && 'Far sostituire l’elemento secondo le istruzioni del costruttore e verificarne il funzionamento.',
            needsClean && 'Far pulire l’elemento secondo le istruzioni del costruttore e verificarne il funzionamento.',
            missingMaint && 'Integrare il registro con le evidenze di manutenzione o programmare il controllo mancante.'
          ].filter(Boolean).join(' '),
          source: 'FILTRI_TRATTAMENTI_SEZ_8_3',
          sourceLabel: 'Filtri e Trattamento Acqua (Sez. 8.3)',
          sourceSectionId: 'sec-8',
          title: `Criticità trattamento (${row.tipo || 'componente'}): ${row.componenteUbicazione || 'Ubicazione n.d.'}`,
          detail: `${issues.join(' · ')}${row.noteAddolcitore ? ` — ${row.noteAddolcitore}` : ''}`,
          severity: needsReplace ? 'ALTA' : 'MEDIA',
          normativeOrTechnicalBasis: 'LG 2015 / ISTISAN 22/32 — Manutenzione filtri, addolcitori e dosaggio'
        });
      }
    }

    // 5. Inefficacia cinetica disinfezione c*t / pH (Sez. 8.4)
    if (survey.disinfectionKinetics?.condizioneInefficaciaRilevata) {
      const dk = survey.disinfectionKinetics;
      pushNc({
        code: 'DISINF-CT',
        suggestedAction: 'Far verificare da personale qualificato le misure, il funzionamento del dosaggio e la procedura applicata. Registrare l’esito prima di modificare il trattamento.',
        source: 'CINETICA_DISINFEZIONE_SEZ_8_4',
        sourceLabel: 'Cinetica Disinfezione c·t (Sez. 8.4)',
        sourceSectionId: 'sec-8',
        title: `Inefficacia disinfezione rilevata (${dk.agenteDisinfettante || 'biocida'})`,
        detail:
          dk.motivazioneInefficacia ||
          `Residuo ${dk.concentrazioneResiduo} mg/L · pH ${dk.phRilevato} · T ${dk.temperaturaAcqua}°C · c·t ${dk.prodottoCt} mg·min/L`,
        severity: 'ALTA',
        normativeOrTechnicalBasis: 'Valutazione cinetica c·t / pH / HClO attivo (Sez. 8.4)'
      });
    }

    // 6. Ricircolo ACS critico e pompa ferma (Sez. 8.6)
    if (!survey.ricircoloNonPresente) {
      if (survey.hotWater?.reteRicircoloPresente === 'SI' && survey.ricircoloFooter?.pompaRicircolo === 'ferma') {
        pushNc({
          code: 'REC-POMPA-FERMA',
          suggestedAction: 'Far diagnosticare l’arresto della pompa e ripristinare il ricircolo in sicurezza. Documentare il funzionamento e i rilievi alle colonne.',
          source: 'RICIRCOLO_SEZ_8_6',
          sourceLabel: 'Rete Ricircolo ACS (Sez. 8.6)',
          sourceSectionId: 'sec-8',
          title: 'Pompa di ricircolo ACS ferma al momento del sopralluogo',
          detail: 'La rete di ricircolo ACS è presente ma la pompa risulta ferma, con rischio di raffreddamento e stagnazione in colonna.',
          severity: 'ALTA',
          normativeOrTechnicalBasis: 'LG 2015 — Funzionamento continuo della rete di ricircolo ACS (≥ 50 °C)'
        });
      }
      for (const row of survey.ricircoloRows || []) {
        if (returnOutOfAlert(row, thresholds) === true) {
          pushNc({
            code: `REC-${row.id}`,
            suggestedAction: correctiveActionForCheck('B8'),
            source: 'RICIRCOLO_SEZ_8_6',
            sourceLabel: 'Rete Ricircolo ACS (Sez. 8.6)',
            sourceSectionId: 'sec-8',
            title: `Ritorno ricircolo < ${thresholds.acsRicircoloMinC}°C: ${row.colonnaMontante || 'Colonna n.d.'}`,
            detail: `Mandata ${row.tempMandata || 'n.d.'}°C · Ritorno ${row.tempRitorno || 'n.d.'}°C (ΔT ${row.deltaMandataRitorno || 'n.d.'}°C)`,
            severity: 'ALTA',
            normativeOrTechnicalBasis: 'LG 2015 — Mantenimento ricircolo ≥ 50 °C'
          });
        }
      }
    }

    // 7. Rami morti / scarso utilizzo (Sez. 8.5)
    for (const row of survey.ramiMortiRows || []) {
      if (row.ubicazione?.trim() && row.condizione) {
        pushNc({
          code: `DEAD-${row.id}`,
          suggestedAction: correctiveActionForCheck(row.linea === 'ACS'
            ? (row.condizione === 'ramo_morto' ? 'FR.AC.3' : 'FR.AC.4') : (row.condizione === 'ramo_morto' ? 'FR.AF.2' : 'FR.AF.3')),
          source: 'RAMI_MORTI_SEZ_8_5',
          sourceLabel: 'Rami Morti / Stagnazione (Sez. 8.5)',
          sourceSectionId: 'sec-8',
          title: `Stagnazione / ${row.condizione.replace(/_/g, ' ')}: ${row.ubicazione}`,
          detail: `Linea ${row.linea || 'n.d.'} · Intercettabile a monte: ${row.intercettabileMonte || 'NON_VERIFICATO'}`,
          severity: row.condizione === 'ramo_morto' ? 'ALTA' : 'MEDIA',
          normativeOrTechnicalBasis: 'LG 2015 / ISTISAN 22/32 — Eliminazione o flussaggio rami morti'
        });
      }
    }

    // 8. Valvole TMV: dispositivi critici/attenzione + voci check-list NO (Sez. 8-ter)
    const tmvEval = evaluateTmvMaintenance(survey, thresholds);
    if (tmvEval.presente === 'SI') {
      for (const dev of tmvEval.deviceEvaluations) {
        if (dev.esito === 'CRITICO' || dev.esito === 'ATTENZIONE') {
          pushNc({
            code: `TMV-${dev.id}`,
            suggestedAction: correctiveActionForCheck('B10'),
            source: 'TMV_SEZ_8_TER',
            sourceLabel: 'Valvole TMV e Miscelatori (Sez. 8-ter)',
            sourceSectionId: 'sec-tmv',
            title: `Anomalia TMV (${dev.esito}): ${dev.ubicazione || 'Dispositivo n.d.'}`,
            detail: dev.anomalie.join(' · ') || 'Verifica manutentiva non conforme',
            severity: dev.esito === 'CRITICO' ? 'ALTA' : 'MEDIA',
            normativeOrTechnicalBasis: 'Check-list manutenzione TMV (Sez. 8-ter) / LG 2015'
          });
        }
      }
      for (const [itemId, state] of Object.entries(survey.tmvAudit?.checklist || {})) {
        if (state?.risposta === 'NO') {
          const def = tmvChecklistMap.get(itemId);
          pushNc({
            code: `TMV-CHK-${itemId}`,
            suggestedAction: def ? `Integrare la verifica mancante nel programma TMV: ${def.title}. Registrarne l’esito.` : correctiveActionForCheck('B10'),
            source: 'TMV_SEZ_8_TER',
            sourceLabel: 'Check-list TMV (Sez. 8-ter)',
            sourceSectionId: 'sec-tmv',
            title: `${def?.code || itemId} — ${def?.title || 'Requisito manutenzione TMV non conforme'}`,
            detail: state.note?.trim() || def?.description || 'Esito «NO» nella check-list verifica valvole termostatiche.',
            severity: def?.severityWeight === 3 ? 'ALTA' : 'MEDIA',
            normativeOrTechnicalBasis: def?.normativeRef || 'UNI EN 1111 / LG 2015 — Manutenzione valvole TMV'
          });
        }
      }
    }

    // 9. Superamenti analitici Legionella — derivati dal valore originale, mai da esitoConformita obsoleto
    const defaultLegLim = getDefaultLegionellaLimit(
      survey.structure?.tabellaRiferimento || 'TABELLA_6',
      survey.structure?.repartiCriticiPartoAcqua,
      thresholds,
      survey.structure?.legionellaMetodoLoDUfcL
    );
    for (const row of survey.legionellaRows || []) {
      const lim = row.limiteRiferimento || defaultLegLim;
      const derivedEsito = evaluateSampleConformity(row.valoreRilevato || '', lim, false, thresholds, {
        lod: row.metodoLoDUfcL ?? survey.structure?.legionellaMetodoLoDUfcL ?? null
      });
      if (derivedEsito === 'superamento') {
        pushNc({
          code: `LEG-${row.id}`,
          suggestedAction: 'Informare il gestore e far valutare il referto, il circuito e i soggetti esposti. Definire le misure con il tecnico e documentare il controllo successivo.',
          source: 'ANALITICA_LEGIONELLA',
          sourceLabel: 'Esito Analitico Legionella',
          sourceSectionId: 'sec-8',
          title: `Superamento Legionella: ${row.puntoPrelievo || 'Punto n.d.'} (${row.circuito || 'n.d.'})`,
          detail: `Rilevato: ${row.valoreRilevato || 'n.d.'} · Limite rif.: ${lim}`,
          severity: 'ALTA',
          normativeOrTechnicalBasis: 'Accordo Stato-Regioni 07/05/2015 (Tab. 6/7/8/11) / D.Lgs. 18/2023'
        });
      }
    }

    // 10. Superamenti analitici Piombo — derivati dal valore originale con verifica temporale
    const leadCrit = resolveLeadNormativeCriterion(survey.general?.dataSopralluogo);
    for (const row of survey.leadRows || []) {
      const rowCrit = row.dataPrelievo ? resolveLeadNormativeCriterion(row.dataPrelievo) : leadCrit;
      const lim = row.limiteUgL || `${rowCrit.valoreParametricoUgL} µg/L`;
      const derivedPb = evaluateSampleConformity(row.valoreRilevatoUgL || '', lim, true, thresholds, {
        lod: row.metodoLoDUgL ?? null,
        loq: row.metodoLoQUgL ?? null,
        referenceDate: row.dataPrelievo || survey.general?.dataSopralluogo
      });
      if (derivedPb === 'superamento') {
        pushNc({
          code: `PB-${row.id}`,
          suggestedAction: 'Informare il gestore, verificare referto e punto di prelievo e individuare la possibile fonte di cessione. Far valutare le misure precauzionali e programmare una verifica documentata.',
          source: 'ANALITICA_PIOMBO',
          sourceLabel: 'Esito Analitico Piombo Pb',
          sourceSectionId: 'sec-8',
          title: `Superamento Piombo (Pb): ${row.puntoPrelievo || 'Punto n.d.'}`,
          detail: `Rilevato: ${row.valoreRilevatoUgL || 'n.d.'} · Limite normativo: ${rowCrit.etichettaLimite}`,
          severity: 'ALTA',
          normativeOrTechnicalBasis: `${rowCrit.fonte} (${rowCrit.versione})`
        });
      }
    }

    // 11. Requisiti documentali, Piano di Gestione, Registro Igiene e ReMaF (Sez. 2)
    if (survey.structure?.pianoGestione === 'NO') {
      pushNc({
        code: 'DOC-PIANO-GESTIONE',
        suggestedAction: correctiveActionForCheck('DOC-PIANO-GESTIONE'),
        source: 'REQUISITI_DOCUMENTALI_SEZ_2',
        sourceLabel: 'Requisiti Documentali e ReMaF (Sez. 2)',
        sourceSectionId: 'sec-2',
        title: 'Piano di gestione del rischio / autocontrollo assente',
        detail: 'In Sezione 2 risulta assente un piano di gestione del rischio / autocontrollo implementato dalla struttura.',
        severity: 'ALTA',
        normativeOrTechnicalBasis: 'D.Lgs. 18/2023 (mod. D.Lgs. 102/2025) / LG 2015'
      });
    }
    if (survey.structure?.registroIgiene === 'NO') {
      pushNc({
        code: 'DOC-REGISTRO-IGIENE',
        suggestedAction: correctiveActionForCheck('DOC-REGISTRO-IGIENE'),
        source: 'REQUISITI_DOCUMENTALI_SEZ_2',
        sourceLabel: 'Requisiti Documentali e ReMaF (Sez. 2)',
        sourceSectionId: 'sec-2',
        title: 'Registro d\'igiene e manutenzione assente',
        detail: 'In Sezione 2 non risulta presente il registro degli interventi di igiene e manutenzione impianto.',
        severity: 'ALTA',
        normativeOrTechnicalBasis: 'Accordo Stato-Regioni 07/05/2015 — Registro degli interventi'
      });
    }
    if (survey.structure?.remfa?.conformitaDm174 === 'NO') {
      pushNc({
        code: 'REMAF-DM174',
        suggestedAction: correctiveActionForCheck('REMAF-DM174'),
        source: 'REQUISITI_DOCUMENTALI_SEZ_2',
        sourceLabel: 'Requisiti Documentali e ReMaF (Sez. 2)',
        sourceSectionId: 'sec-2',
        title: 'Materiali a contatto con l\'acqua non conformi (D.M. 174/2004 · art. 10 D.Lgs. 18/2023)',
        detail: survey.structure.remfa.noteReMaF?.trim() || 'Rilevata non conformità sui materiali a contatto con acque potabili.',
        severity: 'ALTA',
        normativeOrTechnicalBasis: 'D.Lgs. 18/2023 art. 10 (mod. D.Lgs. 102/2025); D.M. 174/2004 fino al 31/12/2026'
      });
    }
    if (survey.structure?.remfa?.archiviazione5Anni === 'NO') {
      pushNc({
        code: 'REMAF-ARCHIVIO-5ANNI',
        suggestedAction: correctiveActionForCheck('REMAF-ARCHIVIO-5ANNI'),
        source: 'REQUISITI_DOCUMENTALI_SEZ_2',
        sourceLabel: 'Requisiti Documentali e ReMaF (Sez. 2)',
        sourceSectionId: 'sec-2',
        title: 'Archiviazione quinquennale delle dichiarazioni di conformità non garantita',
        detail: survey.structure.remfa.noteReMaF?.trim() || 'Mancata garanzia di conservazione per almeno 5 anni della documentazione di conformità (materiali e ReMaF) e fatture.',
        severity: 'MEDIA',
        normativeOrTechnicalBasis: 'D.Lgs. 18/2023 (mod. D.Lgs. 102/2025) — Conservazione documentazione 5 anni'
      });
    }

    // 12. Nodi di rischio ISTISAN 22/32 a 3 stadi reali con misura inefficace o rischio rivalutato Alto/Elevato (Sez. 6)
    for (const node of survey.threeStageRiskNodes || []) {
      if (node.isExample) continue;
      const effectiveLevel = node.livelloRivalutato || node.livelloResiduo;
      const isHighResidual = effectiveLevel === 'ALTO' || effectiveLevel === 'ELEVATO';
      const isIneffective = node.giudizioEfficaciaMisura === 'INEFFICACE';
      if (isHighResidual || isIneffective) {
        const reasons: string[] = [];
        if (isHighResidual) reasons.push(`Rischio rivalutato ${effectiveLevel}`);
        if (isIneffective) reasons.push('Misura di controllo esistente INEFFICACE');
        pushNc({
          code: `ISTISAN-${node.nodoId}`,
          suggestedAction: node.azioneMiglioramento?.trim() || 'Rivedere la misura di controllo per l’evento; pianificare l’intervento e verificare l’efficacia prima di rivalutare il rischio.',
          source: 'RISCHIO_ISTISAN_SEZ_6',
          sourceLabel: 'Valutazione ISTISAN 22/32 (Sez. 6)',
          sourceSectionId: 'sec-6',
          title: `Evento critico ISTISAN: ${node.nomeNodo || node.pericolo || node.nodoId}`,
          detail: `${reasons.join(' · ')}${node.descrizionePericolo ? ` — ${node.descrizionePericolo}` : ''}`,
          severity: 'ALTA',
          normativeOrTechnicalBasis: 'Rapporti ISTISAN 22/32 — Valutazione per evento pericoloso (Tab. 6)'
        });
      }
    }

    // Il registro segue le schede della relazione: stesse criticità, stessa gravità, stessi interventi.
    const own = records.splice(firstRecord);
    const report = withConfirmedPrescriptions(survey, own);
    const { findings } = reviewFindings(report, thresholds);
    const cards = criticalityCards(report, findings);
    const cardOf = (key: string) => cards.find((c) => c.rilievi.some((f) => f.key === key))!;
    // Una misura con AFS e ACS fuori soglia è una sola voce del registro ma può stare in due schede: la seconda ha una voce propria.
    const linked = new Map(own.map((nc) => {
      const matches = findings.filter((f) => sameFinding(nc.findingKey, f.key));
      return [nc, matches.filter((f) => cardOf(f.key) === cardOf(matches[0].key))];
    }));
    const found = new Set([...linked.values()].flat().map((f) => f.key));
    records.push(...own);
    for (const f of findings.filter((x) => !found.has(x.key))) {
      pushNc({
        code: f.key,
        suggestedAction: 'Compilare l’intervento nella scheda della criticità.',
        source: 'ALTRI_RILIEVI',
        sourceLabel: own.find((nc) => sameFinding(nc.findingKey, f.key))?.sourceLabel ?? 'Altri rilievi del sopralluogo',
        sourceSectionId: f.sectionId,
        sourceTargetId: f.targetId,
        title: findingTitle(f),
        detail: f.label,
        severity: 'MEDIA',
        normativeOrTechnicalBasis: f.criterio
      });
      linked.set(records[records.length - 1], [f]);
    }
    const kept = records.splice(firstRecord).filter((nc) => {
      const matches = linked.get(nc)!;
      if (!matches.length) {
        // Senza una criticità la voce resta solo se il registro contiene già qualcosa da conservare.
        nc.superato = true;
        return !!store.nonConformityOverlays[nc.ncKey];
      }
      const card = cardOf(matches[0].key);
      nc.findingKey = matches[0].key;
      nc.severity = REGISTER_SEVERITY[card.gravita];
      nc.cardKey = card.key;
      nc.cardId = card.id;
      nc.cardTitle = card.titolo;
      const easing = card.mitigate.filter((a) => !card.azioni.some((x) => x.id === a.id));
      nc.interventi = [...card.azioni, ...easing].map((a) => ({
        id: a.id, title: a.title, responsabile: a.responsabile, scadenza: a.scadenza, evidenzaChiusura: a.evidenzaChiusura, mitigante: easing.includes(a)
      }));
      return true;
    });
    records.push(...kept);
  }

  return records.sort((a, b) => {
    const activeTierA = a.status === 'chiusa' ? 1 : 0;
    const activeTierB = b.status === 'chiusa' ? 1 : 0;
    if (activeTierA !== activeTierB) {
      return activeTierA - activeTierB;
    }
    const sevOrder = { ALTA: 0, MEDIA: 1, BASSA: 2 };
    if (sevOrder[a.severity] !== sevOrder[b.severity]) {
      return sevOrder[a.severity] - sevOrder[b.severity];
    }
    const statusOrder = { aperta: 0, in_gestione: 1, chiusa: 2 };
    if (statusOrder[a.status] !== statusOrder[b.status]) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    return (b.surveyDate || '').localeCompare(a.surveyDate || '');
  });
}

const REGISTER_SEVERITY = { grave: 'ALTA', media: 'MEDIA', bassa: 'BASSA' } as const satisfies Record<FindingSeverity, NonConformitySeverity>;

/** Una criticità della relazione con i suoi rilievi: è l'unità con cui il registro conta e chiude. */
export interface RegisterCard {
  key: string;
  records: NonConformityRecord[];
  main: NonConformityRecord;
  status: NonConformityStatus;
  /** Chiusa in passato senza data o senza prova: resta chiusa, ma va completata. */
  senzaProva: boolean;
}

export function registerCards(records: readonly NonConformityRecord[]): RegisterCard[] {
  const groups = new Map<string, NonConformityRecord[]>();
  for (const nc of records) {
    const key = `${nc.surveyId}::${nc.cardKey}`;
    groups.set(key, [...(groups.get(key) ?? []), nc]);
  }
  return [...groups].map(([key, items]) => {
    const closed = items.every((nc) => nc.status === 'chiusa');
    return {
      key, records: items, main: items.find((nc) => nc.findingKey === nc.cardKey) ?? items[0],
      status: closed ? 'chiusa' : items.some((nc) => nc.status !== 'aperta') ? 'in_gestione' : 'aperta',
      senzaProva: closed && items.some((nc) => !nc.closedAt || !nc.resolutionNote.trim())
    };
  });
}

export interface CardClosure {
  closedAt: string;
  evidenza: string;
  verifica: string;
  efficace: boolean | null;
}

/** Che cosa manca per chiudere una criticità. Senza data, prova ed esito della verifica la chiusura non è difendibile. */
export function cardClosureError(c: CardClosure, todayIso = formatIsoDate(new Date())): string {
  const error = correctiveActionVerificationError({ status: 'verificata_chiusa', completedDateIso: c.closedAt, verificationNote: c.evidenza }, todayIso);
  if (error) return error;
  if (!c.verifica.trim()) return 'Descrivi come hai verificato l’efficacia dell’intervento.';
  if (c.efficace === null) return 'Indica l’esito della verifica dell’efficacia.';
  return '';
}

export const closureNote = (c: Pick<CardClosure, 'evidenza' | 'verifica'>) => `Evidenza · ${c.evidenza.trim()}\nVerifica dell’efficacia · ${c.verifica.trim()}`;

export function correctiveActionVerificationError(
  patch: Pick<CorrectiveActionOverlay, 'status' | 'completedDateIso' | 'verificationNote'>,
  todayIso = formatIsoDate(new Date())
): string {
  if (patch.status !== 'verificata_chiusa') return '';
  const date = patch.completedDateIso;
  const parsed = typeof date === 'string' ? parseIsoDate(date) : null;
  if (!parsed || formatIsoDate(parsed) !== date) return 'Indica la data effettiva della verifica.';
  if (date > todayIso) return 'La data della verifica non può essere futura.';
  if (typeof patch.verificationNote !== 'string' || !patch.verificationNote.trim()) {
    return 'Descrivi la verifica eseguita o indica il riferimento al documento di prova.';
  }
  return '';
}

type Prescription = Pick<CorrectiveActionRegisterItem, 'title' | 'description' | 'evidenzaChiusura'>;

export function correctiveActionPrescription(item: Prescription): string {
  return JSON.stringify([item.title, item.description, item.evidenzaChiusura]);
}

// Gli ID restano stabili anche se il tecnico modifica il testo della prescrizione.
// Una verifica pregressa si conserva, ma non può attestare un intervento diverso.
function resolveActionVerification(
  overlay: CorrectiveActionOverlay | undefined,
  defaultStatus: CorrectiveActionTrackingStatus,
  prescription: Prescription,
  referenceDateIso: string
): Pick<CorrectiveActionRegisterItem, 'status' | 'prescriptionChanged'> {
  const prescriptionChanged = !!overlay?.verifiedPrescription &&
    overlay.verifiedPrescription !== correctiveActionPrescription(prescription);
  const incomplete = overlay && correctiveActionVerificationError(overlay, referenceDateIso);
  return {
    status: incomplete || prescriptionChanged ? 'da_verificare' : overlay?.status || defaultStatus,
    prescriptionChanged
  };
}

/**
 * Estrae il Registro delle Azioni Correttive da:
 * - selectedCorrectiveActions di ogni sopralluogo
 * - azioni di miglioramento sui nodi ISTISAN a 3 stadi (esclusi esempi didattici)
 */
export function extractCorrectiveActionsRegister(
  surveys: VracuChecklistData[],
  store: ManagementOverlayStore,
  referenceDateIso: string
): CorrectiveActionRegisterItem[] {
  const uniqueSurveys = deduplicateSurveys(surveys);
  const items: CorrectiveActionRegisterItem[] = [];

  for (const survey of uniqueSurveys) {
    const surveyId = survey.surveyId || 'survey-unknown';
    const clientId = deriveClientId(survey);
    const facilityId = deriveFacilityId(survey, clientId);
    const clientOverride = store.clientOverrides[clientId];
    const facilityOverride = store.facilityOverrides[facilityId];
    const clientName =
      clientOverride?.ragioneSociale || survey.general?.committente || 'Committente non specificato';
    const facilityName =
      facilityOverride?.denominazione || survey.general?.denominazione || 'Struttura senza nome';
    const surveyDate = survey.general?.dataSopralluogo || '';

    for (const action of survey.selectedCorrectiveActions || []) {
      const actionKey = `${surveyId}::CA::${action.id}`;
      const ov = store.correctiveActionOverlays[actionKey];
      const { status, prescriptionChanged } = resolveActionVerification(ov, 'da_avviare', action, referenceDateIso);
      const dueDateIso =
        ov?.dueDateIso || resolveDeadlineIsoFromText(action.scadenza, surveyDate);
      const isCompleted = status === 'verificata_chiusa' || status === 'annullata';
      const daysRemaining =
        !isCompleted && dueDateIso ? diffDaysBetweenIso(referenceDateIso, dueDateIso) : null;
      items.push({
        actionKey,
        sourceType: 'PIANO_AZIONI_CORRETTIVE',
        sourceActionId: action.id,
        surveyId,
        surveyDate,
        clientId,
        clientName,
        facilityId,
        facilityName,
        title: action.title,
        description: action.description,
        priorita: action.priorita,
        responsabile: ov?.responsabileOverride || action.responsabile || 'GIDI / Gestore',
        scadenzaOriginale: action.scadenza,
        dueDateIso,
        evidenzaChiusura: action.evidenzaChiusura,
        status,
        prescriptionChanged,
        completedDateIso: ov?.completedDateIso || '',
        verificationNote: ov?.verificationNote || '',
        isOverdue: daysRemaining !== null && daysRemaining < 0,
        daysRemaining
      });
    }

    for (const node of (survey.threeStageRiskNodes || []).filter((n) => !n?.isExample)) {
      if (!node.azioneMiglioramento || !node.azioneMiglioramento.trim()) continue;
      const actionKey = `${surveyId}::PSA::${node.nodoId}`;
      const ov = store.correctiveActionOverlays[actionKey];
      const defaultStatus: CorrectiveActionTrackingStatus =
        node.statoAttuazioneMiglioramento === 'REALIZZATA_VERIFICATA'
          ? 'da_verificare'
          : node.statoAttuazioneMiglioramento === 'IN_CORSO'
          ? 'in_corso'
          : 'da_avviare';
      const prescription = {
        title: `PSA ${node.nomeNodo || node.componente || node.nodoId}: ${node.azioneMiglioramento}`,
        description: node.eventoPericoloso || node.descrizionePericolo || node.azioneMiglioramento,
        evidenzaChiusura: node.evidenzeRivalutazione || 'Verifica post-intervento e aggiornamento nodo ISTISAN'
      };
      const { status, prescriptionChanged } = resolveActionVerification(
        ov, defaultStatus, prescription, referenceDateIso
      );
      const scadenzaOriginale = node.scadenzaMiglioramento || 'Da definire';
      const dueDateIso =
        ov?.dueDateIso || resolveDeadlineIsoFromText(scadenzaOriginale, surveyDate);
      const isCompleted = status === 'verificata_chiusa' || status === 'annullata';
      const daysRemaining =
        !isCompleted && dueDateIso ? diffDaysBetweenIso(referenceDateIso, dueDateIso) : null;
      const priorita: CorrectiveActionRegisterItem['priorita'] =
        node.livelloIniziale === 'ELEVATO' || node.livelloIniziale === 'ALTO'
          ? 'Alta / Urgente'
          : node.livelloIniziale === 'MEDIO'
          ? 'Media'
          : 'Ordinaria';
      items.push({
        actionKey,
        sourceType: 'NODO_ISTISAN_3_STADI',
        sourceActionId: node.nodoId,
        surveyId,
        surveyDate,
        clientId,
        clientName,
        facilityId,
        facilityName,
        ...prescription,
        priorita,
        responsabile: ov?.responsabileOverride || node.responsabileMiglioramento || 'GIDI / Gestore',
        scadenzaOriginale,
        dueDateIso,
        status,
        prescriptionChanged,
        completedDateIso: ov?.completedDateIso || '',
        verificationNote: ov?.verificationNote || '',
        isOverdue: daysRemaining !== null && daysRemaining < 0,
        daysRemaining
      });
    }
  }

  return items.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    const statusOrder: Record<CorrectiveActionTrackingStatus, number> = {
      da_avviare: 0,
      in_corso: 1,
      da_verificare: 2,
      verificata_chiusa: 3,
      annullata: 4
    };
    if (statusOrder[a.status] !== statusOrder[b.status]) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    return (a.dueDateIso || '9999-12-31').localeCompare(b.dueDateIso || '9999-12-31');
  });
}

/**
 * Costruisce l'indice sintetico dei sopralluoghi senza duplicare i dati grezzi.
 */
export function buildSurveyIndexItems(
  surveys: VracuChecklistData[],
  store: ManagementOverlayStore,
  activeSurveyId: string | undefined,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): SurveyIndexItem[] {
  const uniqueSurveys = deduplicateSurveys(surveys);
  const allNcs = extractNonConformitiesRegister(uniqueSurveys, store, thresholds);

  const items: SurveyIndexItem[] = uniqueSurveys.map((survey) => {
    const surveyId = survey.surveyId || 'survey-unknown';
    const clientId = deriveClientId(survey);
    const facilityId = deriveFacilityId(survey, clientId);
    const clientOverride = store.clientOverrides[clientId];
    const facilityOverride = store.facilityOverrides[facilityId];

    const af = calculatePlantRisk('FR_AF', survey.frAnswers || {}, true);
    const ac = calculatePlantRisk('FR_AC', survey.frAnswers || {}, true);
    const tc = calculatePlantRisk('FR_TC', survey.frAnswers || {}, survey.coolingTowers?.presente || 'NON_VERIFICATO');
    const ia = calculatePlantRisk('FR_IA', survey.frAnswers || {}, survey.aeraulic?.presente || 'NON_VERIFICATO');
    const altri = calculatePlantRisk('FR_ALTRI', survey.frAnswers || {}, resolveOtherPlantsPresence(survey));
    const istisan = calculateIstisanRisk(survey, thresholds);
    const priority = evaluateStructurePriorityClassification(survey);
    const tmv = evaluateTmvMaintenance(survey, thresholds);
    const analytical = evaluateAnalyticalResultsForSurvey(survey, thresholds);
    const lead = calculateLeadAssessment(survey.leadRows || [], {
      referenceDate: survey.general?.dataSopralluogo
    });
    const plan = calculateSamplingPointsPlan(survey, thresholds);
    const diagnostics = validateSurveyState(survey, thresholds);

    let tempOutOfRangeCount = 0;
    let tempTotalCount = 0;
    for (const row of survey.temperatureRows || []) {
      const results = (['ACS', 'AFS'] as const).map((c) =>
        outOfAlert({ kind: controlPointKind(survey, row), circuit: c, measure: readMeasure(c === 'ACS' ? row.tempAcs : row.tempAfs) }, thresholds));
      if (results.some((x) => x !== null)) {
        tempTotalCount++;
        if (results.includes(true)) {
          tempOutOfRangeCount++;
        }
      }
    }

    let recircOutOfRangeCount = 0;
    if (!survey.ricircoloNonPresente) {
      for (const row of survey.ricircoloRows || []) {
        if (returnOutOfAlert(row, thresholds) === true) {
          recircOutOfRangeCount++;
        }
      }
    }

    const deadLegsCount = (survey.ramiMortiRows || []).filter(
      (r) => !!r.ubicazione?.trim() && !!r.condizione
    ).length;

    const surveyNcs = allNcs.filter((nc) => nc.surveyId === surveyId);
    const correctiveCount =
      (survey.selectedCorrectiveActions?.length || 0) +
      (survey.threeStageRiskNodes || []).filter((n) => !n?.isExample && !!n.azioneMiglioramento?.trim()).length;

    return {
      surveyId,
      clientId,
      clientName: clientOverride?.ragioneSociale || survey.general?.committente || 'Committente non specificato',
      facilityId,
      facilityName: facilityOverride?.denominazione || survey.general?.denominazione || 'Struttura senza nome',
      indirizzo: facilityOverride?.indirizzo || survey.general?.indirizzoCompleto || '',
      indirizzoSopralluogo: (survey.general?.indirizzoCompleto || '').trim(),
      dataSopralluogo: survey.general?.dataSopralluogo || '',
      tecnico: survey.general?.tecnico || 'Non specificato',
      lastSavedTimestamp: survey.lastSavedTimestamp || '',
      classePriorita: priority.classeNormativa,
      classePrioritaLabel: priority.classeLabel,
      afLevel: af.level,
      afLevelLabel: af.levelLabel,
      afNoCount: af.noCount,
      acLevel: ac.level,
      acLevelLabel: ac.levelLabel,
      acNoCount: ac.noCount,
      tcLevel: tc.level,
      iaLevel: ia.level,
      altriLevel: altri.level,
      istisanLevel: istisan.livelloRischio,
      istisanLabel: istisan.livelloLabel,
      istisanScore: istisan.punteggioRischio,
      istisanIncomplete: istisan.isIncompleta,
      tempTotalCount,
      tempOutOfRangeCount,
      recircOutOfRangeCount,
      deadLegsCount,
      tmvRiskLevel: tmv.rischioTmvLivello,
      tmvCriticalDevices: tmv.criticalDevices,
      legionellaSamplesCount: analytical.valutazionePrincipale.numeroCampioniTotali,
      legionellaPositivesCount: analytical.valutazionePrincipale.numeroCampioniPositivi,
      legionellaMaxUfcL: analytical.valutazionePrincipale.concentrazioneMassimaRilevataUfcL,
      leadSamplesCount: lead.totaleCampioni,
      leadExceedancesCount: lead.campioniSuperamento,
      ncCount: registerCards(surveyNcs.filter((nc) => !nc.superato)).length,
      correctiveActionsCount: correctiveCount,
      diagnosticErrorsCount: diagnostics.filter((d) => d.severity === 'ERROR').length,
      diagnosticWarningsCount: diagnostics.filter((d) => d.severity === 'WARNING').length,
      samplingMinPlanned: plan.totaleMinimoNormativo,
      samplingTotalPlanned: plan.totalePianificatiAttivi,
      samplingExecuted: plan.campioniRealmentePrelevati,
      samplingFrequencyLabel: plan.frequenzaMonitoraggio,
      isCurrentActive: !!activeSurveyId && surveyId === activeSurveyId
    };
  });

  return items.sort((a, b) => {
    const cmpDate = (b.dataSopralluogo || '').localeCompare(a.dataSopralluogo || '');
    if (cmpDate !== 0) return cmpDate;
    return (b.lastSavedTimestamp || '').localeCompare(a.lastSavedTimestamp || '');
  });
}

/**
 * Costruisce i Promemoria Campionamenti per singola struttura/impianto (#9).
 */
export function buildSamplingReminders(
  surveys: VracuChecklistData[],
  facilities: FacilityPlantEntity[],
  store: ManagementOverlayStore,
  referenceDateIso: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): SamplingReminderItem[] {
  const uniqueSurveys = deduplicateSurveys(surveys);
  const byId = new Map<string, VracuChecklistData>();
  for (const s of uniqueSurveys) {
    if (s.surveyId) byId.set(s.surveyId, s);
  }

  const reminders: SamplingReminderItem[] = [];

  for (const fac of facilities) {
    const latestSurvey = byId.get(fac.latestSurveyId);
    if (!latestSurvey) continue;
    const plan = calculateSamplingPointsPlan(latestSurvey, thresholds);
    const ov = store.facilityOverrides[fac.facilityId];

    // Trova la data più recente di consegna/campionamento tra i sopralluoghi della struttura
    let lastSamplingDateIso = '';
    let lastSamplingSourceLabel = 'Nessuna data di campionamento registrata';
    let lastExecutedSamples = 0;
    let lastPositivesCount = 0;

    for (const sId of fac.surveyIds) {
      const s = byId.get(sId);
      if (!s) continue;
      const delivery = s.legionellaHeader?.dataConsegna?.trim() || '';
      const hasRows = (s.legionellaRows || []).some(
        (r) => !!r.puntoPrelievo?.trim() && (!!r.valoreRilevato?.trim() || !!r.tempPrelievo?.trim())
      );
      const candidateDate = delivery || (hasRows ? s.general?.dataSopralluogo || '' : '');
      if (candidateDate && (!lastSamplingDateIso || candidateDate > lastSamplingDateIso)) {
        lastSamplingDateIso = candidateDate;
        lastSamplingSourceLabel = delivery
          ? `Consegna campioni al laboratorio (${s.legionellaHeader?.laboratorio || 'Lab n.d.'})`
          : 'Data sopralluogo con prelievi registrati';
        lastExecutedSamples = (s.legionellaRows || []).filter(
          (r) => !!r.puntoPrelievo?.trim() && (!!r.valoreRilevato?.trim() || !!r.tempPrelievo?.trim())
        ).length;
        const sDefLim = getDefaultLegionellaLimit(
          s.structure?.tabellaRiferimento || 'TABELLA_6',
          s.structure?.repartiCriticiPartoAcqua,
          undefined,
          s.structure?.legionellaMetodoLoDUfcL
        );
        lastPositivesCount = (s.legionellaRows || []).filter(
          (r) =>
            evaluateSampleConformity(r.valoreRilevato || '', r.limiteRiferimento || sDefLim, false, undefined, {
              lod: r.metodoLoDUfcL ?? s.structure?.legionellaMetodoLoDUfcL ?? null
            }) === 'superamento'
        ).length;
      }
    }

    if (!lastSamplingDateIso && latestSurvey.general?.dataSopralluogo) {
      lastSamplingDateIso = latestSurvey.general.dataSopralluogo;
      lastSamplingSourceLabel = 'Data ultimo sopralluogo (nessun prelievo registrato)';
    }

    const intervalMonths =
      ov?.frequenzaCampionamentoMesi !== undefined && ov.frequenzaCampionamentoMesi !== null
        ? ov.frequenzaCampionamentoMesi
        : plan.frequenzaMesi;
    const intervalBasis =
      ov?.frequenzaCampionamentoMesi !== undefined && ov.frequenzaCampionamentoMesi !== null
        ? 'Cadenza personalizzata dal professionista / GIDI nella scheda impianto.'
        : plan.motivazioneFrequenza;

    const nextDueDateIso =
      lastSamplingDateIso && intervalMonths && intervalMonths > 0
        ? addMonthsIso(lastSamplingDateIso, intervalMonths)
        : '';

    const daysRemaining = nextDueDateIso ? diffDaysBetweenIso(referenceDateIso, nextDueDateIso) : null;
    let status: SamplingReminderStatus = 'da_pianificare';
    if (daysRemaining !== null) {
      if (daysRemaining < 0) status = 'scaduto';
      else if (daysRemaining <= 30) status = 'in_scadenza';
      else status = 'programmato';
    }

    reminders.push({
      facilityId: fac.facilityId,
      clientId: fac.clientId,
      clientName: fac.clientName,
      facilityName: fac.denominazione,
      classePrioritaLabel: fac.classePrioritaLabel,
      latestSurveyId: fac.latestSurveyId,
      lastSamplingDateIso,
      lastSamplingSourceLabel,
      intervalMonths,
      intervalLabel: intervalMonths ? `Ogni ${intervalMonths} mesi` : plan.frequenzaMonitoraggio || 'Da definire',
      intervalBasis,
      nextDueDateIso,
      daysRemaining,
      status,
      plannedMinimumPoints: plan.totaleMinimoNormativo,
      plannedTotalPoints: plan.totalePianificatiAttivi,
      lastExecutedSamples,
      lastPositivesCount
    });
  }

  const order: Record<SamplingReminderStatus, number> = {
    scaduto: 0,
    in_scadenza: 1,
    programmato: 2,
    da_pianificare: 3
  };
  return reminders.sort((a, b) => {
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return (a.nextDueDateIso || '9999-12-31').localeCompare(b.nextDueDateIso || '9999-12-31');
  });
}

/**
 * Costruisce il Registro delle Manutenzioni (#11) unendo gli interventi inseriti manualmente
 * nel registro impianto con le evidenze manutentive già raccolte nei sopralluoghi (senza duplicazioni).
 */
export function buildMaintenanceRegister(
  surveys: VracuChecklistData[],
  store: ManagementOverlayStore
): MaintenanceLogEntry[] {
  const entries: MaintenanceLogEntry[] = [...store.maintenanceEntries];
  const uniqueSurveys = deduplicateSurveys(surveys);

  for (const survey of uniqueSurveys) {
    const surveyId = survey.surveyId || 'survey-unknown';
    const clientId = deriveClientId(survey);
    const facilityId = deriveFacilityId(survey, clientId);
    const clientName =
      store.clientOverrides[clientId]?.ragioneSociale || survey.general?.committente || 'Committente non specificato';
    const facilityName =
      store.facilityOverrides[facilityId]?.denominazione || survey.general?.denominazione || 'Struttura senza nome';
    const surveyDate = survey.general?.dataSopralluogo || '';

    // Evidenza pulizia annuale serbatoi AFS (Sez. 3.1)
    if (
      (survey.coldWater?.serbatoiRaccolta || '').startsWith('SI_') &&
      (survey.coldWater?.puliziaAnnuale === 'SI' || survey.coldWater?.puliziaAnnuale === 'NO')
    ) {
      entries.push({
        id: `auto-tank-${surveyId}`,
        clientId,
        clientName,
        facilityId,
        facilityName,
        surveyId,
        dataIntervento: surveyDate,
        tipo: 'pulizia_serbatoi',
        tipoLabel: MAINTENANCE_TYPE_LABELS.pulizia_serbatoi,
        descrizione:
          survey.coldWater.puliziaAnnuale === 'SI'
            ? 'Pulizia e disinfezione annuale serbatoi AFS verificata conforme al sopralluogo.'
            : 'Pulizia annuale serbatoi AFS NON documentata / non conforme al sopralluogo.',
        esecutore: survey.general?.tecnico || 'Verifica in sopralluogo',
        esito: survey.coldWater.puliziaAnnuale === 'SI' ? 'eseguita' : 'non_conforme',
        prossimaScadenza: surveyDate ? addMonthsIso(surveyDate, 12) : '',
        riferimentoVerbale: `Sopralluogo ${surveyDate || surveyId}`,
        note: 'Dato derivato da Sez. 3.1 (senza duplicazione).',
        source: 'RILEVATO_DA_SOPRALLUOGO',
        createdAt: survey.lastSavedTimestamp || ''
      });
    }

    // Evidenza disinfezione semestrale bollitori ACS (Sez. 3.2)
    if (
      survey.hotWater?.bollitoriAccumuloPresenti === 'SI' &&
      (survey.hotWater.disinfezioneSemestraleBollitori === 'SI' || survey.hotWater.disinfezioneSemestraleBollitori === 'NO')
    ) {
      entries.push({
        id: `auto-boiler-${surveyId}`,
        clientId,
        clientName,
        facilityId,
        facilityName,
        surveyId,
        dataIntervento: surveyDate,
        tipo: 'disinfezione_bollitori',
        tipoLabel: MAINTENANCE_TYPE_LABELS.disinfezione_bollitori,
        descrizione:
          survey.hotWater.disinfezioneSemestraleBollitori === 'SI'
            ? 'Pulizia/disinfezione semestrale bollitori ACS verificata documentata.'
            : 'Pulizia/disinfezione semestrale bollitori ACS NON documentata al sopralluogo.',
        esecutore: survey.general?.tecnico || 'Verifica in sopralluogo',
        esito: survey.hotWater.disinfezioneSemestraleBollitori === 'SI' ? 'eseguita' : 'non_conforme',
        prossimaScadenza: surveyDate ? addMonthsIso(surveyDate, 6) : '',
        riferimentoVerbale: `Sopralluogo ${surveyDate || surveyId}`,
        note: 'Dato derivato da Sez. 3.2 (senza duplicazione).',
        source: 'RILEVATO_DA_SOPRALLUOGO',
        createdAt: survey.lastSavedTimestamp || ''
      });
    }

    // Evidenze manutenzione TMV con data registrata (Sez. 8-ter)
    for (const dev of survey.tmvAudit?.devices || []) {
      if (!dev.dataUltimaManutenzione?.trim()) continue;
      entries.push({
        id: `auto-tmv-${surveyId}-${dev.id}`,
        clientId,
        clientName,
        facilityId,
        facilityName,
        surveyId,
        dataIntervento: dev.dataUltimaManutenzione.trim(),
        tipo: 'manutenzione_tmv',
        tipoLabel: MAINTENANCE_TYPE_LABELS.manutenzione_tmv,
        descrizione: `Verifica TMV/miscelatore presso ${dev.ubicazione || 'dispositivo n.d.'} (filtri: ${dev.puliziaFiltri}, fail-safe: ${dev.testFailSafe})`,
        esecutore: survey.general?.tecnico || 'Manutentore / Tecnico',
        esito: dev.testFailSafe === 'NO' || dev.puliziaFiltri === 'NO' ? 'non_conforme' : 'eseguita',
        prossimaScadenza: parseIsoDate(dev.dataUltimaManutenzione)
          ? addMonthsIso(dev.dataUltimaManutenzione, 6)
          : '',
        riferimentoVerbale: `Sez. 8-ter (${surveyDate || surveyId})`,
        note: dev.note || 'Derivato da tabella dispositivi TMV.',
        source: 'RILEVATO_DA_SOPRALLUOGO',
        createdAt: survey.lastSavedTimestamp || ''
      });
    }
  }

  return entries.sort((a, b) => (b.dataIntervento || '').localeCompare(a.dataIntervento || ''));
}

/**
 * Estrae lo Storico dei Risultati Analitici (#10) unificato per Legionella e Piombo.
 */
export function buildAnalyticalResultsHistory(
  surveys: VracuChecklistData[],
  store: ManagementOverlayStore
): AnalyticalHistoryRow[] {
  const uniqueSurveys = deduplicateSurveys(surveys);
  const rows: AnalyticalHistoryRow[] = [];

  for (const survey of uniqueSurveys) {
    const surveyId = survey.surveyId || 'survey-unknown';
    const clientId = deriveClientId(survey);
    const facilityId = deriveFacilityId(survey, clientId);
    const clientName =
      store.clientOverrides[clientId]?.ragioneSociale || survey.general?.committente || 'Committente non specificato';
    const facilityName =
      store.facilityOverrides[facilityId]?.denominazione || survey.general?.denominazione || 'Struttura senza nome';
    const sampleDate = survey.legionellaHeader?.dataConsegna?.trim() || survey.general?.dataSopralluogo || '';
    const lab = survey.legionellaHeader?.laboratorio?.trim() || 'Non specificato';

    const surveyDefLegLimit = getDefaultLegionellaLimit(
      survey.structure?.tabellaRiferimento || 'TABELLA_6',
      survey.structure?.repartiCriticiPartoAcqua,
      undefined,
      survey.structure?.legionellaMetodoLoDUfcL
    );
    for (const r of survey.legionellaRows || []) {
      if (!r.puntoPrelievo?.trim() && !r.valoreRilevato?.trim()) continue;
      const paramLabel =
        r.parametroRicercato === 'legionella_pneumophila_sg1'
          ? 'L. pneumophila sg 1'
          : r.parametroRicercato === 'legionella_pneumophila_sg2_14'
          ? 'L. pneumophila sg 2-14'
          : 'Legionella spp.';
      const lim = r.limiteRiferimento || surveyDefLegLimit;
      const derivedEsito = evaluateSampleConformity(r.valoreRilevato || '', lim, false, undefined, {
        lod: r.metodoLoDUfcL ?? survey.structure?.legionellaMetodoLoDUfcL ?? null
      });
      rows.push({
        rowKey: `${surveyId}::LEG::${r.id}`,
        surveyId,
        sampleDate,
        clientId,
        clientName,
        facilityId,
        facilityName,
        parameterGroup: 'LEGIONELLA',
        parameterLabel: paramLabel,
        puntoPrelievo: r.puntoPrelievo || 'Punto n.d.',
        circuito: r.circuito || 'n.d.',
        tempPrelievo: r.tempPrelievo || '—',
        valoreRilevato: r.valoreRilevato || 'In attesa',
        valoreNumerico: parseNumericMeasurement(r.valoreRilevato),
        limiteRiferimento: lim,
        esitoConformita: derivedEsito || 'in_attesa',
        laboratorio: lab,
        impiantoAssociato: r.impiantoAssociato || survey.structure?.tabellaRiferimento || 'TABELLA_6'
      });
    }

    const surveyLeadCrit = resolveLeadNormativeCriterion(survey.general?.dataSopralluogo);
    for (const r of survey.leadRows || []) {
      if (!r.puntoPrelievo?.trim() && !r.valoreRilevatoUgL?.trim()) continue;
      const rowCrit = r.dataPrelievo ? resolveLeadNormativeCriterion(r.dataPrelievo) : surveyLeadCrit;
      const lim = r.limiteUgL || `${rowCrit.valoreParametricoUgL} µg/L`;
      const derivedPb = evaluateSampleConformity(r.valoreRilevatoUgL || '', lim, true, undefined, {
        lod: r.metodoLoDUgL ?? null,
        loq: r.metodoLoQUgL ?? null,
        referenceDate: r.dataPrelievo || survey.general?.dataSopralluogo
      });
      rows.push({
        rowKey: `${surveyId}::PB::${r.id}`,
        surveyId,
        sampleDate: r.dataPrelievo || sampleDate,
        clientId,
        clientName,
        facilityId,
        facilityName,
        parameterGroup: 'PIOMBO',
        parameterLabel: 'Piombo (Pb)',
        puntoPrelievo: r.puntoPrelievo || 'Punto n.d.',
        circuito: r.circuito || 'AFS',
        tempPrelievo: r.tempoRistagnoOre ? `Ristagno: ${r.tempoRistagnoOre}` : '—',
        valoreRilevato: r.valoreRilevatoUgL ? `${r.valoreRilevatoUgL} µg/L` : 'In attesa',
        valoreNumerico: readMeasure(r.valoreRilevatoUgL).value ?? parseNumericMeasurement(r.valoreRilevatoUgL),
        limiteRiferimento: lim,
        esitoConformita: derivedPb || 'in_attesa',
        laboratorio: lab,
        impiantoAssociato: `${rowCrit.fonte} (${rowCrit.etichettaLimite})`
      });
    }
  }

  return rows.sort((a, b) => (b.sampleDate || '').localeCompare(a.sampleDate || ''));
}

/**
 * Costruisce il Monitoraggio Scadenze (#7) e il Calendario Verifiche Periodiche (#8).
 * Separa esplicitamente obblighi normativi, raccomandazioni tecniche e scelte professionali.
 */
export function buildDeadlinesAndCalendar(
  surveys: VracuChecklistData[],
  facilities: FacilityPlantEntity[],
  correctiveActions: CorrectiveActionRegisterItem[],
  samplingReminders: SamplingReminderItem[],
  maintenanceEntries: MaintenanceLogEntry[],
  dvrRevisions: DvrRevisionRecord[],
  store: ManagementOverlayStore,
  referenceDateIso: string
): {
  deadlines: DeadlineMonitorItem[];
  calendarGroups: PeriodicVerificationCalendarGroup[];
} {
  const deadlines: DeadlineMonitorItem[] = [];

  // 1. Scadenze Azioni Correttive aperte
  for (const ca of correctiveActions) {
    if (ca.status === 'verificata_chiusa' || ca.status === 'annullata') continue;
    const { urgency, daysRemaining } = classifyUrgency(ca.dueDateIso, referenceDateIso, false, 30);
    deadlines.push({
      id: `dl-ca-${ca.actionKey}`,
      category: 'AZIONE_CORRETTIVA',
      categoryLabel: 'Azione Correttiva',
      clientId: ca.clientId,
      clientName: ca.clientName,
      facilityId: ca.facilityId,
      facilityName: ca.facilityName,
      surveyId: ca.surveyId,
      title: ca.title,
      description: `Responsabile: ${ca.responsabile} · Priorità: ${ca.priorita} · Scadenza piano: ${ca.scadenzaOriginale}`,
      dueDateIso: ca.dueDateIso,
      urgency,
      daysRemaining,
      basisType: ca.priorita === 'Alta / Urgente' ? 'RACCOMANDAZIONE_TECNICA' : 'SCELTA_PROFESSIONALE',
      basisReference: 'Piano di intervento DVR / VRACU'
    });
  }

  // 2. Scadenze Campionamenti periodici
  for (const sr of samplingReminders) {
    const urgency: DeadlineUrgency =
      sr.status === 'scaduto'
        ? 'scaduta'
        : sr.status === 'in_scadenza'
        ? 'in_scadenza'
        : sr.status === 'programmato'
        ? 'programmata'
        : 'da_definire';
    deadlines.push({
      id: `dl-samp-${sr.facilityId}`,
      category: 'CAMPIONAMENTO',
      categoryLabel: 'Campionamento Legionella/Acqua',
      clientId: sr.clientId,
      clientName: sr.clientName,
      facilityId: sr.facilityId,
      facilityName: sr.facilityName,
      surveyId: sr.latestSurveyId,
      title: `Campionamento periodico (${sr.plannedTotalPoints} punti attivi / min. ${sr.plannedMinimumPoints})`,
      description: `Ultimo rilievo: ${sr.lastSamplingDateIso || 'n.d.'} · Cadenza: ${sr.intervalLabel}`,
      dueDateIso: sr.nextDueDateIso,
      urgency,
      daysRemaining: sr.daysRemaining,
      basisType: 'RACCOMANDAZIONE_TECNICA',
      basisReference: sr.intervalBasis
    });
  }

  // 3. Riesame periodico DVR per struttura (da Revisione DVR emessa o override struttura o frequenza consigliata dall'ultimo sopralluogo)
  for (const fac of facilities) {
    const latestIssuedRev = dvrRevisions
      .filter((r) => r.facilityId === fac.facilityId && r.stato === 'emesso')
      .sort((a, b) => (b.dataEmissione || '').localeCompare(a.dataEmissione || ''))[0];
    const facOv = store.facilityOverrides[fac.facilityId];

    let reviewDue = facOv?.prossimoRiesameDvr || latestIssuedRev?.dataProssimoRiesame || '';
    let basisType: DeadlineMonitorItem['basisType'] = 'SCELTA_PROFESSIONALE';
    let basisReference = 'Scadenza riesame DVR definita dal professionista / revisione DVR.';

    if (!reviewDue && fac.latestSurveyDate) {
      const latestSurvey = surveys.find((s) => s.surveyId === fac.latestSurveyId);
      const advice = latestSurvey && reviewFrequency(latestSurvey);
      reviewDue = addMonthsIso(fac.latestSurveyDate, advice?.months ?? 24);
      basisType = 'RACCOMANDAZIONE_TECNICA';
      basisReference = advice?.months
        ? `Revisione consigliata · ${advice.label}. ${advice.basis}`
        : 'Tipologia della struttura non indicata: scadenza provvisoria a 24 mesi, da confermare.';
    }

    const { urgency, daysRemaining } = classifyUrgency(reviewDue, referenceDateIso, false, 45);
    deadlines.push({
      id: `dl-dvr-${fac.facilityId}`,
      category: 'RIESAME_DVR',
      categoryLabel: 'Riesame Periodico DVR / VRACU',
      clientId: fac.clientId,
      clientName: fac.clientName,
      facilityId: fac.facilityId,
      facilityName: fac.denominazione,
      surveyId: fac.latestSurveyId,
      title: `Aggiornamento / riesame DVR (${latestIssuedRev ? latestIssuedRev.revisionCode : 'Prima emissione'})`,
      description: `Ultimo sopralluogo: ${fac.latestSurveyDate || 'n.d.'} · Classe: ${fac.classePrioritaLabel}`,
      dueDateIso: reviewDue,
      urgency,
      daysRemaining,
      basisType,
      basisReference
    });
  }

  // 4. Scadenze da Registro Manutenzioni (prossimaScadenza più recente per coppia facilityId + tipo)
  const latestMaintByFacType = new Map<string, MaintenanceLogEntry>();
  for (const m of maintenanceEntries) {
    if (!m.prossimaScadenza) continue;
    const key = `${m.facilityId}::${m.tipo}`;
    const prev = latestMaintByFacType.get(key);
    if (!prev || (m.dataIntervento || '') > (prev.dataIntervento || '')) {
      latestMaintByFacType.set(key, m);
    }
  }
  for (const m of latestMaintByFacType.values()) {
    const category: DeadlineMonitorItem['category'] =
      m.tipo === 'pulizia_serbatoi'
        ? 'MANUTENZIONE_SERBATOI'
        : m.tipo === 'disinfezione_bollitori'
        ? 'DISINFEZIONE_BOLLITORI'
        : m.tipo === 'manutenzione_tmv'
        ? 'VERIFICA_TMV'
        : 'CONTROLLO_TEMPERATURE';
    const { urgency, daysRemaining } = classifyUrgency(m.prossimaScadenza, referenceDateIso, false, 30);
    deadlines.push({
      id: `dl-maint-${m.facilityId}-${m.tipo}`,
      category,
      categoryLabel: m.tipoLabel,
      clientId: m.clientId,
      clientName: m.clientName,
      facilityId: m.facilityId,
      facilityName: m.facilityName,
      surveyId: m.surveyId,
      title: `Verifica periodica: ${m.tipoLabel}`,
      description: `Ultimo intervento: ${m.dataIntervento || 'n.d.'} (${m.esito}) — ${m.descrizione}`,
      dueDateIso: m.prossimaScadenza,
      urgency,
      daysRemaining,
      basisType: 'RACCOMANDAZIONE_TECNICA',
      basisReference: 'Programma manutentivo impianto / LG 2015'
    });
  }

  const urgencyOrder: Record<DeadlineUrgency, number> = {
    scaduta: 0,
    in_scadenza: 1,
    programmata: 2,
    da_definire: 3,
    completata: 4
  };
  deadlines.sort((a, b) => {
    if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) {
      return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    }
    return (a.dueDateIso || '9999-12-31').localeCompare(b.dueDateIso || '9999-12-31');
  });

  // Raggruppamento mensile per Calendario Verifiche Periodiche (#8)
  const monthMap = new Map<string, DeadlineMonitorItem[]>();
  const monthsIt = [
    'Gennaio',
    'Febbraio',
    'Marzo',
    'Aprile',
    'Maggio',
    'Giugno',
    'Luglio',
    'Agosto',
    'Settembre',
    'Ottobre',
    'Novembre',
    'Dicembre'
  ];

  for (const item of deadlines) {
    const parsed = parseIsoDate(item.dueDateIso);
    const key = parsed ? `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}` : 'DA_PIANIFICARE';
    const bucket = monthMap.get(key) || [];
    bucket.push(item);
    monthMap.set(key, bucket);
  }

  const calendarGroups: PeriodicVerificationCalendarGroup[] = Array.from(monthMap.entries())
    .sort(([kA], [kB]) => {
      if (kA === 'DA_PIANIFICARE') return 1;
      if (kB === 'DA_PIANIFICARE') return -1;
      return kA.localeCompare(kB);
    })
    .map(([monthKey, items]) => {
      let monthLabel = 'Da pianificare (data non definita)';
      if (monthKey !== 'DA_PIANIFICARE') {
        const [yStr, mStr] = monthKey.split('-');
        const mIdx = Number(mStr) - 1;
        monthLabel = `${monthsIt[mIdx] || mStr} ${yStr}`;
      }
      return { monthKey, monthLabel, items };
    });

  return { deadlines, calendarGroups };
}

/**
 * Costruisce la gerarchia separata a 3 livelli: Clienti -> Strutture/Impianti -> Sopralluoghi (#2 e #3).
 */
export function buildClientAndFacilityRegistry(
  surveys: VracuChecklistData[],
  store: ManagementOverlayStore,
  activeSurveyId: string | undefined,
  referenceDateIso: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): {
  surveyIndex: SurveyIndexItem[];
  facilities: FacilityPlantEntity[];
  clients: ClientEntity[];
  nonConformities: NonConformityRecord[];
  correctiveActions: CorrectiveActionRegisterItem[];
  samplingReminders: SamplingReminderItem[];
  analyticalHistory: AnalyticalHistoryRow[];
  maintenanceRegister: MaintenanceLogEntry[];
  deadlines: DeadlineMonitorItem[];
  calendarGroups: PeriodicVerificationCalendarGroup[];
  dashboardMetrics: ManagementDashboardMetrics;
} {
  const uniqueSurveys = deduplicateSurveys(surveys);
  const surveyById = new Map<string, VracuChecklistData>();
  for (const s of uniqueSurveys) {
    if (s.surveyId) surveyById.set(s.surveyId, s);
  }

  const surveyIndex = buildSurveyIndexItems(uniqueSurveys, store, activeSurveyId, thresholds);
  const nonConformities = extractNonConformitiesRegister(uniqueSurveys, store, thresholds);
  const correctiveActions = extractCorrectiveActionsRegister(uniqueSurveys, store, referenceDateIso);
  const analyticalHistory = buildAnalyticalResultsHistory(uniqueSurveys, store);
  const maintenanceRegister = buildMaintenanceRegister(uniqueSurveys, store);

  // Raggruppa per struttura / impianto
  const facMap = new Map<string, SurveyIndexItem[]>();
  for (const item of surveyIndex) {
    const arr = facMap.get(item.facilityId) || [];
    arr.push(item);
    facMap.set(item.facilityId, arr);
  }

  const facilities: FacilityPlantEntity[] = Array.from(facMap.entries())
    .map(([facilityId, facSurveys]) => {
      const latest = facSurveys[0];
      const latestRaw = surveyById.get(latest.surveyId);
      const ov = store.facilityOverrides[facilityId];
      const openNc = registerCards(nonConformities.filter((nc) => nc.facilityId === facilityId && nc.status !== 'chiusa')).length;
      const openCa = correctiveActions.filter(
        (ca) => ca.facilityId === facilityId && ca.status !== 'verificata_chiusa' && ca.status !== 'annullata'
      ).length;

      return {
        facilityId,
        clientId: latest.clientId,
        clientName: latest.clientName,
        denominazione: ov?.denominazione || latest.facilityName,
        indirizzo: ov?.indirizzo || latest.indirizzo,
        indirizziSopralluoghi: [...new Map(facSurveys
          .map((s) => s.indirizzoSopralluogo)
          .filter(Boolean)
          .map((address) => [address.toLowerCase().replace(/\s+/g, ' '), address] as const)
        ).values()],
        tipologia: latestRaw?.structure?.tipologia || 'non specificata',
        classePriorita: latest.classePriorita,
        classePrioritaLabel: latest.classePrioritaLabel,
        gidiReferente:
          ov?.gidiReferente ||
          latestRaw?.general?.gidi?.denominazioneReferente ||
          latestRaw?.general?.referente ||
          'Non specificato',
        impiantiAttivi: latestRaw ? listActivePlants(latestRaw) : ['AFS', 'ACS'],
        frequenzaMonitoraggioTesto: latest.samplingFrequencyLabel,
        frequenzaCampionamentoMesi: ov?.frequenzaCampionamentoMesi ?? null,
        prossimoRiesameDvr: ov?.prossimoRiesameDvr || '',
        noteImpianto: ov?.noteImpianto || '',
        surveyIds: facSurveys.map((s) => s.surveyId),
        latestSurveyId: latest.surveyId,
        latestSurveyDate: latest.dataSopralluogo,
        latestIstisanLevel: latest.istisanLevel,
        latestAfLevel: latest.afLevel,
        latestAcLevel: latest.acLevel,
        openNonConformitiesCount: openNc,
        openCorrectiveActionsCount: openCa
      };
    })
    .sort((a, b) => a.denominazione.localeCompare(b.denominazione, 'it'));

  const samplingReminders = buildSamplingReminders(
    uniqueSurveys,
    facilities,
    store,
    referenceDateIso,
    thresholds
  );

  const { deadlines, calendarGroups } = buildDeadlinesAndCalendar(
    uniqueSurveys,
    facilities,
    correctiveActions,
    samplingReminders,
    maintenanceRegister,
    store.dvrRevisions,
    store,
    referenceDateIso
  );

  // Raggruppa per Cliente
  const cliFacMap = new Map<string, FacilityPlantEntity[]>();
  for (const f of facilities) {
    const arr = cliFacMap.get(f.clientId) || [];
    arr.push(f);
    cliFacMap.set(f.clientId, arr);
  }

  const clients: ClientEntity[] = Array.from(cliFacMap.entries())
    .map(([clientId, cliFacilities]) => {
      const cliSurveys = surveyIndex.filter((s) => s.clientId === clientId);
      const latestRaw = cliSurveys[0] ? surveyById.get(cliSurveys[0].surveyId) : undefined;
      const ov = store.clientOverrides[clientId];
      const openNc = registerCards(nonConformities.filter((nc) => nc.clientId === clientId && nc.status !== 'chiusa')).length;
      const openCa = correctiveActions.filter(
        (ca) => ca.clientId === clientId && ca.status !== 'verificata_chiusa' && ca.status !== 'annullata'
      ).length;
      const overdueDl = deadlines.filter((d) => d.clientId === clientId && d.urgency === 'scaduta').length;

      return {
        clientId,
        ragioneSociale: ov?.ragioneSociale || cliFacilities[0].clientName,
        cfPiva: ov?.cfPiva || latestRaw?.general?.gidi?.cfPiva || '',
        referente: ov?.referente || latestRaw?.general?.referente || latestRaw?.general?.gidi?.denominazioneReferente || '',
        emailPec: ov?.emailPec || latestRaw?.general?.gidi?.emailPec || '',
        recapito: ov?.recapito || latestRaw?.general?.gidi?.recapito || '',
        indirizzoSedeLegale: ov?.indirizzoSedeLegale || '',
        note: ov?.note || '',
        facilityIds: cliFacilities.map((f) => f.facilityId),
        surveyIds: cliSurveys.map((s) => s.surveyId),
        latestSurveyDate: cliSurveys[0]?.dataSopralluogo || '',
        openNonConformitiesCount: openNc,
        openCorrectiveActionsCount: openCa,
        overdueDeadlinesCount: overdueDl
      };
    })
    .sort((a, b) => {
      const aUnnamed = a.ragioneSociale === 'Committente non specificato';
      const bUnnamed = b.ragioneSociale === 'Committente non specificato';
      if (aUnnamed !== bUnnamed) return aUnnamed ? 1 : -1;
      return a.ragioneSociale.localeCompare(b.ragioneSociale, 'it');
    });

  const surveysByIstisanLevel: Record<IstisanRiskLevel, number> = {
    BASSO: 0,
    MEDIO: 0,
    ALTO: 0,
    ELEVATO: 0,
    INCOMPLETO: 0
  };
  for (const s of surveyIndex) {
    surveysByIstisanLevel[s.istisanLevel] = (surveysByIstisanLevel[s.istisanLevel] || 0) + 1;
  }

  const dashboardMetrics: ManagementDashboardMetrics = {
    totalClients: clients.length,
    totalFacilities: facilities.length,
    totalSurveys: surveyIndex.length,
    openNonConformities: registerCards(nonConformities.filter((nc) => nc.status !== 'chiusa')).length,
    criticalNonConformities: registerCards(nonConformities.filter((nc) => nc.status !== 'chiusa' && nc.severity === 'ALTA')).length,
    openCorrectiveActions: correctiveActions.filter(
      (ca) => ca.status !== 'verificata_chiusa' && ca.status !== 'annullata'
    ).length,
    overdueCorrectiveActions: correctiveActions.filter((ca) => ca.isOverdue).length,
    overdueDeadlines: deadlines.filter((d) => d.urgency === 'scaduta').length,
    dueSoonDeadlines: deadlines.filter((d) => d.urgency === 'in_scadenza').length,
    overdueSamplingReminders: samplingReminders.filter((r) => r.status === 'scaduto').length,
    dueSoonSamplingReminders: samplingReminders.filter((r) => r.status === 'in_scadenza').length,
    analyticalPositivesTotal: analyticalHistory.filter((r) => r.esitoConformita === 'superamento').length,
    analyticalSamplesTotal: analyticalHistory.length,
    issuedDvrCount: store.dvrRevisions.filter((r) => r.stato === 'emesso').length,
    maintenanceEntriesCount: maintenanceRegister.length,
    surveysByIstisanLevel
  };

  return {
    surveyIndex,
    facilities,
    clients,
    nonConformities,
    correctiveActions,
    samplingReminders,
    analyticalHistory,
    maintenanceRegister,
    deadlines,
    calendarGroups,
    dashboardMetrics
  };
}

/**
 * Confronta due sopralluoghi (tipicamente consecutivi sulla stessa struttura) calcolando i delta oggettivi (#4).
 */
export function compareConsecutiveSurveys(
  olderRaw: VracuChecklistData,
  newerRaw: VracuChecklistData,
  store: ManagementOverlayStore,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): SurveyComparisonDelta {
  const index = buildSurveyIndexItems([olderRaw, newerRaw], store, undefined, thresholds);
  const olderSurvey = index.find((s) => s.surveyId === olderRaw.surveyId) || index[0];
  const newerSurvey = index.find((s) => s.surveyId === newerRaw.surveyId) || index[index.length - 1];

  const daysBetween = diffDaysBetweenIso(olderSurvey.dataSopralluogo, newerSurvey.dataSopralluogo);

  const olderNoCodes = new Set(
    Object.entries(olderRaw.frAnswers || {})
      .filter(([, ans]) => ans?.risposta === 'NO')
      .map(([code]) => code)
  );
  const newerNoCodes = new Set(
    Object.entries(newerRaw.frAnswers || {})
      .filter(([, ans]) => ans?.risposta === 'NO')
      .map(([code]) => code)
  );

  const resolvedFrCodes = Array.from(olderNoCodes).filter((c) => !newerNoCodes.has(c)).sort();
  const newFrCodes = Array.from(newerNoCodes).filter((c) => !olderNoCodes.has(c)).sort();
  const persistentFrCodes = Array.from(newerNoCodes).filter((c) => olderNoCodes.has(c)).sort();

  const olderNcs = extractNonConformitiesRegister([olderRaw], store, thresholds);
  const newerNcs = extractNonConformitiesRegister([newerRaw], store, thresholds);
  const olderNcTitles = new Set(olderNcs.map((n) => n.title));
  const newerNcTitles = new Set(newerNcs.map((n) => n.title));
  const resolvedNcSummaries = Array.from(olderNcTitles).filter((t) => !newerNcTitles.has(t));
  const newNcSummaries = Array.from(newerNcTitles).filter((t) => !olderNcTitles.has(t));

  const levelRank: Record<IstisanRiskLevel, number | null> = {
    BASSO: 1,
    MEDIO: 2,
    ALTO: 3,
    ELEVATO: 4,
    INCOMPLETO: null
  };
  const oldRank = levelRank[olderSurvey.istisanLevel];
  const newRank = levelRank[newerSurvey.istisanLevel];
  let istisanTrend: SurveyComparisonDelta['istisanTrend'] = 'NON_CONFRONTABILE';
  if (oldRank !== null && newRank !== null) {
    if (newRank < oldRank) istisanTrend = 'MIGLIORATO';
    else if (newRank > oldRank) istisanTrend = 'PEGGIORATO';
    else if (olderSurvey.istisanScore !== null && newerSurvey.istisanScore !== null) {
      if (newerSurvey.istisanScore < olderSurvey.istisanScore) istisanTrend = 'MIGLIORATO';
      else if (newerSurvey.istisanScore > olderSurvey.istisanScore) istisanTrend = 'PEGGIORATO';
      else istisanTrend = 'STABILE';
    } else {
      istisanTrend = 'STABILE';
    }
  }

  const deltaIstisanScore =
    olderSurvey.istisanScore !== null && newerSurvey.istisanScore !== null
      ? newerSurvey.istisanScore - olderSurvey.istisanScore
      : null;

  const deltaLegionellaMaxUfcL =
    olderSurvey.legionellaMaxUfcL !== null && newerSurvey.legionellaMaxUfcL !== null
      ? newerSurvey.legionellaMaxUfcL - olderSurvey.legionellaMaxUfcL
      : null;

  const deltaFrAfNo = newerSurvey.afNoCount - olderSurvey.afNoCount;
  const deltaFrAcNo = newerSurvey.acNoCount - olderSurvey.acNoCount;
  const deltaTempOutOfRange = newerSurvey.tempOutOfRangeCount - olderSurvey.tempOutOfRangeCount;
  const deltaRecircOutOfRange = newerSurvey.recircOutOfRangeCount - olderSurvey.recircOutOfRangeCount;
  const deltaDeadLegs = newerSurvey.deadLegsCount - olderSurvey.deadLegsCount;
  const deltaTmvCriticalDevices = newerSurvey.tmvCriticalDevices - olderSurvey.tmvCriticalDevices;
  const deltaLegionellaPositives = newerSurvey.legionellaPositivesCount - olderSurvey.legionellaPositivesCount;
  const deltaLeadExceedances = newerSurvey.leadExceedancesCount - olderSurvey.leadExceedancesCount;
  const deltaNcCount = newerSurvey.ncCount - olderSurvey.ncCount;
  const deltaCorrectiveActions = newerSurvey.correctiveActionsCount - olderSurvey.correctiveActionsCount;

  const summaryNotes: string[] = [];
  if (resolvedFrCodes.length > 0) {
    summaryNotes.push(`Risolti ${resolvedFrCodes.length} fattori di rischio All. 12 (${resolvedFrCodes.join(', ')}).`);
  }
  if (newFrCodes.length > 0) {
    summaryNotes.push(`Emersi ${newFrCodes.length} nuovi fattori di rischio All. 12 (${newFrCodes.join(', ')}).`);
  }
  if (deltaTempOutOfRange < 0) {
    summaryNotes.push(`Ridotte le anomalie termiche ai terminali (${deltaTempOutOfRange}).`);
  } else if (deltaTempOutOfRange > 0) {
    summaryNotes.push(`Aumentate le anomalie termiche ai terminali (+${deltaTempOutOfRange}).`);
  }
  if (deltaLegionellaPositives < 0) {
    summaryNotes.push(`Diminuiti i campioni positivi Legionella (${deltaLegionellaPositives}).`);
  } else if (deltaLegionellaPositives > 0) {
    summaryNotes.push(`Aumentati i campioni positivi Legionella (+${deltaLegionellaPositives}).`);
  }
  if (summaryNotes.length === 0) {
    summaryNotes.push('Nessuna variazione quantitativa rilevata tra i due sopralluoghi confrontati.');
  }

  return {
    olderSurvey,
    newerSurvey,
    daysBetween,
    deltaFrAfNo,
    deltaFrAcNo,
    deltaIstisanScore,
    istisanTrend,
    deltaTempOutOfRange,
    deltaRecircOutOfRange,
    deltaDeadLegs,
    deltaTmvCriticalDevices,
    deltaLegionellaPositives,
    deltaLegionellaMaxUfcL,
    deltaLeadExceedances,
    deltaNcCount,
    deltaCorrectiveActions,
    resolvedFrCodes,
    newFrCodes,
    persistentFrCodes,
    resolvedNcSummaries,
    newNcSummaries,
    summaryNotes
  };
}

/**
 * Costruisce il Report Riepilogativo per Cliente (#13) aggregando impianti, sopralluoghi,
 * NC, azioni correttive, scadenze, campionamenti, analitica, manutenzioni e revisioni DVR.
 */
export function buildClientSummaryReport(
  clientId: string,
  registry: ReturnType<typeof buildClientAndFacilityRegistry>,
  dvrRevisions: DvrRevisionRecord[],
  generatedAtIso: string
): ClientSummaryReport | null {
  const client = registry.clients.find((c) => c.clientId === clientId);
  if (!client) return null;

  const facilities = registry.facilities.filter((f) => f.clientId === clientId);
  const surveys = registry.surveyIndex.filter((s) => s.clientId === clientId);
  const openNonConformities = registry.nonConformities.filter(
    (nc) => nc.clientId === clientId && nc.status !== 'chiusa'
  );
  const openCorrectiveActions = registry.correctiveActions.filter(
    (ca) => ca.clientId === clientId && ca.status !== 'verificata_chiusa' && ca.status !== 'annullata'
  );
  const upcomingDeadlines = registry.deadlines.filter((d) => d.clientId === clientId && d.urgency !== 'completata');
  const samplingReminders = registry.samplingReminders.filter((r) => r.clientId === clientId);
  const recentAnalyticalRows = registry.analyticalHistory.filter((r) => r.clientId === clientId);
  const recentMaintenanceEntries = registry.maintenanceRegister.filter((m) => m.clientId === clientId);
  const latestDvrRevisions = dvrRevisions
    .filter((r) => r.clientId === clientId)
    .sort((a, b) => (b.dataEmissione || '').localeCompare(a.dataEmissione || ''));

  const legRows = recentAnalyticalRows.filter((r) => r.parameterGroup === 'LEGIONELLA');
  const pbRows = recentAnalyticalRows.filter((r) => r.parameterGroup === 'PIOMBO');

  return {
    generatedAt: generatedAtIso,
    client,
    facilities,
    surveys,
    openNonConformities,
    openCorrectiveActions,
    upcomingDeadlines,
    samplingReminders,
    recentAnalyticalRows,
    recentMaintenanceEntries,
    latestDvrRevisions,
    kpis: {
      totalFacilities: facilities.length,
      totalSurveys: surveys.length,
      openNcCount: registerCards(openNonConformities).length,
      criticalNcCount: registerCards(openNonConformities.filter((nc) => nc.severity === 'ALTA')).length,
      openActionsCount: openCorrectiveActions.length,
      overdueActionsCount: openCorrectiveActions.filter((ca) => ca.isOverdue).length,
      overdueDeadlinesCount: upcomingDeadlines.filter((d) => d.urgency === 'scaduta').length,
      legionellaSamplesTotal: legRows.length,
      legionellaPositivesTotal: legRows.filter((r) => r.esitoConformita === 'superamento').length,
      leadSamplesTotal: pbRows.length,
      leadExceedancesTotal: pbRows.filter((r) => r.esitoConformita === 'superamento').length,
      activeDvrIssuedCount: latestDvrRevisions.filter((r) => r.stato === 'emesso').length
    }
  };
}

/**
 * Calcola il codice progressivo per la prossima revisione DVR di una struttura (Rev. 00, Rev. 01, ...).
 */
export function computeNextDvrRevisionCode(
  facilityId: string,
  existingRevisions: DvrRevisionRecord[]
): string {
  const facRevs = existingRevisions.filter((r) => r.facilityId === facilityId);
  let maxNum = -1;
  for (const rev of facRevs) {
    const m = (rev.revisionCode || '').match(/(\d+)/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `Rev. ${String(next).padStart(2, '0')}`;
}

/**
 * Crea una voce strutturata nella cronologia modifiche e interventi.
 */
export function createAuditEntry(input: {
  category: ManagementAuditCategory;
  action: string;
  summary: string;
  actor?: string;
  clientId?: string;
  facilityId?: string;
  surveyId?: string;
  timestamp?: string;
}): ManagementAuditEntry {
  return {
    id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: input.timestamp || new Date().toISOString(),
    category: input.category,
    action: input.action,
    summary: input.summary,
    actor: input.actor?.trim() || 'Tecnico / Operatore VRACU',
    clientId: input.clientId,
    facilityId: input.facilityId,
    surveyId: input.surveyId
  };
}

/**
 * Calcola in modo deterministico l'impatto della cancellazione di uno, più o tutti i sopralluoghi
 * sull'archivio locale, sullo store gestionale (NC, note, azioni, revisioni DVR, manutenzioni orfane)
 * e sugli snapshot di recupero.
 */
export function computeArchiveDeletionImpact(params: {
  mode: ArchiveDeletionMode;
  targetSurveyIds: string[];
  allSurveys: VracuChecklistData[];
  activeSurveyId?: string;
  store: ManagementOverlayStore;
  snapshots?: VracuSnapshot[];
}): ArchiveDeletionImpact {
  const uniqueSurveys = deduplicateSurveys(params.allSurveys);
  const targetSet =
    params.mode === 'clear_all'
      ? new Set(uniqueSurveys.map((s) => s.surveyId || '').filter(Boolean))
      : new Set((params.targetSurveyIds || []).filter(Boolean));

  const targetSurveys = uniqueSurveys.filter((s) => !!s.surveyId && targetSet.has(s.surveyId));
  const remainingSurveys =
    params.mode === 'clear_all'
      ? []
      : uniqueSurveys.filter((s) => !s.surveyId || !targetSet.has(s.surveyId));

  const targetSurveyLabels = targetSurveys.map((s) => ({
    id: s.surveyId || '',
    title: s.general?.denominazione?.trim() || 'Sopralluogo senza denominazione',
    date: s.general?.dataSopralluogo || 'Data n.d.',
    clientName: s.general?.committente?.trim() || 'Committente non specificato'
  }));

  const matchesTargetPrefix = (key: string): boolean => {
    if (params.mode === 'clear_all') return true;
    const sepIdx = key.indexOf('::');
    if (sepIdx <= 0) return false;
    return targetSet.has(key.slice(0, sepIdx));
  };

  let ncOverlaysCount = 0;
  let ncProgressNotesCount = 0;
  for (const [k, ov] of Object.entries(params.store.nonConformityOverlays || {})) {
    if (matchesTargetPrefix(k)) {
      ncOverlaysCount++;
      ncProgressNotesCount += Array.isArray(ov?.progressNotes) ? ov.progressNotes.length : 0;
    }
  }

  let correctiveActionOverlaysCount = 0;
  for (const k of Object.keys(params.store.correctiveActionOverlays || {})) {
    if (matchesTargetPrefix(k)) {
      correctiveActionOverlaysCount++;
    }
  }

  const remainingClientIds = new Set<string>();
  const remainingFacilityIds = new Set<string>();
  for (const s of remainingSurveys) {
    const cid = deriveClientId(s);
    const fid = deriveFacilityId(s, cid);
    remainingClientIds.add(cid);
    remainingFacilityIds.add(fid);
  }

  const dvrRevisionsCount =
    params.mode === 'clear_all'
      ? (params.store.dvrRevisions || []).length
      : (params.store.dvrRevisions || []).filter(
          (r) => targetSet.has(r.surveyId) || !remainingFacilityIds.has(r.facilityId)
        ).length;

  const affectedClientIds = new Set<string>();
  const affectedFacilityIds = new Set<string>();
  for (const s of targetSurveys) {
    const cid = deriveClientId(s);
    const fid = deriveFacilityId(s, cid);
    affectedClientIds.add(cid);
    affectedFacilityIds.add(fid);
  }

  const orphanedClientIds = new Set<string>();
  const orphanedFacilityIds = new Set<string>();
  if (params.mode === 'clear_all') {
    for (const cid of affectedClientIds) orphanedClientIds.add(cid);
    for (const cid of Object.keys(params.store.clientOverrides || {})) orphanedClientIds.add(cid);
    for (const fid of affectedFacilityIds) orphanedFacilityIds.add(fid);
    for (const fid of Object.keys(params.store.facilityOverrides || {})) orphanedFacilityIds.add(fid);
  } else {
    for (const cid of affectedClientIds) {
      if (!remainingClientIds.has(cid)) orphanedClientIds.add(cid);
    }
    for (const fid of affectedFacilityIds) {
      if (!remainingFacilityIds.has(fid)) orphanedFacilityIds.add(fid);
    }
  }

  const orphanedMaintenanceCount =
    params.mode === 'clear_all'
      ? (params.store.maintenanceEntries || []).length
      : (params.store.maintenanceEntries || []).filter(
          (m) =>
            (!!m.surveyId && targetSet.has(m.surveyId)) ||
            !remainingFacilityIds.has(m.facilityId)
        ).length;

  const snapshots = params.snapshots || [];
  const snapshotsCount =
    params.mode === 'clear_all'
      ? snapshots.length
      : snapshots.filter((snap) => !!snap.data?.surveyId && targetSet.has(snap.data.surveyId)).length;

  const affectsActiveSurvey =
    params.mode === 'clear_all'
      ? uniqueSurveys.length > 0
      : !!params.activeSurveyId && targetSet.has(params.activeSurveyId);

  return {
    mode: params.mode,
    targetSurveyIds: Array.from(targetSet),
    targetSurveyLabels,
    surveysCount: targetSurveys.length,
    affectsActiveSurvey,
    remainingSurveysCount: remainingSurveys.length,
    ncOverlaysCount,
    ncProgressNotesCount,
    correctiveActionOverlaysCount,
    dvrRevisionsCount,
    orphanedMaintenanceCount,
    orphanedFacilitiesCount: orphanedFacilityIds.size,
    orphanedClientsCount: orphanedClientIds.size,
    snapshotsCount
  };
}

/**
 * Ripulisce in modo deterministico lo store gestionale dopo la rimozione di uno, più o tutti
 * i sopralluoghi: elimina overlay NC/note, tracciamento azioni correttive, revisioni DVR e
 * metadati/manutenzioni di strutture o clienti divenuti orfani (privi di sopralluoghi residui).
 */
export function pruneManagementStoreForDeletedSurveys(params: {
  mode: ArchiveDeletionMode;
  targetSurveyIds: string[];
  targetSurveyLabels?: { id: string; title: string; date: string; clientName: string }[];
  allSurveys: VracuChecklistData[];
  store: ManagementOverlayStore;
  actor?: string;
  timestampIso?: string;
  maxAuditEntries?: number;
}): ManagementOverlayStore {
  if (params.mode === 'clear_all') {
    return createEmptyManagementStore();
  }

  const uniqueSurveys = deduplicateSurveys(params.allSurveys);
  const targetSet = new Set((params.targetSurveyIds || []).filter(Boolean));
  if (targetSet.size === 0) return params.store;

  const remainingSurveys = uniqueSurveys.filter((s) => !s.surveyId || !targetSet.has(s.surveyId));
  const remainingClientIds = new Set<string>();
  const remainingFacilityIds = new Set<string>();
  for (const s of remainingSurveys) {
    const cid = deriveClientId(s);
    const fid = deriveFacilityId(s, cid);
    remainingClientIds.add(cid);
    remainingFacilityIds.add(fid);
  }

  const matchesTargetPrefix = (key: string): boolean => {
    const sepIdx = key.indexOf('::');
    if (sepIdx <= 0) return false;
    return targetSet.has(key.slice(0, sepIdx));
  };

  const nextNcOverlays: Record<string, NonConformityOverlay> = {};
  for (const [k, ov] of Object.entries(params.store.nonConformityOverlays || {})) {
    if (!matchesTargetPrefix(k)) {
      nextNcOverlays[k] = ov;
    }
  }

  const nextCaOverlays: Record<string, CorrectiveActionOverlay> = {};
  for (const [k, ov] of Object.entries(params.store.correctiveActionOverlays || {})) {
    if (!matchesTargetPrefix(k)) {
      nextCaOverlays[k] = ov;
    }
  }

  const nextDvrRevisions = (params.store.dvrRevisions || []).filter(
    (r) => !targetSet.has(r.surveyId) && remainingFacilityIds.has(r.facilityId)
  );

  const nextFacilityOverrides: Record<string, FacilityMetadataOverride> = {};
  for (const [fid, ov] of Object.entries(params.store.facilityOverrides || {})) {
    if (remainingFacilityIds.has(fid)) {
      nextFacilityOverrides[fid] = ov;
    }
  }

  const nextClientOverrides: Record<string, ClientMetadataOverride> = {};
  for (const [cid, ov] of Object.entries(params.store.clientOverrides || {})) {
    if (remainingClientIds.has(cid)) {
      nextClientOverrides[cid] = ov;
    }
  }

  const nextMaintenanceEntries = (params.store.maintenanceEntries || []).filter(
    (m) => (!m.surveyId || !targetSet.has(m.surveyId)) && remainingFacilityIds.has(m.facilityId)
  );

  // Se non restano sopralluoghi residui, azzera anche il resto dello store mantenendo l'archivio pulito
  if (remainingSurveys.length === 0) {
    return createEmptyManagementStore();
  }

  const labels = params.targetSurveyLabels || [];
  const summary =
    targetSet.size === 1
      ? `Eliminato definitivamente il sopralluogo "${labels[0]?.title || Array.from(targetSet)[0]}" (${labels[0]?.date || 'n.d.'}) e tutti i dati gestionali collegati.`
      : `Eliminati definitivamente ${targetSet.size} sopralluoghi dall'archivio locale con pulizia a cascata dei dati gestionali collegati.`;

  const auditEntry = createAuditEntry({
    category: 'SOPRALLUOGO',
    action: targetSet.size === 1 ? 'Eliminazione sopralluogo e dati collegati' : `Eliminazione multipla (${targetSet.size} fascicoli)`,
    summary,
    actor: params.actor,
    timestamp: params.timestampIso
  });

  const maxAudit = params.maxAuditEntries ?? 300;
  return {
    version: 1,
    clientOverrides: nextClientOverrides,
    facilityOverrides: nextFacilityOverrides,
    nonConformityOverlays: nextNcOverlays,
    correctiveActionOverlays: nextCaOverlays,
    maintenanceEntries: nextMaintenanceEntries,
    dvrRevisions: nextDvrRevisions,
    auditLog: [auditEntry, ...(params.store.auditLog || [])].slice(0, maxAudit)
  };
}

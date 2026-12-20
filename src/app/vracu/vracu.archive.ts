import { parseDataUrl, type OfflineExportBundle } from './vracu.indexeddb';
import { sanitizeAlertThresholds } from './vracu.logic';
import { sanitizeManagementStore } from './management/vracu-management.logic';
import type { ArchivedSurveySummary, VracuChecklistData } from './vracu.types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validId(id: unknown): id is string {
  return typeof id === 'string' && !!id.trim() && !id.includes('::') && !Object.hasOwn(Object.prototype, id);
}

function validateImage(value: unknown, description: string): void {
  if (typeof value !== 'string' || !value.startsWith('data:image/') || !parseDataUrl(value)?.bytes.length) {
    throw new Error(`${description} mancante o illeggibile. Controllare gli allegati del fascicolo.`);
  }
}

/** Check both the on-disk and visible index before rebuilding summaries for an export. */
export function verifyArchiveIndex(index: ArchivedSurveySummary[], surveys: Map<string, VracuChecklistData>): void {
  if (!Array.isArray(index)) throw new Error('Indice dell’archivio non valido.');
  const ids = new Set<string>();
  for (const summary of index) {
    const survey = surveys.get(summary?.id);
    if (!survey || ids.has(summary.id)) {
      throw new Error(`Fascicolo mancante o duplicato nell’archivio (${summary?.id || 'senza codice'}).`);
    }
    ids.add(summary.id);
    if (summary.photosCount != null && summary.photosCount !== (survey.photos?.length ?? 0)) {
      throw new Error(`Numero di fotografie incongruente nel fascicolo ${summary.id}.`);
    }
  }
}

/** The index and counts are checks, never the source of the restored summaries or sync jobs. */
export function validateArchive(raw: unknown) {
  if (!isRecord(raw) || !isRecord(raw['surveys']) ||
      (raw['formatVersion'] !== undefined && raw['formatVersion'] !== 2 && raw['formatVersion'] !== 3) ||
      (raw['format'] !== undefined && raw['format'] !== 'VRACU_OFFLINE_PACKAGE')) {
    throw new Error('Formato o versione archivio VRACU non supportati.');
  }
  const input = raw as unknown as OfflineExportBundle;
  const surveys = new Map<string, VracuChecklistData>();
  let photosCount = 0;
  let signaturesCount = 0;
  for (const [id, item] of Object.entries(input.surveys)) {
    if (!validId(id) || !isRecord(item?.general) || !isRecord(item?.frAnswers) ||
        typeof item.general.denominazione !== 'string' ||
        ![item.coldWater, item.hotWater, item.coolingTowers, item.aeraulic, item.sez7Answers,
          item.sez9Components, item.ricircoloFooter, item.legionellaHeader, item.firme].every(isRecord) ||
        ![item.temperatureRows, item.portataRows, item.filtriRows, item.disinfettanteRows,
          item.ramiMortiRows, item.ricircoloRows, item.altreMisureRows, item.legionellaRows, item.naCommitments,
          item.leadRows ?? [], item.selectedCorrectiveActions ?? []]
          .every((rows) => Array.isArray(rows) && rows.every(isRecord)) ||
        (item.pdfExcluded != null && (!Array.isArray(item.pdfExcluded) ||
          item.pdfExcluded.some((entry) => typeof entry !== 'string'))) ||
        (item.surveyId != null && item.surveyId !== id) ||
        (item.photos != null && !Array.isArray(item.photos))) {
      throw new Error(`Dati o identificativo non validi nel fascicolo ${id}.`);
    }
    const photoIds = new Set<string>();
    for (const photo of item.photos ?? []) {
      if (!validId(photo?.id) || photoIds.has(photo.id)) throw new Error(`Identificativo foto mancante o duplicato in ${id}.`);
      validateImage(photo.dataUrl, `Foto ${photo.id} del fascicolo ${id}`);
      photoIds.add(photo.id);
      photosCount++;
    }
    for (const signature of [item.firme?.tecnicoFirmaDataUrl, item.firme?.referenteFirmaDataUrl]) {
      if (signature == null || signature === '') continue;
      validateImage(signature, `Firma del fascicolo ${id}`);
      signaturesCount++;
    }
    surveys.set(id, { ...item, surveyId: id });
  }
  if (!surveys.size) throw new Error('L’archivio non contiene alcun fascicolo.');
  verifyArchiveIndex(input.archiveIndex ?? [], surveys);
  if (input.activeSurveyId != null && !surveys.has(input.activeSurveyId)) {
    throw new Error('Il fascicolo attivo manca nell’archivio.');
  }
  const counts = input.stats;
  if ((input.formatVersion === 3 && !counts) || (counts && (counts.surveysCount !== surveys.size ||
      counts.photosCount !== photosCount || counts.signaturesCount !== signaturesCount))) {
    throw new Error('Conteggi di fascicoli, foto o firme incoerenti. Verificare il backup.');
  }
  const prefs = input.alertThresholds;
  const alertThresholds = prefs === undefined ? undefined : sanitizeAlertThresholds(prefs);
  if (alertThresholds && (!isRecord(prefs) || Object.entries(alertThresholds).some(([key, value]) => prefs[key] !== value))) {
    throw new Error('Soglie di allerta incomplete o fuori intervallo.');
  }
  const store = input.managementStore;
  if (store !== undefined && (store?.version !== 1 ||
      ![store.clientOverrides, store.facilityOverrides, store.nonConformityOverlays, store.correctiveActionOverlays]
        .every((map) => isRecord(map) && Object.values(map).every(isRecord)) ||
      ![store.maintenanceEntries, store.dvrRevisions, store.auditLog]
        .every((entries) => Array.isArray(entries) && entries.every(isRecord)))) {
    throw new Error('Dati gestionali incompleti o non validi.');
  }
  return {
    surveys,
    activeSurveyId: input.activeSurveyId,
    alertThresholds,
    managementStore: store === undefined ? undefined : sanitizeManagementStore(store)
  };
}

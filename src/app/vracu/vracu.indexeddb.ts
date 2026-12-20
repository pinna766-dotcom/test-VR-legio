import {
  AlertThresholdsPreferences,
  ArchivedSurveySummary,
  VracuChecklistData,
  VracuPhoto,
  VracuSnapshot
} from './vracu.types';
import { ManagementOverlayStore } from './management/vracu-management.types';

export const VRACU_IDB_NAME = 'vracu_offline_db';
export const VRACU_IDB_VERSION = 1;

export const IDB_STORES = {
  ASSESSMENTS: 'assessments',
  MEDIA: 'media',
  SNAPSHOTS: 'snapshots',
  SYNC_QUEUE: 'syncQueue',
  META: 'meta'
} as const;

export const IDB_ASSET_PREFIX = 'idb://media/';

export type OfflineSyncStatus = 'synced' | 'pending' | 'offline_only' | 'error';

export type MediaAssetKind = 'photo' | 'signature_tecnico' | 'signature_referente';

export interface StoredMediaAsset {
  assetKey: string;
  surveyId: string;
  kind: MediaAssetKind;
  photoId?: string;
  mimeType: string;
  byteSize: number;
  blob?: Blob;
  /** Portable base64 dataUrl fallback when structured Blob cloning is unavailable */
  dataUrlFallback?: string;
  caption?: string;
  sectionRef?: string;
  componentLabel?: string;
  timestamp?: string;
  updatedAt: string;
}

export interface StoredAssessmentRecord {
  surveyId: string;
  denominazione: string;
  committente: string;
  tecnico: string;
  dataSopralluogo: string;
  updatedAt: string;
  lastSyncedAt: string | null;
  syncStatus: OfflineSyncStatus;
  photosCount: number;
  hasTecnicoSignature: boolean;
  hasReferenteSignature: boolean;
  mediaKeys: string[];
  estimatedBytes: number;
  /** Dehydrated checklist payload (heavy photo/signature dataUrls replaced with idb://media/... keys) */
  data: VracuChecklistData;
}

export interface SyncQueueEntry {
  id: string;
  surveyId: string;
  operation: 'upsert_survey' | 'delete_survey';
  denominazione: string;
  photosCount: number;
  signaturesCount: number;
  createdAt: string;
  updatedAt: string;
  attempts: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  status: 'pending' | 'syncing' | 'error';
}

export interface OfflineStorageStats {
  supported: boolean;
  ready: boolean;
  assessmentsCount: number;
  photosCount: number;
  signaturesCount: number;
  snapshotsCount: number;
  pendingSyncCount: number;
  mediaTotalBytes: number;
  estimatedUsageBytes: number | null;
  estimatedQuotaBytes: number | null;
  persistedGranted: boolean | null;
  lastUpdatedAt: string;
}

export interface OfflineExportBundle {
  format: 'VRACU_OFFLINE_PACKAGE';
  formatVersion: 3;
  exportedAt: string;
  originOnline: boolean;
  activeSurveyId: string | null;
  archiveIndex: ArchivedSurveySummary[];
  surveys: Record<string, VracuChecklistData>;
  alertThresholds?: AlertThresholdsPreferences;
  managementStore?: ManagementOverlayStore;
  pendingSyncQueue: SyncQueueEntry[];
  stats: {
    surveysCount: number;
    photosCount: number;
    signaturesCount: number;
  };
}

export interface SyncQueueRunResult {
  syncedIds: string[];
  failedIds: string[];
  remainingCount: number;
  lastSyncedAt: string | null;
}

export interface LegacyLocalStorageSeed {
  currentSurvey?: VracuChecklistData | null;
  archivedSurveys?: ArchivedSurveySummary[];
  surveysById?: Record<string, VracuChecklistData>;
  snapshots?: VracuSnapshot[];
  alertThresholds?: AlertThresholdsPreferences | null;
  managementStore?: ManagementOverlayStore | null;
}

/**
 * Abstract key-value store adapter allowing the same persistence & sync logic
 * to run natively on browser IndexedDB and deterministically in Node unit tests.
 */
export interface VracuPersistenceBackend {
  readonly isSupported: boolean;
  open(): Promise<void>;
  getAssessment(surveyId: string): Promise<StoredAssessmentRecord | null>;
  getAllAssessments(): Promise<StoredAssessmentRecord[]>;
  putAssessment(record: StoredAssessmentRecord): Promise<void>;
  commitAssessment(record: StoredAssessmentRecord, assets: StoredMediaAsset[], options: { markActive?: boolean; enqueueSync?: boolean }, keepMediaKeys?: string[]): Promise<void>;
  deleteAssessment(surveyId: string): Promise<void>;
  clearAssessments(): Promise<void>;

  getMediaBySurvey(surveyId: string): Promise<StoredMediaAsset[]>;
  getAllMedia(): Promise<StoredMediaAsset[]>;
  replaceMediaForSurvey(surveyId: string, assets: StoredMediaAsset[]): Promise<void>;
  deleteMediaForSurvey(surveyId: string): Promise<void>;
  clearMedia(): Promise<void>;

  getAllSnapshots(): Promise<VracuSnapshot[]>;
  putSnapshot(snapshot: VracuSnapshot): Promise<void>;
  replaceAllSnapshots(snapshots: VracuSnapshot[]): Promise<void>;
  deleteSnapshot(id: string): Promise<void>;
  clearSnapshots(): Promise<void>;

  getAllSyncQueue(): Promise<SyncQueueEntry[]>;
  putSyncQueueEntry(entry: SyncQueueEntry): Promise<void>;
  deleteSyncQueueEntry(id: string): Promise<void>;
  clearSyncQueue(): Promise<void>;

  getMeta<T>(key: string): Promise<T | null>;
  putMeta<T>(key: string, value: T): Promise<void>;
  deleteMeta(key: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// PURE MEDIA SERIALIZATION HELPERS (Images & Signature Canvas Data <-> Blobs)
// ---------------------------------------------------------------------------

export function isDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:');
}

export function isIdbAssetRef(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(IDB_ASSET_PREFIX);
}

export function buildMediaAssetKey(
  surveyId: string,
  kind: MediaAssetKind,
  photoId?: string
): string {
  if (kind === 'photo') {
    return `${surveyId}::photo::${photoId || 'unnamed'}`;
  }
  return `${surveyId}::${kind}`;
}

export function parseDataUrl(dataUrl: string): { mimeType: string; bytes: Uint8Array } | null {
  if (!isDataUrl(dataUrl)) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;

  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const isBase64 = header.includes(';base64');
  const mimeType = header.split(';')[0] || 'application/octet-stream';

  try {
    if (isBase64) {
      let binaryStr = '';
      if (typeof atob === 'function') {
        binaryStr = atob(payload);
      } else if (typeof Buffer !== 'undefined') {
        const buf = Buffer.from(payload, 'base64');
        return { mimeType, bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
      } else {
        return null;
      }
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      return { mimeType, bytes };
    }

    const decoded = decodeURIComponent(payload);
    const bytes = new TextEncoder().encode(decoded);
    return { mimeType, bytes };
  } catch {
    return null;
  }
}

export function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string; byteSize: number } | null {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return null;
  if (typeof Blob === 'undefined') return null;
  const copy = new Uint8Array(parsed.bytes.byteLength);
  copy.set(parsed.bytes);
  const blob = new Blob([copy.buffer], { type: parsed.mimeType });
  return {
    blob,
    mimeType: parsed.mimeType,
    byteSize: parsed.bytes.byteLength
  };
}

export async function blobToDataUrl(blob: Blob, fallbackMime = 'image/png'): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error || new Error('FileReader blob conversion failed'));
      reader.readAsDataURL(blob);
    });
  }

  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const mime = blob.type || fallbackMime;
  if (typeof Buffer !== 'undefined') {
    return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

/**
 * Separates heavy binary assets (photos & signature canvas PNG dataUrls) into
 * dedicated IndexedDB media Blob records while keeping a dehydrated copy of
 * the checklist JSON that references them via idb://media/<assetKey>.
 */
export function extractMediaAssetsFromSurvey(
  survey: VracuChecklistData,
  updatedAt = new Date().toISOString()
): {
  surveyId: string;
  dehydratedSurvey: VracuChecklistData;
  assets: StoredMediaAsset[];
  photosCount: number;
  hasTecnicoSignature: boolean;
  hasReferenteSignature: boolean;
} {
  const surveyId = survey.surveyId || `survey-${Date.now()}`;
  const clone = JSON.parse(JSON.stringify(survey)) as VracuChecklistData;
  clone.surveyId = surveyId;

  const assets: StoredMediaAsset[] = [];

  // 1. Photos
  const nextPhotos: VracuPhoto[] = [];
  for (const photo of clone.photos || []) {
    if (!photo) continue;
    const photoId = photo.id || `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const assetKey = buildMediaAssetKey(surveyId, 'photo', photoId);

    if (isDataUrl(photo.dataUrl)) {
      const converted = dataUrlToBlob(photo.dataUrl);
      assets.push({
        assetKey,
        surveyId,
        kind: 'photo',
        photoId,
        mimeType: converted?.mimeType || 'image/jpeg',
        byteSize: converted?.byteSize || photo.dataUrl.length,
        ...(converted ? { blob: converted.blob } : { dataUrlFallback: photo.dataUrl }),
        caption: photo.caption || '',
        sectionRef: photo.sectionRef || 'generale',
        componentLabel: photo.componentLabel || '',
        timestamp: photo.timestamp || '',
        updatedAt
      });
      nextPhotos.push({
        ...photo,
        id: photoId,
        dataUrl: `${IDB_ASSET_PREFIX}${assetKey}`
      });
    } else {
      nextPhotos.push({
        ...photo,
        id: photoId
      });
    }
  }
  clone.photos = nextPhotos;

  // 2. Technician signature canvas data
  let hasTecnicoSignature = false;
  if (clone.firme?.tecnicoFirmaDataUrl) {
    const raw = clone.firme.tecnicoFirmaDataUrl;
    if (isDataUrl(raw)) {
      const assetKey = buildMediaAssetKey(surveyId, 'signature_tecnico');
      const converted = dataUrlToBlob(raw);
      assets.push({
        assetKey,
        surveyId,
        kind: 'signature_tecnico',
        mimeType: converted?.mimeType || 'image/png',
        byteSize: converted?.byteSize || raw.length,
        ...(converted ? { blob: converted.blob } : { dataUrlFallback: raw }),
        updatedAt
      });
      clone.firme = {
        ...clone.firme,
        tecnicoFirmaDataUrl: `${IDB_ASSET_PREFIX}${assetKey}`
      };
      hasTecnicoSignature = true;
    } else if (isIdbAssetRef(raw)) {
      hasTecnicoSignature = true;
    }
  }

  // 3. Site Referent signature canvas data
  let hasReferenteSignature = false;
  if (clone.firme?.referenteFirmaDataUrl) {
    const raw = clone.firme.referenteFirmaDataUrl;
    if (isDataUrl(raw)) {
      const assetKey = buildMediaAssetKey(surveyId, 'signature_referente');
      const converted = dataUrlToBlob(raw);
      assets.push({
        assetKey,
        surveyId,
        kind: 'signature_referente',
        mimeType: converted?.mimeType || 'image/png',
        byteSize: converted?.byteSize || raw.length,
        ...(converted ? { blob: converted.blob } : { dataUrlFallback: raw }),
        updatedAt
      });
      clone.firme = {
        ...clone.firme,
        referenteFirmaDataUrl: `${IDB_ASSET_PREFIX}${assetKey}`
      };
      hasReferenteSignature = true;
    } else if (isIdbAssetRef(raw)) {
      hasReferenteSignature = true;
    }
  }

  return {
    surveyId,
    dehydratedSurvey: clone,
    assets,
    photosCount: nextPhotos.length,
    hasTecnicoSignature,
    hasReferenteSignature
  };
}

/**
 * Rehydrates a dehydrated assessment record by converting its stored Blob media
 * assets back into inline dataUrls so all UI components, canvases, PDF, Word,
 * HTML, and JSON exporters continue working seamlessly.
 */
export async function rehydrateSurveyWithMedia(
  dehydratedSurvey: VracuChecklistData,
  mediaAssets: StoredMediaAsset[]
): Promise<VracuChecklistData> {
  const clone = JSON.parse(JSON.stringify(dehydratedSurvey)) as VracuChecklistData;
  const mediaByKey = new Map<string, StoredMediaAsset>();
  for (const asset of mediaAssets || []) {
    if (asset?.assetKey) {
      mediaByKey.set(asset.assetKey, asset);
    }
  }

  const resolveAssetDataUrl = async (refOrValue: string): Promise<string> => {
    if (!isIdbAssetRef(refOrValue)) return refOrValue;
    const key = refOrValue.slice(IDB_ASSET_PREFIX.length);
    const asset = mediaByKey.get(key);
    if (!asset) return '';
    if (asset.blob) {
      try {
        return await blobToDataUrl(asset.blob, asset.mimeType);
      } catch {
        return asset.dataUrlFallback || '';
      }
    }
    return asset.dataUrlFallback || '';
  };

  if (Array.isArray(clone.photos) && clone.photos.length > 0) {
    const resolvedPhotos: VracuPhoto[] = [];
    for (const photo of clone.photos) {
      if (!photo) continue;
      const dataUrl = await resolveAssetDataUrl(photo.dataUrl || '');
      resolvedPhotos.push({
        ...photo,
        dataUrl
      });
    }
    clone.photos = resolvedPhotos;
  }

  if (clone.firme) {
    if (clone.firme.tecnicoFirmaDataUrl && isIdbAssetRef(clone.firme.tecnicoFirmaDataUrl)) {
      clone.firme.tecnicoFirmaDataUrl = await resolveAssetDataUrl(clone.firme.tecnicoFirmaDataUrl);
    }
    if (clone.firme.referenteFirmaDataUrl && isIdbAssetRef(clone.firme.referenteFirmaDataUrl)) {
      clone.firme.referenteFirmaDataUrl = await resolveAssetDataUrl(clone.firme.referenteFirmaDataUrl);
    }
  }

  return clone;
}

/**
 * Creates a lightweight copy suitable for localStorage fallback when localStorage
 * quota is exceeded (IndexedDB still preserves all binary photos & signatures).
 */
export function stripHeavyMediaForLocalStorageFallback(survey: VracuChecklistData): VracuChecklistData {
  const { dehydratedSurvey } = extractMediaAssetsFromSurvey(survey);
  return dehydratedSurvey;
}

/**
 * Copia leggera per la copia di sicurezza in localStorage quando IndexedDB è attivo:
 * niente foto e firme (restano in IndexedDB come riferimenti) e niente file Word/PDF
 * delle revisioni emesse (restano in IndexedDB). Evita di serializzare decine di MB a ogni modifica.
 */
export function buildLightLocalStorageMirror(survey: VracuChecklistData): VracuChecklistData {
  const light = stripHeavyMediaForLocalStorageFallback(survey);
  if (light.issuedRevisions?.length) {
    light.issuedRevisions = light.issuedRevisions.map((revision) => ({
      ...revision,
      wordBase64: '',
      pdfBase64: undefined
    }));
  }
  return light;
}

function mediaKeyFromReference(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith(IDB_ASSET_PREFIX) ? value.slice(IDB_ASSET_PREFIX.length) : null;
}

/** Chiavi dei file in IndexedDB a cui il fascicolo fa ancora riferimento (foto e firme non ricaricate). */
export function collectReferencedMediaKeys(survey: VracuChecklistData): string[] {
  const keys = new Set<string>();
  for (const photo of survey.photos || []) {
    const key = mediaKeyFromReference(photo?.dataUrl);
    if (key) keys.add(key);
  }
  for (const value of [survey.firme?.tecnicoFirmaDataUrl, survey.firme?.referenteFirmaDataUrl]) {
    const key = mediaKeyFromReference(value);
    if (key) keys.add(key);
  }
  return Array.from(keys);
}

/**
 * Se il fascicolo in memoria proviene dalla copia leggera (foto, firme o documenti emessi
 * sostituiti da riferimenti), recupera i contenuti completi dalla versione salvata in IndexedDB.
 * Restituisce lo stesso oggetto se non c'è nulla da recuperare.
 */
export function restoreStrippedContent(current: VracuChecklistData, stored: VracuChecklistData | null | undefined): VracuChecklistData {
  if (!stored || !current.surveyId || current.surveyId !== stored.surveyId) return current;
  let changed = false;

  const storedPhotos = new Map((stored.photos || []).filter(Boolean).map((photo) => [photo.id, photo]));
  const photos = (current.photos || []).map((photo) => {
    if (!photo || !mediaKeyFromReference(photo.dataUrl)) return photo;
    const full = storedPhotos.get(photo.id);
    if (full && isDataUrl(full.dataUrl)) {
      changed = true;
      return { ...photo, dataUrl: full.dataUrl };
    }
    return photo;
  });

  let firme = current.firme;
  if (firme && stored.firme) {
    const tecnico = mediaKeyFromReference(firme.tecnicoFirmaDataUrl) && isDataUrl(stored.firme.tecnicoFirmaDataUrl)
      ? stored.firme.tecnicoFirmaDataUrl : firme.tecnicoFirmaDataUrl;
    const referente = mediaKeyFromReference(firme.referenteFirmaDataUrl) && isDataUrl(stored.firme.referenteFirmaDataUrl)
      ? stored.firme.referenteFirmaDataUrl : firme.referenteFirmaDataUrl;
    if (tecnico !== firme.tecnicoFirmaDataUrl || referente !== firme.referenteFirmaDataUrl) {
      changed = true;
      firme = { ...firme, tecnicoFirmaDataUrl: tecnico, referenteFirmaDataUrl: referente };
    }
  }

  const storedRevisions = new Map((stored.issuedRevisions || []).map((revision) => [revision.id, revision]));
  const issuedRevisions = current.issuedRevisions?.map((revision) => {
    const full = storedRevisions.get(revision.id);
    if (!full) return revision;
    const needsWord = !revision.wordBase64 && !!full.wordBase64;
    const needsPdf = !revision.pdfBase64 && !!full.pdfBase64;
    if (!needsWord && !needsPdf) return revision;
    changed = true;
    return {
      ...revision,
      wordBase64: needsWord ? full.wordBase64 : revision.wordBase64,
      pdfBase64: needsPdf ? full.pdfBase64 : revision.pdfBase64
    };
  });

  if (!changed) return current;
  return { ...current, photos, firme, ...(issuedRevisions ? { issuedRevisions } : {}) };
}

// ---------------------------------------------------------------------------
// SYNC QUEUE COALESCING & PURE HELPERS
// ---------------------------------------------------------------------------

export function coalesceSyncQueueEntry(
  existingQueue: SyncQueueEntry[],
  input: {
    surveyId: string;
    operation: 'upsert_survey' | 'delete_survey';
    denominazione: string;
    photosCount: number;
    signaturesCount: number;
    nowIso?: string;
  }
): SyncQueueEntry {
  const now = input.nowIso || new Date().toISOString();
  const existing = existingQueue.find((e) => e.surveyId === input.surveyId);
  return {
    id: existing?.id || `sync_${input.surveyId}`,
    surveyId: input.surveyId,
    operation: input.operation,
    denominazione: input.denominazione || 'Sopralluogo senza nome',
    photosCount: input.photosCount,
    signaturesCount: input.signaturesCount,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    attempts: existing?.operation === input.operation ? existing.attempts : 0,
    lastAttemptAt: existing?.operation === input.operation ? existing.lastAttemptAt : null,
    lastError: null,
    status: 'pending'
  };
}

function buildAssessmentQueueEntry(record: StoredAssessmentRecord, queue: SyncQueueEntry[]): SyncQueueEntry {
  return coalesceSyncQueueEntry(queue, {
    surveyId: record.surveyId,
    operation: 'upsert_survey',
    denominazione: record.denominazione,
    photosCount: record.photosCount,
    signaturesCount: Number(record.hasTecnicoSignature) + Number(record.hasReferenteSignature),
    nowIso: record.updatedAt
  });
}

export function buildOfflineExportBundle(params: {
  activeSurveyId: string | null;
  archiveIndex: ArchivedSurveySummary[];
  surveys: VracuChecklistData[];
  alertThresholds?: AlertThresholdsPreferences;
  managementStore?: ManagementOverlayStore;
  pendingSyncQueue: SyncQueueEntry[];
  originOnline: boolean;
  exportedAt?: string;
}): OfflineExportBundle {
  const surveysMap: Record<string, VracuChecklistData> = {};
  let photosCount = 0;
  let signaturesCount = 0;

  for (const survey of params.surveys) {
    if (!survey) continue;
    const id = survey.surveyId || `survey-${Object.keys(surveysMap).length + 1}`;
    surveysMap[id] = survey;
    photosCount += survey.photos?.length || 0;
    if (survey.firme?.tecnicoFirmaDataUrl) signaturesCount++;
    if (survey.firme?.referenteFirmaDataUrl) signaturesCount++;
  }

  return {
    format: 'VRACU_OFFLINE_PACKAGE',
    formatVersion: 3,
    exportedAt: params.exportedAt || new Date().toISOString(),
    originOnline: params.originOnline,
    activeSurveyId: params.activeSurveyId,
    archiveIndex: params.archiveIndex,
    surveys: surveysMap,
    ...(params.alertThresholds ? { alertThresholds: params.alertThresholds } : {}),
    ...(params.managementStore ? { managementStore: params.managementStore } : {}),
    pendingSyncQueue: params.pendingSyncQueue,
    stats: {
      surveysCount: Object.keys(surveysMap).length,
      photosCount,
      signaturesCount
    }
  };
}

// ---------------------------------------------------------------------------
// NATIVE BROWSER INDEXEDDB BACKEND
// ---------------------------------------------------------------------------

function idbRequestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

function idbTxComplete(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export class BrowserIndexedDbBackend implements VracuPersistenceBackend {
  private dbPromise: Promise<IDBDatabase> | null = null;

  get isSupported(): boolean {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  }

  async open(): Promise<void> {
    if (!this.isSupported) return;
    await this.getDb();
  }

  private getDb(): Promise<IDBDatabase> {
    if (!this.isSupported) {
      return Promise.reject(new Error('IndexedDB non disponibile in questo ambiente.'));
    }
    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(VRACU_IDB_NAME, VRACU_IDB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;

          if (!db.objectStoreNames.contains(IDB_STORES.ASSESSMENTS)) {
            const store = db.createObjectStore(IDB_STORES.ASSESSMENTS, { keyPath: 'surveyId' });
            store.createIndex('updatedAt', 'updatedAt', { unique: false });
            store.createIndex('syncStatus', 'syncStatus', { unique: false });
          }

          if (!db.objectStoreNames.contains(IDB_STORES.MEDIA)) {
            const store = db.createObjectStore(IDB_STORES.MEDIA, { keyPath: 'assetKey' });
            store.createIndex('surveyId', 'surveyId', { unique: false });
            store.createIndex('kind', 'kind', { unique: false });
          }

          if (!db.objectStoreNames.contains(IDB_STORES.SNAPSHOTS)) {
            const store = db.createObjectStore(IDB_STORES.SNAPSHOTS, { keyPath: 'id' });
            store.createIndex('timestamp', 'timestamp', { unique: false });
          }

          if (!db.objectStoreNames.contains(IDB_STORES.SYNC_QUEUE)) {
            const store = db.createObjectStore(IDB_STORES.SYNC_QUEUE, { keyPath: 'id' });
            store.createIndex('surveyId', 'surveyId', { unique: true });
            store.createIndex('status', 'status', { unique: false });
          }

          if (!db.objectStoreNames.contains(IDB_STORES.META)) {
            db.createObjectStore(IDB_STORES.META, { keyPath: 'key' });
          }
        };

        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          resolve(db);
        };

        request.onerror = () => {
          this.dbPromise = null;
          reject(request.error || new Error('Impossibile aprire il database IndexedDB VRACU.'));
        };
      });
    }
    return this.dbPromise;
  }

  async getAssessment(surveyId: string): Promise<StoredAssessmentRecord | null> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.ASSESSMENTS, 'readonly');
    const result = await idbRequestToPromise(tx.objectStore(IDB_STORES.ASSESSMENTS).get(surveyId));
    return (result as StoredAssessmentRecord | undefined) ?? null;
  }

  async getAllAssessments(): Promise<StoredAssessmentRecord[]> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.ASSESSMENTS, 'readonly');
    const result = await idbRequestToPromise(tx.objectStore(IDB_STORES.ASSESSMENTS).getAll());
    return (result as StoredAssessmentRecord[]) || [];
  }

  async commitAssessment(
    record: StoredAssessmentRecord,
    assets: StoredMediaAsset[],
    options: { markActive?: boolean; enqueueSync?: boolean },
    keepMediaKeys: string[] = []
  ): Promise<void> {
    const keep = new Set(keepMediaKeys);
    const db = await this.getDb();
    const tx = db.transaction([IDB_STORES.ASSESSMENTS, IDB_STORES.MEDIA, IDB_STORES.META, IDB_STORES.SYNC_QUEUE], 'readwrite');
    const complete = idbTxComplete(tx);
    const media = tx.objectStore(IDB_STORES.MEDIA);
    const queue = tx.objectStore(IDB_STORES.SYNC_QUEUE);
    try {
      const [oldKeys, oldQueue] = await Promise.all([
        idbRequestToPromise(media.index('surveyId').getAllKeys(IDBKeyRange.only(record.surveyId))),
        options.enqueueSync ? idbRequestToPromise(queue.getAll()) as Promise<SyncQueueEntry[]> : []
      ]);
      for (const key of oldKeys) if (!keep.has(String(key))) media.delete(key);
      for (const asset of assets) media.put(asset);
      tx.objectStore(IDB_STORES.ASSESSMENTS).put(record);
      if (options.markActive) tx.objectStore(IDB_STORES.META).put({ key: 'activeSurveyId', value: record.surveyId, updatedAt: record.updatedAt });
      if (options.enqueueSync) queue.put(buildAssessmentQueueEntry(record, oldQueue));
      await complete;
    } catch (error) {
      try { tx.abort(); } catch { /* The transaction may have already aborted. */ }
      await complete.catch(() => undefined);
      throw error;
    }
  }

  async putAssessment(record: StoredAssessmentRecord): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.ASSESSMENTS, 'readwrite');
    tx.objectStore(IDB_STORES.ASSESSMENTS).put(record);
    await idbTxComplete(tx);
  }

  async deleteAssessment(surveyId: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.ASSESSMENTS, 'readwrite');
    tx.objectStore(IDB_STORES.ASSESSMENTS).delete(surveyId);
    await idbTxComplete(tx);
  }

  async clearAssessments(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.ASSESSMENTS, 'readwrite');
    tx.objectStore(IDB_STORES.ASSESSMENTS).clear();
    await idbTxComplete(tx);
  }

  async getMediaBySurvey(surveyId: string): Promise<StoredMediaAsset[]> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.MEDIA, 'readonly');
    const idx = tx.objectStore(IDB_STORES.MEDIA).index('surveyId');
    const result = await idbRequestToPromise(idx.getAll(IDBKeyRange.only(surveyId)));
    return (result as StoredMediaAsset[]) || [];
  }

  async getAllMedia(): Promise<StoredMediaAsset[]> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.MEDIA, 'readonly');
    const result = await idbRequestToPromise(tx.objectStore(IDB_STORES.MEDIA).getAll());
    return (result as StoredMediaAsset[]) || [];
  }

  async replaceMediaForSurvey(surveyId: string, assets: StoredMediaAsset[]): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.MEDIA, 'readwrite');
    const store = tx.objectStore(IDB_STORES.MEDIA);
    const idx = store.index('surveyId');
    const existingKeys = (await idbRequestToPromise(
      idx.getAllKeys(IDBKeyRange.only(surveyId))
    )) as IDBValidKey[];
    const incomingKeySet = new Set(assets.map((a) => a.assetKey));

    for (const oldKey of existingKeys) {
      if (!incomingKeySet.has(String(oldKey))) {
        store.delete(oldKey);
      }
    }
    for (const asset of assets) {
      store.put(asset);
    }
    await idbTxComplete(tx);
  }

  async deleteMediaForSurvey(surveyId: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.MEDIA, 'readwrite');
    const store = tx.objectStore(IDB_STORES.MEDIA);
    const idx = store.index('surveyId');
    const existingKeys = (await idbRequestToPromise(
      idx.getAllKeys(IDBKeyRange.only(surveyId))
    )) as IDBValidKey[];
    for (const key of existingKeys) {
      store.delete(key);
    }
    await idbTxComplete(tx);
  }

  async clearMedia(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.MEDIA, 'readwrite');
    tx.objectStore(IDB_STORES.MEDIA).clear();
    await idbTxComplete(tx);
  }

  async getAllSnapshots(): Promise<VracuSnapshot[]> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SNAPSHOTS, 'readonly');
    const result = (await idbRequestToPromise(
      tx.objectStore(IDB_STORES.SNAPSHOTS).getAll()
    )) as VracuSnapshot[];
    return (result || []).sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }

  async putSnapshot(snapshot: VracuSnapshot): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SNAPSHOTS, 'readwrite');
    tx.objectStore(IDB_STORES.SNAPSHOTS).put(snapshot);
    await idbTxComplete(tx);
  }

  async replaceAllSnapshots(snapshots: VracuSnapshot[]): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SNAPSHOTS, 'readwrite');
    const store = tx.objectStore(IDB_STORES.SNAPSHOTS);
    store.clear();
    for (const snap of snapshots) {
      store.put(snap);
    }
    await idbTxComplete(tx);
  }

  async deleteSnapshot(id: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SNAPSHOTS, 'readwrite');
    tx.objectStore(IDB_STORES.SNAPSHOTS).delete(id);
    await idbTxComplete(tx);
  }

  async clearSnapshots(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SNAPSHOTS, 'readwrite');
    tx.objectStore(IDB_STORES.SNAPSHOTS).clear();
    await idbTxComplete(tx);
  }

  async getAllSyncQueue(): Promise<SyncQueueEntry[]> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SYNC_QUEUE, 'readonly');
    const result = (await idbRequestToPromise(
      tx.objectStore(IDB_STORES.SYNC_QUEUE).getAll()
    )) as SyncQueueEntry[];
    return (result || []).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }

  async putSyncQueueEntry(entry: SyncQueueEntry): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SYNC_QUEUE, 'readwrite');
    tx.objectStore(IDB_STORES.SYNC_QUEUE).put(entry);
    await idbTxComplete(tx);
  }

  async deleteSyncQueueEntry(id: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SYNC_QUEUE, 'readwrite');
    tx.objectStore(IDB_STORES.SYNC_QUEUE).delete(id);
    await idbTxComplete(tx);
  }

  async clearSyncQueue(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.SYNC_QUEUE, 'readwrite');
    tx.objectStore(IDB_STORES.SYNC_QUEUE).clear();
    await idbTxComplete(tx);
  }

  async getMeta<T>(key: string): Promise<T | null> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.META, 'readonly');
    const result = (await idbRequestToPromise(
      tx.objectStore(IDB_STORES.META).get(key)
    )) as { key: string; value: T } | undefined;
    return result ? result.value : null;
  }

  async putMeta<T>(key: string, value: T): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.META, 'readwrite');
    tx.objectStore(IDB_STORES.META).put({ key, value, updatedAt: new Date().toISOString() });
    await idbTxComplete(tx);
  }

  async deleteMeta(key: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(IDB_STORES.META, 'readwrite');
    tx.objectStore(IDB_STORES.META).delete(key);
    await idbTxComplete(tx);
  }
}

// ---------------------------------------------------------------------------
// IN-MEMORY BACKEND (for SSR safety & deterministic unit testing)
// ---------------------------------------------------------------------------

export class InMemoryVracuBackend implements VracuPersistenceBackend {
  readonly isSupported = true;
  private assessments = new Map<string, StoredAssessmentRecord>();
  private media = new Map<string, StoredMediaAsset>();
  private snapshots = new Map<string, VracuSnapshot>();
  private syncQueue = new Map<string, SyncQueueEntry>();
  private meta = new Map<string, unknown>();

  async open(): Promise<void> {
    // no-op
  }

  async getAssessment(surveyId: string): Promise<StoredAssessmentRecord | null> {
    return this.assessments.get(surveyId) ?? null;
  }

  async getAllAssessments(): Promise<StoredAssessmentRecord[]> {
    return Array.from(this.assessments.values());
  }

  async commitAssessment(
    record: StoredAssessmentRecord,
    assets: StoredMediaAsset[],
    options: { markActive?: boolean; enqueueSync?: boolean },
    keepMediaKeys: string[] = []
  ): Promise<void> {
    const kept = keepMediaKeys.map((key) => this.media.get(key)).filter((asset): asset is StoredMediaAsset => !!asset);
    void this.replaceMediaForSurvey(record.surveyId, [...kept, ...assets]);
    this.assessments.set(record.surveyId, record);
    if (options.markActive) await this.putMeta('activeSurveyId', record.surveyId);
    if (options.enqueueSync) {
      const queue = await this.getAllSyncQueue();
      await this.putSyncQueueEntry(buildAssessmentQueueEntry(record, queue));
    }
  }

  async putAssessment(record: StoredAssessmentRecord): Promise<void> {
    this.assessments.set(record.surveyId, record);
  }

  async deleteAssessment(surveyId: string): Promise<void> {
    this.assessments.delete(surveyId);
  }

  async clearAssessments(): Promise<void> {
    this.assessments.clear();
  }

  async getMediaBySurvey(surveyId: string): Promise<StoredMediaAsset[]> {
    return Array.from(this.media.values()).filter((a) => a.surveyId === surveyId);
  }

  async getAllMedia(): Promise<StoredMediaAsset[]> {
    return Array.from(this.media.values());
  }

  async replaceMediaForSurvey(surveyId: string, assets: StoredMediaAsset[]): Promise<void> {
    for (const [key, item] of this.media.entries()) {
      if (item.surveyId === surveyId) {
        this.media.delete(key);
      }
    }
    for (const asset of assets) {
      this.media.set(asset.assetKey, asset);
    }
  }

  async deleteMediaForSurvey(surveyId: string): Promise<void> {
    for (const [key, item] of this.media.entries()) {
      if (item.surveyId === surveyId) {
        this.media.delete(key);
      }
    }
  }

  async clearMedia(): Promise<void> {
    this.media.clear();
  }

  async getAllSnapshots(): Promise<VracuSnapshot[]> {
    return Array.from(this.snapshots.values()).sort((a, b) =>
      (b.timestamp || '').localeCompare(a.timestamp || '')
    );
  }

  async putSnapshot(snapshot: VracuSnapshot): Promise<void> {
    this.snapshots.set(snapshot.id, snapshot);
  }

  async replaceAllSnapshots(snapshots: VracuSnapshot[]): Promise<void> {
    this.snapshots.clear();
    for (const snap of snapshots) {
      this.snapshots.set(snap.id, snap);
    }
  }

  async deleteSnapshot(id: string): Promise<void> {
    this.snapshots.delete(id);
  }

  async clearSnapshots(): Promise<void> {
    this.snapshots.clear();
  }

  async getAllSyncQueue(): Promise<SyncQueueEntry[]> {
    return Array.from(this.syncQueue.values()).sort((a, b) =>
      (a.createdAt || '').localeCompare(b.createdAt || '')
    );
  }

  async putSyncQueueEntry(entry: SyncQueueEntry): Promise<void> {
    this.syncQueue.set(entry.id, entry);
  }

  async deleteSyncQueueEntry(id: string): Promise<void> {
    this.syncQueue.delete(id);
  }

  async clearSyncQueue(): Promise<void> {
    this.syncQueue.clear();
  }

  async getMeta<T>(key: string): Promise<T | null> {
    return (this.meta.get(key) as T | undefined) ?? null;
  }

  async putMeta<T>(key: string, value: T): Promise<void> {
    this.meta.set(key, value);
  }

  async deleteMeta(key: string): Promise<void> {
    this.meta.delete(key);
  }
}

// ---------------------------------------------------------------------------
// HIGH-LEVEL OFFLINE PERSISTENCE & SYNC COORDINATOR
// ---------------------------------------------------------------------------

export class VracuOfflineRepository {
  constructor(private readonly backend: VracuPersistenceBackend) {}

  get isSupported(): boolean {
    return this.backend.isSupported;
  }

  async init(): Promise<void> {
    await this.backend.open();
  }

  /**
   * Saves the full VRACU assessment (all structured fields + binary photos +
   * signature canvas blobs) atomically into IndexedDB and optionally enqueues
   * it in the offline sync outbox.
   */
  async saveAssessment(
    survey: VracuChecklistData,
    options: {
      markActive?: boolean;
      enqueueSync?: boolean;
      syncStatus?: OfflineSyncStatus;
      lastSyncedAt?: string | null;
      nowIso?: string;
    } = {}
  ): Promise<StoredAssessmentRecord> {
    const nowIso = options.nowIso || survey.lastSavedTimestamp || new Date().toISOString();
    const existing = survey.surveyId ? await this.backend.getAssessment(survey.surveyId) : null;

    // Se il fascicolo arriva dalla copia leggera, recupera i documenti emessi già salvati.
    const complete = restoreStrippedContent({ ...survey, lastSavedTimestamp: nowIso }, existing?.data);
    const extracted = extractMediaAssetsFromSurvey(complete, nowIso);
    // Foto e firme ancora come riferimento: i file restano in IndexedDB e non vanno cancellati.
    const incomingKeys = new Set(extracted.assets.map((a) => a.assetKey));
    const keepMediaKeys = collectReferencedMediaKeys(extracted.dehydratedSurvey).filter((key) => !incomingKeys.has(key));
    const jsonSize = new TextEncoder().encode(JSON.stringify(extracted.dehydratedSurvey)).length;
    const mediaBytes = extracted.assets.reduce((acc, item) => acc + item.byteSize, 0);

    const record: StoredAssessmentRecord = {
      surveyId: extracted.surveyId,
      denominazione: survey.general?.denominazione || 'Sopralluogo senza nome',
      committente: survey.general?.committente || '—',
      tecnico: survey.general?.tecnico || '—',
      dataSopralluogo: survey.general?.dataSopralluogo || nowIso.slice(0, 10),
      updatedAt: nowIso,
      lastSyncedAt: options.lastSyncedAt !== undefined ? options.lastSyncedAt : existing?.lastSyncedAt ?? null,
      syncStatus: options.syncStatus || (options.enqueueSync ? 'pending' : existing?.syncStatus || 'offline_only'),
      photosCount: extracted.photosCount,
      hasTecnicoSignature: extracted.hasTecnicoSignature,
      hasReferenteSignature: extracted.hasReferenteSignature,
      mediaKeys: [...extracted.assets.map((a) => a.assetKey), ...keepMediaKeys],
      estimatedBytes: jsonSize + mediaBytes,
      data: extracted.dehydratedSurvey
    };

    await this.backend.commitAssessment(record, extracted.assets, options, keepMediaKeys);

    return record;
  }

  /**
   * Loads a single assessment and rehydrates all its photos & canvas signatures from IndexedDB.
   */
  async loadAssessment(surveyId: string): Promise<VracuChecklistData | null> {
    const record = await this.backend.getAssessment(surveyId);
    if (!record) return null;
    const media = await this.backend.getMediaBySurvey(surveyId);
    return rehydrateSurveyWithMedia(record.data, media);
  }

  /**
   * Loads all stored assessments with their binary photos & signatures rehydrated.
   */
  async loadAllAssessments(): Promise<VracuChecklistData[]> {
    const records = await this.backend.getAllAssessments();
    records.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const result: VracuChecklistData[] = [];
    for (const rec of records) {
      const media = await this.backend.getMediaBySurvey(rec.surveyId);
      result.push(await rehydrateSurveyWithMedia(rec.data, media));
    }
    return result;
  }

  async getActiveSurveyId(): Promise<string | null> {
    return this.backend.getMeta<string>('activeSurveyId');
  }

  async setActiveSurveyId(surveyId: string | null): Promise<void> {
    if (!surveyId) {
      await this.backend.deleteMeta('activeSurveyId');
    } else {
      await this.backend.putMeta('activeSurveyId', surveyId);
    }
  }

  async deleteAssessments(
    surveyIds: string[],
    options: { clearAll?: boolean; enqueueCloudDelete?: boolean; nowIso?: string } = {}
  ): Promise<void> {
    const nowIso = options.nowIso || new Date().toISOString();
    if (options.clearAll) {
      await this.backend.clearAssessments();
      await this.backend.clearMedia();
      await this.backend.clearSyncQueue();
      await this.backend.deleteMeta('activeSurveyId');
      return;
    }

    const queue = await this.backend.getAllSyncQueue();
    for (const id of surveyIds) {
      const existing = await this.backend.getAssessment(id);
      await this.backend.deleteAssessment(id);
      await this.backend.deleteMediaForSurvey(id);

      const pendingItem = queue.find((q) => q.surveyId === id);
      if (options.enqueueCloudDelete && existing?.lastSyncedAt) {
        const deleteEntry = coalesceSyncQueueEntry(queue, {
          surveyId: id,
          operation: 'delete_survey',
          denominazione: existing.denominazione,
          photosCount: 0,
          signaturesCount: 0,
          nowIso
        });
        await this.backend.putSyncQueueEntry(deleteEntry);
      } else if (pendingItem) {
        await this.backend.deleteSyncQueueEntry(pendingItem.id);
      }
    }
  }

  async saveArchiveIndex(index: ArchivedSurveySummary[]): Promise<void> {
    await this.backend.putMeta('archiveIndex', index);
  }

  async loadArchiveIndex(): Promise<ArchivedSurveySummary[] | null> {
    return this.backend.getMeta<ArchivedSurveySummary[]>('archiveIndex');
  }

  async saveSnapshots(snapshots: VracuSnapshot[]): Promise<void> {
    await this.backend.replaceAllSnapshots(snapshots);
  }

  async loadSnapshots(): Promise<VracuSnapshot[]> {
    return this.backend.getAllSnapshots();
  }

  async saveAlertThresholds(prefs: AlertThresholdsPreferences): Promise<void> {
    await this.backend.putMeta('alertThresholds', prefs);
  }

  async loadAlertThresholds(): Promise<AlertThresholdsPreferences | null> {
    return this.backend.getMeta<AlertThresholdsPreferences>('alertThresholds');
  }

  async saveManagementStore(store: ManagementOverlayStore): Promise<void> {
    await this.backend.putMeta('managementStore', store);
  }

  async loadManagementStore(): Promise<ManagementOverlayStore | null> {
    return this.backend.getMeta<ManagementOverlayStore>('managementStore');
  }

  async getAutoSyncOnReconnect(): Promise<boolean> {
    const val = await this.backend.getMeta<boolean>('autoSyncOnReconnect');
    return val === null ? true : val;
  }

  async setAutoSyncOnReconnect(enabled: boolean): Promise<void> {
    await this.backend.putMeta('autoSyncOnReconnect', enabled);
  }

  async getLastCloudSyncTimestamp(): Promise<string> {
    return (await this.backend.getMeta<string>('lastCloudSyncAt')) || '';
  }

  async getSyncQueue(): Promise<SyncQueueEntry[]> {
    return this.backend.getAllSyncQueue();
  }

  async removeSyncQueueEntry(id: string): Promise<void> {
    await this.backend.deleteSyncQueueEntry(id);
  }

  async markAssessmentSynced(surveyId: string, syncedAt = new Date().toISOString()): Promise<void> {
    const record = await this.backend.getAssessment(surveyId);
    if (record) {
      await this.backend.putAssessment({
        ...record,
        syncStatus: 'synced',
        lastSyncedAt: syncedAt
      });
    }
    const queue = await this.backend.getAllSyncQueue();
    const matching = queue.find((item) => item.surveyId === surveyId);
    if (matching) {
      await this.backend.deleteSyncQueueEntry(matching.id);
    }
    await this.backend.putMeta('lastCloudSyncAt', syncedAt);
  }

  /**
   * Flushes all queued offline operations against the remote transport once online.
   * Keeps failed entries in IndexedDB with error details and incremented retry counters.
   */
  async processSyncQueue(transport: {
    upsertSurvey: (survey: VracuChecklistData) => Promise<{ ok: boolean; error?: string }>;
    deleteSurvey: (surveyId: string) => Promise<{ ok: boolean; error?: string }>;
  }): Promise<SyncQueueRunResult> {
    const queue = await this.backend.getAllSyncQueue();
    const syncedIds: string[] = [];
    const failedIds: string[] = [];
    let lastSyncedAt: string | null = null;

    for (const entry of queue) {
      const attemptAt = new Date().toISOString();
      await this.backend.putSyncQueueEntry({
        ...entry,
        status: 'syncing',
        lastAttemptAt: attemptAt
      });

      try {
        if (entry.operation === 'delete_survey') {
          const res = await transport.deleteSurvey(entry.surveyId);
          if (!res.ok) {
            throw new Error(res.error || 'Eliminazione remota fallita');
          }
          await this.backend.deleteSyncQueueEntry(entry.id);
          syncedIds.push(entry.surveyId);
          lastSyncedAt = attemptAt;
        } else {
          const fullSurvey = await this.loadAssessment(entry.surveyId);
          if (!fullSurvey) {
            // Survey no longer exists locally — drop stale entry
            await this.backend.deleteSyncQueueEntry(entry.id);
            continue;
          }
          const res = await transport.upsertSurvey(fullSurvey);
          if (!res.ok) {
            throw new Error(res.error || 'Invio al server cloud fallito');
          }
          await this.markAssessmentSynced(entry.surveyId, attemptAt);
          syncedIds.push(entry.surveyId);
          lastSyncedAt = attemptAt;
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        failedIds.push(entry.surveyId);
        await this.backend.putSyncQueueEntry({
          ...entry,
          attempts: entry.attempts + 1,
          lastAttemptAt: attemptAt,
          lastError: message,
          status: 'error'
        });
        const rec = await this.backend.getAssessment(entry.surveyId);
        if (rec) {
          await this.backend.putAssessment({
            ...rec,
            syncStatus: 'error'
          });
        }
      }
    }

    if (lastSyncedAt) {
      await this.backend.putMeta('lastCloudSyncAt', lastSyncedAt);
    }

    const remaining = await this.backend.getAllSyncQueue();
    return {
      syncedIds,
      failedIds,
      remainingCount: remaining.length,
      lastSyncedAt
    };
  }

  /**
   * One-time automatic migration of existing localStorage records into IndexedDB
   * when IndexedDB has not been seeded yet.
   */
  async migrateFromLegacyLocalStorage(seed: LegacyLocalStorageSeed): Promise<{
    migrated: boolean;
    surveysMigrated: number;
    snapshotsMigrated: number;
  }> {
    const alreadyMigrated = await this.backend.getMeta<string>('migratedFromLocalStorageAt');
    const existingAssessments = await this.backend.getAllAssessments();
    if (alreadyMigrated || existingAssessments.length > 0) {
      return { migrated: false, surveysMigrated: 0, snapshotsMigrated: 0 };
    }

    const surveysToMigrate = new Map<string, VracuChecklistData>();
    if (seed.surveysById) {
      for (const [id, survey] of Object.entries(seed.surveysById)) {
        if (survey?.general && survey?.frAnswers) {
          surveysToMigrate.set(id, { ...survey, surveyId: survey.surveyId || id });
        }
      }
    }
    if (seed.currentSurvey?.general && seed.currentSurvey?.frAnswers) {
      const id = seed.currentSurvey.surveyId || `survey-${Date.now()}`;
      surveysToMigrate.set(id, { ...seed.currentSurvey, surveyId: id });
    }

    let surveysMigrated = 0;
    for (const [id, survey] of surveysToMigrate.entries()) {
      const isCurrent = seed.currentSurvey?.surveyId === id || surveysToMigrate.size === 1;
      await this.saveAssessment(survey, {
        markActive: isCurrent,
        enqueueSync: false,
        syncStatus: 'offline_only'
      });
      surveysMigrated++;
    }

    if (seed.archivedSurveys && seed.archivedSurveys.length > 0) {
      await this.saveArchiveIndex(seed.archivedSurveys);
    }

    let snapshotsMigrated = 0;
    if (seed.snapshots && seed.snapshots.length > 0) {
      await this.saveSnapshots(seed.snapshots);
      snapshotsMigrated = seed.snapshots.length;
    }

    if (seed.alertThresholds) {
      await this.saveAlertThresholds(seed.alertThresholds);
    }

    if (seed.managementStore) {
      await this.saveManagementStore(seed.managementStore);
    }

    await this.backend.putMeta('migratedFromLocalStorageAt', new Date().toISOString());
    return {
      migrated: surveysMigrated > 0 || snapshotsMigrated > 0 || !!seed.managementStore,
      surveysMigrated,
      snapshotsMigrated
    };
  }

  /**
   * Computes live IndexedDB statistics (assessments, binary photos, canvas signatures,
   * snapshots, pending sync count, and browser StorageManager quota when available).
   */
  async computeStorageStats(requestPersistence = false): Promise<OfflineStorageStats> {
    const [assessments, media, snapshots, syncQueue] = await Promise.all([
      this.backend.getAllAssessments(),
      this.backend.getAllMedia(),
      this.backend.getAllSnapshots(),
      this.backend.getAllSyncQueue()
    ]);

    let photosCount = 0;
    let signaturesCount = 0;
    let mediaTotalBytes = 0;

    for (const item of media) {
      mediaTotalBytes += item.byteSize || 0;
      if (item.kind === 'photo') photosCount++;
      else signaturesCount++;
    }

    let estimatedUsageBytes: number | null = null;
    let estimatedQuotaBytes: number | null = null;
    let persistedGranted: boolean | null = null;

    if (typeof navigator !== 'undefined' && navigator.storage) {
      try {
        if (typeof navigator.storage.estimate === 'function') {
          const est = await navigator.storage.estimate();
          estimatedUsageBytes = typeof est.usage === 'number' ? est.usage : null;
          estimatedQuotaBytes = typeof est.quota === 'number' ? est.quota : null;
        }
        if (typeof navigator.storage.persisted === 'function') {
          persistedGranted = await navigator.storage.persisted();
          if (!persistedGranted && requestPersistence && typeof navigator.storage.persist === 'function') {
            persistedGranted = await navigator.storage.persist();
          }
        }
      } catch {
        // StorageManager API may be restricted in private browsing / iframes
      }
    }

    return {
      supported: this.backend.isSupported,
      ready: true,
      assessmentsCount: assessments.length,
      photosCount,
      signaturesCount,
      snapshotsCount: snapshots.length,
      pendingSyncCount: syncQueue.length,
      mediaTotalBytes,
      estimatedUsageBytes,
      estimatedQuotaBytes,
      persistedGranted,
      lastUpdatedAt: new Date().toISOString()
    };
  }
}

export function createBrowserOfflineRepository(): VracuOfflineRepository {
  const backend =
    typeof indexedDB !== 'undefined' && indexedDB !== null
      ? new BrowserIndexedDbBackend()
      : new InMemoryVracuBackend();
  return new VracuOfflineRepository(backend);
}

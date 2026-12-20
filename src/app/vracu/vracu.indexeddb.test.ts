import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  buildLightLocalStorageMirror,
  buildOfflineExportBundle,
  coalesceSyncQueueEntry,
  extractMediaAssetsFromSurvey,
  IDB_ASSET_PREFIX,
  InMemoryVracuBackend,
  rehydrateSurveyWithMedia,
  stripHeavyMediaForLocalStorageFallback,
  restoreStrippedContent,
  VracuOfflineRepository
} from './vracu.indexeddb';
import { validateArchive } from './vracu.archive';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { createEmptyManagementStore } from './management/vracu-management.logic';
import { createDemoChecklistData } from './vracu.logic';
import { VracuChecklistData } from './vracu.types';

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SAMPLE_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

function createSurveyWithMedia(surveyId = 'survey-offline-test-1'): VracuChecklistData {
  const demo = createDemoChecklistData();
  return {
    ...demo,
    surveyId,
    general: {
      ...demo.general,
      denominazione: 'Clinica Offline Santa Lucia',
      tecnico: 'Ing. Giulia Bianchi',
      dataSopralluogo: '2026-12-02'
    },
    photos: [
      {
        id: 'photo-boiler-01',
        dataUrl: SAMPLE_JPEG_DATA_URL,
        caption: 'Bollitore centrale termica',
        sectionRef: 'sec-3',
        componentLabel: 'Centrale Termica',
        timestamp: '10:15 · 02/12/2026'
      },
      {
        id: 'photo-tmv-02',
        dataUrl: SAMPLE_PNG_DATA_URL,
        caption: 'Valvola miscelatrice reparto',
        sectionRef: 'sec-tmv',
        componentLabel: 'TMV Reparto 2',
        timestamp: '10:22 · 02/12/2026'
      }
    ],
    firme: {
      tecnicoNome: 'Ing. Giulia Bianchi',
      tecnicoData: '2026-12-02',
      tecnicoFirmaDataUrl: SAMPLE_PNG_DATA_URL,
      referenteNome: 'Dott. Paolo Neri',
      referenteData: '2026-12-02',
      referenteFirmaDataUrl: SAMPLE_PNG_DATA_URL
    }
  };
}

test('extractMediaAssetsFromSurvey separates photos and both signature canvases into binary assets and rehydrates losslessly', async () => {
  const survey = createSurveyWithMedia('survey-media-1');
  const extracted = extractMediaAssetsFromSurvey(survey, '2026-12-02T10:30:00.000Z');

  assert.equal(extracted.photosCount, 2);
  assert.equal(extracted.hasTecnicoSignature, true);
  assert.equal(extracted.hasReferenteSignature, true);
  assert.equal(extracted.assets.length, 4);

  // Dehydrated JSON contains lightweight idb:// references, not inline base64
  assert.ok(extracted.dehydratedSurvey.photos?.[0].dataUrl.startsWith(IDB_ASSET_PREFIX));
  assert.ok(extracted.dehydratedSurvey.photos?.[1].dataUrl.startsWith(IDB_ASSET_PREFIX));
  assert.ok(extracted.dehydratedSurvey.firme.tecnicoFirmaDataUrl.startsWith(IDB_ASSET_PREFIX));
  assert.ok(extracted.dehydratedSurvey.firme.referenteFirmaDataUrl.startsWith(IDB_ASSET_PREFIX));

  // Each asset stores a real binary Blob
  for (const asset of extracted.assets) {
    assert.ok(asset.blob instanceof Blob, `Expected Blob for ${asset.assetKey}`);
    assert.ok(asset.byteSize > 0);
  }

  // Rehydration restores exact original image & signature data URLs
  const rehydrated = await rehydrateSurveyWithMedia(extracted.dehydratedSurvey, extracted.assets);
  assert.equal(rehydrated.photos?.[0].dataUrl, SAMPLE_JPEG_DATA_URL);
  assert.equal(rehydrated.photos?.[1].dataUrl, SAMPLE_PNG_DATA_URL);
  assert.equal(rehydrated.firme.tecnicoFirmaDataUrl, SAMPLE_PNG_DATA_URL);
  assert.equal(rehydrated.firme.referenteFirmaDataUrl, SAMPLE_PNG_DATA_URL);
  assert.equal(rehydrated.photos?.[0].caption, 'Bollitore centrale termica');
  assert.equal(rehydrated.general.denominazione, 'Clinica Offline Santa Lucia');
});

test('VracuOfflineRepository persists full assessment state, photos, signatures, and updates cleanly without orphan blobs', async () => {
  const backend = new InMemoryVracuBackend();
  const repo = new VracuOfflineRepository(backend);
  await repo.init();

  const survey = createSurveyWithMedia('survey-persist-1');
  await repo.saveAssessment(survey, { markActive: true, enqueueSync: true });

  const activeId = await repo.getActiveSurveyId();
  assert.equal(activeId, 'survey-persist-1');

  const loaded = await repo.loadAssessment('survey-persist-1');
  assert.ok(loaded);
  assert.equal(loaded.general.denominazione, 'Clinica Offline Santa Lucia');
  assert.equal(loaded.photos?.length, 2);
  assert.equal(loaded.photos?.[0].dataUrl, SAMPLE_JPEG_DATA_URL);
  assert.equal(loaded.firme.tecnicoFirmaDataUrl, SAMPLE_PNG_DATA_URL);
  assert.equal(loaded.firme.referenteFirmaDataUrl, SAMPLE_PNG_DATA_URL);

  // Edits can start from the quota fallback, which stores only references to media.
  const mirror = stripHeavyMediaForLocalStorageFallback(loaded);
  const updated: VracuChecklistData = {
    ...mirror,
    photos: mirror.photos?.slice(0, 1),
    firme: {
      ...mirror.firme,
      referenteFirmaDataUrl: ''
    }
  };
  await repo.saveAssessment(updated, { markActive: true, enqueueSync: true });

  const mediaAfter = await backend.getMediaBySurvey('survey-persist-1');
  assert.equal(mediaAfter.length, 2); // 1 photo + 1 tecnico signature
  const reloaded = await repo.loadAssessment('survey-persist-1');
  assert.equal(reloaded?.photos?.[0].dataUrl, SAMPLE_JPEG_DATA_URL);
  assert.equal(reloaded?.firme.tecnicoFirmaDataUrl, SAMPLE_PNG_DATA_URL);
  const stats = await repo.computeStorageStats();
  assert.equal(stats.assessmentsCount, 1);
  assert.equal(stats.photosCount, 1);
  assert.equal(stats.signaturesCount, 1);
  assert.equal(stats.pendingSyncCount, 1);
});

test('Offline sync queue coalesces repeated offline edits and flushes cleanly once online', async () => {
  const backend = new InMemoryVracuBackend();
  const repo = new VracuOfflineRepository(backend);
  await repo.init();

  const survey = createSurveyWithMedia('survey-sync-1');

  // Multiple offline saves coalesce into a single pending queue entry
  await repo.saveAssessment(survey, { markActive: true, enqueueSync: true, nowIso: '2026-12-02T09:00:00.000Z' });
  await repo.saveAssessment(
    { ...survey, annotazioniLibere: 'Aggiornato in centrale termica offline' },
    { markActive: true, enqueueSync: true, nowIso: '2026-12-02T09:05:00.000Z' }
  );

  let queue = await repo.getSyncQueue();
  assert.equal(queue.length, 1);
  assert.equal(queue[0].surveyId, 'survey-sync-1');
  assert.equal(queue[0].operation, 'upsert_survey');
  assert.equal(queue[0].photosCount, 2);
  assert.equal(queue[0].signaturesCount, 2);

  // First sync attempt fails (simulated flaky network) -> entry stays in queue with attempts=1
  const failedRun = await repo.processSyncQueue({
    upsertSurvey: async () => ({ ok: false, error: 'Timeout di rete' }),
    deleteSurvey: async () => ({ ok: true })
  });
  assert.equal(failedRun.syncedIds.length, 0);
  assert.deepEqual(failedRun.failedIds, ['survey-sync-1']);
  assert.equal(failedRun.remainingCount, 1);

  queue = await repo.getSyncQueue();
  assert.equal(queue[0].status, 'error');
  assert.equal(queue[0].attempts, 1);
  assert.equal(queue[0].lastError, 'Timeout di rete');

  // Second sync attempt succeeds once online -> full rehydrated survey (with photos & signatures) is sent
  let receivedPayload: VracuChecklistData | null = null;
  const successRun = await repo.processSyncQueue({
    upsertSurvey: async (payload) => {
      receivedPayload = payload;
      return { ok: true };
    },
    deleteSurvey: async () => ({ ok: true })
  });

  assert.deepEqual(successRun.syncedIds, ['survey-sync-1']);
  assert.equal(successRun.failedIds.length, 0);
  assert.equal(successRun.remainingCount, 0);
  assert.ok(receivedPayload);
  assert.equal((receivedPayload as VracuChecklistData).annotazioniLibere, 'Aggiornato in centrale termica offline');
  assert.equal((receivedPayload as VracuChecklistData).photos?.[0].dataUrl, SAMPLE_JPEG_DATA_URL);
  assert.equal((receivedPayload as VracuChecklistData).firme.tecnicoFirmaDataUrl, SAMPLE_PNG_DATA_URL);

  const recordAfter = await backend.getAssessment('survey-sync-1');
  assert.equal(recordAfter?.syncStatus, 'synced');
  assert.ok(recordAfter?.lastSyncedAt);
});

test('migrateFromLegacyLocalStorage migrates surveys, media, snapshots, and thresholds once', async () => {
  const backend = new InMemoryVracuBackend();
  const repo = new VracuOfflineRepository(backend);
  await repo.init();

  const legacySurvey = createSurveyWithMedia('legacy-survey-42');
  const migration1 = await repo.migrateFromLegacyLocalStorage({
    currentSurvey: legacySurvey,
    surveysById: { 'legacy-survey-42': legacySurvey },
    snapshots: [
      {
        id: 'snap-1',
        timestamp: '2026-12-01T14:00:00.000Z',
        formattedTime: '14:00:00',
        denominazione: 'Clinica Offline Santa Lucia',
        committente: 'Gruppo Sanità',
        tecnico: 'Ing. Giulia Bianchi',
        dataSopralluogo: '2026-12-01',
        data: legacySurvey,
        sizeKb: 120,
        trigger: 'manuale'
      }
    ]
  });

  assert.equal(migration1.migrated, true);
  assert.equal(migration1.surveysMigrated, 1);
  assert.equal(migration1.snapshotsMigrated, 1);

  const reloaded = await repo.loadAssessment('legacy-survey-42');
  assert.ok(reloaded);
  assert.equal(reloaded.photos?.length, 2);
  assert.equal(reloaded.firme.tecnicoFirmaDataUrl, SAMPLE_PNG_DATA_URL);

  // Calling migration again is idempotent and does nothing
  const migration2 = await repo.migrateFromLegacyLocalStorage({
    currentSurvey: legacySurvey
  });
  assert.equal(migration2.migrated, false);
});

test('coalesceSyncQueueEntry & buildOfflineExportBundle preserve complete offline package metadata', () => {
  const s1 = createSurveyWithMedia('survey-bundle-1');
  const entry = coalesceSyncQueueEntry([], {
    surveyId: 'survey-bundle-1',
    operation: 'upsert_survey',
    denominazione: s1.general.denominazione,
    photosCount: 2,
    signaturesCount: 2,
    nowIso: '2026-12-02T11:00:00.000Z'
  });

  const bundle = buildOfflineExportBundle({
    activeSurveyId: 'survey-bundle-1',
    archiveIndex: [],
    surveys: [s1],
    pendingSyncQueue: [entry],
    originOnline: false,
    exportedAt: '2026-12-02T11:05:00.000Z'
  });

  assert.equal(bundle.format, 'VRACU_OFFLINE_PACKAGE');
  assert.equal(bundle.formatVersion, 3);
  assert.equal(bundle.originOnline, false);
  assert.equal(bundle.stats.surveysCount, 1);
  assert.equal(bundle.stats.photosCount, 2);
  assert.equal(bundle.stats.signaturesCount, 2);
  assert.equal(bundle.pendingSyncQueue.length, 1);
  assert.equal(bundle.surveys['survey-bundle-1'].photos?.[0].dataUrl, SAMPLE_JPEG_DATA_URL);
  assert.equal(bundle.surveys['survey-bundle-1'].firme.tecnicoFirmaDataUrl, SAMPLE_PNG_DATA_URL);
});

test('An acknowledged upload preserves a newer edit from another tab and advances its cloud base', async () => {
  const backend = new InMemoryVracuBackend();
  const first = new VracuOfflineRepository(backend);
  const second = new VracuOfflineRepository(backend);
  const initial = createSurveyWithMedia('survey-concurrent');
  await first.saveAssessment(initial, { enqueueSync: true, cloudRevision: 4 });

  const sending = Promise.withResolvers<void>();
  const uploaded = Promise.withResolvers<void>();
  const run = first.processSyncQueue({
    upsertSurvey: async (_survey, request) => {
      assert.equal(request.baseRevision, 4);
      sending.resolve();
      await uploaded.promise;
      return { ok: true, revision: 5 };
    },
    deleteSurvey: async () => ({ ok: false })
  });

  await sending.promise;
  const newer = { ...initial, general: { ...initial.general, denominazione: 'Modifica nella seconda scheda' } };
  await second.saveAssessment(newer, { enqueueSync: true });
  uploaded.resolve();
  await run;

  assert.equal((await second.getSyncQueue()).length, 1);
  assert.equal((await backend.getAssessment(initial.surveyId!))?.cloudRevision, 5);
  assert.equal((await backend.getAssessment(initial.surveyId!))?.syncStatus, 'pending');

  const result = await second.processSyncQueue({
    upsertSurvey: async (survey, request) => {
      assert.equal(request.baseRevision, 5);
      assert.equal(survey.general.denominazione, newer.general.denominazione);
      return { ok: false, conflict: true, error: 'Revisione cloud più recente' };
    },
    deleteSurvey: async () => ({ ok: false })
  });
  assert.deepEqual(result.failedIds, [initial.surveyId]);
  assert.equal((await second.getSyncQueue())[0].status, 'conflict');
  assert.equal((await second.loadAssessment(initial.surveyId!))?.general.denominazione, newer.general.denominazione);
});

test('Backup v2 e v3 conservano selezioni, dati, allegati e soglie senza accettare pacchetti incompleti', () => {
  const survey = createSurveyWithMedia('nuovo');
  survey.pdfExcluded = ['14.2', '8.3'];
  const bundle = buildOfflineExportBundle({
    activeSurveyId: 'nuovo', archiveIndex: [], surveys: [survey], pendingSyncQueue: [], originOnline: false,
    alertThresholds: DEFAULT_ALERT_THRESHOLDS, managementStore: createEmptyManagementStore()
  });
  const result = validateArchive(JSON.parse(JSON.stringify(bundle)));
  assert.deepEqual(result.surveys.get('nuovo')?.pdfExcluded, survey.pdfExcluded);
  assert.deepEqual(result.alertThresholds, DEFAULT_ALERT_THRESHOLDS);
  assert.equal(result.activeSurveyId, 'nuovo');
  assert.equal(validateArchive({ formatVersion: 2, surveys: bundle.surveys }).surveys.size, 1);
  assert.throws(() => validateArchive({ ...bundle, activeSurveyId: 'assente' }), /attivo/);
  assert.throws(() => validateArchive({ ...bundle, archiveIndex: [{ id: 'mancante' }] }), /mancante/);
  assert.throws(() => validateArchive({ ...bundle, stats: { ...bundle.stats, photosCount: 0 } }), /Conteggi/);
  assert.throws(() => validateArchive({ ...bundle, alertThresholds: {} }), /Soglie/);
  assert.throws(() => validateArchive({ ...bundle, managementStore: { version: 1 } }), /gestionali/);
  assert.throws(() => validateArchive({ ...bundle, surveys: { nuovo: stripHeavyMediaForLocalStorageFallback(survey) } }), /illeggibile/);
  assert.throws(() => validateArchive({ ...bundle, surveys: { nuovo: { ...survey, temperatureRows: null } } }), /non validi/);
});

test('Il ripristino attende la conferma e salva fascicoli, coda e metadati insieme', async () => {
  const backend = new InMemoryVracuBackend();
  const repo = new VracuOfflineRepository(backend);
  const old = createSurveyWithMedia('esistente');
  await repo.saveAssessment(old, { markActive: true, enqueueSync: true });
  const replacement = { ...old, annotazioniLibere: 'Importazione', photos: old.photos?.slice(1) };
  const incoming = createSurveyWithMedia('nuovo');
  const staged = await repo.prepareArchiveRestore([replacement, incoming], {
    archiveIndex: [], activeSurveyId: 'nuovo', alertThresholds: DEFAULT_ALERT_THRESHOLDS,
    managementStore: createEmptyManagementStore()
  });
  assert.deepEqual(staged.conflicts, ['esistente']);
  assert.equal(await repo.loadAssessment('nuovo'), null);
  assert.equal((await repo.loadAssessment('esistente'))?.photos?.length, 2);
  assert.equal(await repo.getActiveSurveyId(), 'esistente');
  await staged.commit();
  assert.equal(await repo.getActiveSurveyId(), 'nuovo');
  assert.equal((await repo.loadAllAssessments(true)).length, 2);
  assert.equal((await repo.loadAssessment('esistente'))?.photos?.length, 1);
  assert.equal((await repo.getSyncQueue()).length, 2);
  assert.deepEqual(await repo.loadAlertThresholds(), DEFAULT_ALERT_THRESHOLDS);
  assert.deepEqual(await repo.loadManagementStore(), createEmptyManagementStore());
  await backend.deleteMediaForSurvey('nuovo');
  await assert.rejects(repo.loadAllAssessments(true), /Allegati mancanti/);
});

test('Una modifica durante la conferma annulla il ripristino prima di scrivere qualsiasi dato', async () => {
  const backend = new InMemoryVracuBackend();
  const repo = new VracuOfflineRepository(backend);
  const old = createSurveyWithMedia('esistente');
  await repo.saveAssessment(old, { markActive: true, nowIso: '2026-03-01T10:00:00Z' });
  const staged = await repo.prepareArchiveRestore([createSurveyWithMedia('nuovo'), old], {
    archiveIndex: [], activeSurveyId: 'nuovo', alertThresholds: DEFAULT_ALERT_THRESHOLDS
  });
  await repo.saveAssessment({ ...old, annotazioniLibere: 'Nuova nota' }, { nowIso: '2026-03-01T10:01:00Z' });
  await assert.rejects(staged.commit(), /cambiato/);
  assert.equal(await repo.getActiveSurveyId(), 'esistente');
  assert.equal((await repo.loadAssessment('esistente'))?.annotazioniLibere, 'Nuova nota');
  assert.equal(await repo.loadAssessment('nuovo'), null);
  assert.equal(await repo.loadAlertThresholds(), null);
  assert.equal((await repo.getSyncQueue()).length, 0);
});

test('la copia leggera in localStorage non contiene foto, firme né documenti emessi', () => {
  const survey = {
    ...createSurveyWithMedia('survey-light-1'),
    issuedRevisions: [{
      id: 'rev-1', number: 1, issuedAt: '2026-12-02T10:00:00.000Z', technician: 'Tecnico', ruleset: 'r',
      thresholds: {} as never, checks: [], snapshot: {} as never, wordBase64: 'V09SRA==', pdfBase64: 'UERG', pdfSha256: 'abc'
    }]
  } as VracuChecklistData;
  const light = buildLightLocalStorageMirror(survey);
  const json = JSON.stringify(light);
  assert.ok(!json.includes('data:image'));
  assert.equal(light.issuedRevisions?.[0].wordBase64, '');
  assert.equal(light.issuedRevisions?.[0].pdfBase64, undefined);
  assert.equal(light.issuedRevisions?.[0].pdfSha256, 'abc');
  assert.equal(survey.issuedRevisions?.[0].wordBase64, 'V09SRA==', 'l’originale non viene modificato');
});

test('salvare la copia leggera non cancella foto, firme e documenti emessi già in IndexedDB', async () => {
  const repo = new VracuOfflineRepository(new InMemoryVracuBackend());
  const full = {
    ...createSurveyWithMedia('survey-light-2'),
    issuedRevisions: [{
      id: 'rev-1', number: 1, issuedAt: '2026-12-02T10:00:00.000Z', technician: 'Tecnico', ruleset: 'r',
      thresholds: {} as never, checks: [], snapshot: {} as never, wordBase64: 'V09SRA==', pdfBase64: 'UERG'
    }]
  } as VracuChecklistData;
  await repo.saveAssessment(full, { nowIso: '2026-12-02T10:00:00.000Z' });

  // L'utente modifica la copia leggera prima che IndexedDB sia caricato, e viene salvata.
  const light = buildLightLocalStorageMirror(full);
  light.general = { ...light.general, note: 'modifica fatta subito' } as VracuChecklistData['general'];
  await repo.saveAssessment(light, { nowIso: '2026-12-02T10:05:00.000Z' });

  const loaded = await repo.loadAssessment('survey-light-2');
  assert.ok(loaded);
  assert.equal(loaded.photos?.length, 2);
  assert.equal(loaded.photos?.[0].dataUrl, SAMPLE_JPEG_DATA_URL);
  assert.equal(loaded.firme?.tecnicoFirmaDataUrl, SAMPLE_PNG_DATA_URL);
  assert.equal(loaded.issuedRevisions?.[0].wordBase64, 'V09SRA==');
  assert.equal(loaded.issuedRevisions?.[0].pdfBase64, 'UERG');
});

test('restoreStrippedContent recupera i contenuti completi in memoria', () => {
  const full = createSurveyWithMedia('survey-light-3');
  const light = buildLightLocalStorageMirror(full);
  const restored = restoreStrippedContent(light, full);
  assert.equal(restored.photos?.[1].dataUrl, SAMPLE_PNG_DATA_URL);
  assert.equal(restored.firme?.referenteFirmaDataUrl, SAMPLE_PNG_DATA_URL);
  assert.equal(restoreStrippedContent(full, full), full);
  assert.equal(restoreStrippedContent(light, { ...full, surveyId: 'altro' }), light);
});

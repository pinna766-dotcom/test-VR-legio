import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import {
  calculateIstisanRisk,
  calculatePlantRisk,
  createDemoChecklistData,
  createInitialChecklistData,
  evaluateCrossConsistencyChecks
} from './vracu.logic';
import { buildWordReportModel } from './vracu.word-model';

/**
 * Test di regressione della relazione.
 *
 * Genera il modello della relazione Word (stessi contenuti usati anche da PDF e HTML)
 * per il fascicolo demo e per un fascicolo vuoto e lo confronta con un'istantanea approvata.
 * Se una modifica cambia il testo della relazione, il test fallisce e mostra le differenze:
 * se il cambiamento è voluto, rigenerare le istantanee con `npx vitest run -u` e rileggerle.
 */

const FIXED_NOW = new Date('2026-12-01T09:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW);
  let seed = 1;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function stable<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

test('relazione del fascicolo demo: contenuto invariato', async () => {
  const data = createDemoChecklistData();
  const model = buildWordReportModel(data, DEFAULT_ALERT_THRESHOLDS);
  await expect(JSON.stringify(stable(model), null, 2)).toMatchFileSnapshot(
    './__snapshots__/relazione-demo.model.json'
  );
});

test('relazione di un fascicolo vuoto: contenuto invariato', async () => {
  const data = createInitialChecklistData();
  const model = buildWordReportModel(data, DEFAULT_ALERT_THRESHOLDS);
  await expect(JSON.stringify(stable(model), null, 2)).toMatchFileSnapshot(
    './__snapshots__/relazione-vuota.model.json'
  );
});

test('esiti di rischio e controlli di coerenza del fascicolo demo: invariati', async () => {
  const data = createDemoChecklistData();
  const istisan = calculateIstisanRisk(data, DEFAULT_ALERT_THRESHOLDS);
  const plant = (['FR_AF', 'FR_AC', 'FR_TC', 'FR_IA', 'FR_ALTRI'] as const).map((id) =>
    calculatePlantRisk(id, data.frAnswers)
  );
  const checks = evaluateCrossConsistencyChecks(data, DEFAULT_ALERT_THRESHOLDS);
  await expect(JSON.stringify(stable({ istisan, plant, checks }), null, 2)).toMatchFileSnapshot(
    './__snapshots__/relazione-demo.esiti.json'
  );
});

test('la relazione è deterministica a parità di dati', () => {
  const data = createDemoChecklistData();
  const first = JSON.stringify(buildWordReportModel(data, DEFAULT_ALERT_THRESHOLDS));
  const second = JSON.stringify(buildWordReportModel(data, DEFAULT_ALERT_THRESHOLDS));
  expect(second).toBe(first);
});

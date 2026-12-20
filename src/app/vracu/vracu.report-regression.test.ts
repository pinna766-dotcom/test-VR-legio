import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import {
  calculateIstisanRisk,
  calculatePlantRisk,
  createDemoChecklistData,
  createInitialChecklistData,
  evaluateCrossConsistencyChecks
} from './vracu.logic';
import { buildFinalReport } from './vracu.final-report';

/**
 * Test di regressione della relazione.
 *
 * Genera la relazione in 14 capitoli (stessi contenuti per anteprima, Word e PDF)
 * per il fascicolo demo e per un fascicolo vuoto e la confronta con un'istantanea approvata.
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
  const model = buildFinalReport(data, DEFAULT_ALERT_THRESHOLDS);
  await expect(JSON.stringify(stable(model), null, 2)).toMatchFileSnapshot(
    './__snapshots__/relazione-14cap-demo.json'
  );
});

test('relazione di un fascicolo vuoto: contenuto invariato', async () => {
  const data = createInitialChecklistData();
  const model = buildFinalReport(data, DEFAULT_ALERT_THRESHOLDS);
  await expect(JSON.stringify(stable(model), null, 2)).toMatchFileSnapshot(
    './__snapshots__/relazione-14cap-vuota.json'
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
  const first = JSON.stringify(buildFinalReport(data, DEFAULT_ALERT_THRESHOLDS));
  const second = JSON.stringify(buildFinalReport(data, DEFAULT_ALERT_THRESHOLDS));
  expect(second).toBe(first);
});

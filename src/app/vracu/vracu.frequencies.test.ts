import { expect, test } from 'vitest';
import { monitoringFrequency, reviewFrequency, type MonitoringContext } from './vracu.frequencies';
import { buildFinalReport } from './vracu.final-report';
import { calculateSamplingPointsPlan, createBlankResetChecklistData, createDemoChecklistData } from './vracu.logic';
import type { VracuChecklistData } from './vracu.types';

const none: MonitoringContext = { positives: false, vulnerable: false, whirlpools: false, towers: false };
const survey = (structure: Partial<VracuChecklistData['structure']>) => {
  const d = createBlankResetChecklistData();
  Object.assign(d.structure, structure);
  return d;
};

test('revisione · cadenza consigliata e minimo per tipologia', () => {
  const months = (s: Partial<VracuChecklistData['structure']>) => {
    const r = reviewFrequency(survey(s));
    return [r.months, r.minimum];
  };
  expect(months({ tipologia: 'nosocomiale' })).toEqual([12, 'Annuale']);
  expect(months({ tipologia: 'termale' })).toEqual([12, 'Annuale']);
  expect(months({ tipologia: 'recettivo' })).toEqual([12, 'Ogni 2 anni']);
  expect(months({ tipologia: 'industriale' })).toEqual([24, 'Ogni 3 anni']);
  expect(months({ tipologia: 'collettivo', utenzaFragile: 'SI' })).toEqual([12, 'Ogni 3 anni']);
  expect(months({})).toEqual([null, 'Da definire']);
});

test('monitoraggio · cadenza consigliata e minimo per tipologia e impianti', () => {
  const months = (s: Partial<VracuChecklistData['structure']>, c: Partial<MonitoringContext> = {}) => {
    const r = monitoringFrequency(survey(s), { ...none, ...c });
    return [r.months, r.minimum];
  };
  expect(months({ tipologia: 'nosocomiale', repartiCriticiPartoAcqua: 'SI' }, { vulnerable: true })).toEqual([3, 'Trimestrale']);
  expect(months({ classePriorita: 'CLASSE_A' }, { vulnerable: true })).toEqual([3, 'Semestrale']);
  expect(months({ tipologia: 'nosocomiale' })).toEqual([6, 'Semestrale']);
  expect(months({ tipologia: 'recettivo' }, { whirlpools: true })).toEqual([3, 'Trimestrale per le vasche']);
  expect(months({ tipologia: 'recettivo', classePriorita: 'CLASSE_C' })).toEqual([6, 'Annuale']);
  expect(months({ tipologia: 'industriale' }, { towers: true })).toEqual([6, 'Non fissato']);
  expect(months({ tipologia: 'altro', classePriorita: 'NON_PRIORITARIO' })).toEqual([12, 'Non fissato']);
});

test('monitoraggio · una positività porta la scadenza a un mese, la stagionalità aggiunge la riapertura', () => {
  const hotel = survey({ tipologia: 'recettivo', periodoEsercizio: 'stagionale' });
  expect(monitoringFrequency(hotel, { ...none, positives: true }).months).toBe(1);
  expect(monitoringFrequency(hotel, none).label).toMatch(/Semestrale.*prima della riapertura/);
});

test('relazione · il capitolo 10 riporta le due frequenze e si può escludere', () => {
  const d = createDemoChecklistData();
  const table = (data: VracuChecklistData) => buildFinalReport(data).blocks
    .find(b => b.kind === 'table' && b.headers[1] === 'Frequenza consigliata');
  const found = table(d);
  expect(found?.kind === 'table' && found.rows.map(r => r[1]))
    .toEqual([reviewFrequency(d).label, calculateSamplingPointsPlan(d).frequenzaMonitoraggio]);
  expect(table({ ...d, pdfExcluded: ['10.frequenze'] })).toBeUndefined();
});

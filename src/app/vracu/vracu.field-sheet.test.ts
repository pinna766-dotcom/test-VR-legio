import { expect, test } from 'vitest';
import { previewLabImport } from './vracu-lab-import';
import { createFollowUpSurvey } from './vracu-workflow';
import { fieldPointLabel, normalizeFieldSheet, type FieldPoint } from './vracu.field-points';
import {
  addFieldPoint, applyFieldConfirmations, duplicateFieldPoint, fieldConfirmations, fieldPending, fieldPointFindings, fieldReadings, fieldSample, fieldStagnation,
  findFieldPoint, importPlanPoints, importSection8Points, patchFieldSample, planPointsToImport, removeFieldPoint, setFieldMixer, setFieldReading,
  setFieldSample, setFieldStagnation, updateFieldPoint
} from './vracu.field-sheet';
import { applySection8AutoRules, calculateSamplingPointsPlan, createDemoChecklistData, createInitialChecklistData, syncRecommendedPointsToSection88 } from './vracu.logic';
import type { VracuChecklistData } from './vracu.types';

const rules = (d: VracuChecklistData) => applySection8AutoRules(d).updatedData;
const place = { tipo: 'doccia' as const, edificio: 'Corpo A', piano: 'P1', zona: 'Degenza', locale: 'Camera 104' };
const LABEL = 'Corpo A · P1 · Degenza · Camera 104 (doccia)';

function start(patch: Partial<FieldPoint> = place) {
  const r = addFieldPoint(createInitialChecklistData(), patch);
  return { d: r.data, id: r.id, p: () => findFieldPoint(r.data, r.id)! };
}

test('Un punto compilato una volta riempie Sez. 8, Sez. 3.5, Sez. 5 e Sez. 7', () => {
  const { d: d0, id } = start();
  let d = setFieldReading(d0, id, 'tempAcs', '44,5', '10:30');
  d = setFieldReading(d, id, 'tempAfs', '18');
  d = setFieldReading(d, id, 'portata', '8');
  d = setFieldReading(d, id, 'ph', '7,2');
  d = setFieldStagnation(d, id, { condizione: 'limitato_utilizzo' });
  d = setFieldSample(d, id, 'ACS', true);
  d = rules(updateFieldPoint(d, id, { statoTerminale: 'incrostato' }));

  expect(d.temperatureRows[0]).toMatchObject({ puntoControllo: LABEL, tempAcs: '44,5', tempAfs: '18', oraRilievo: '10:30', acsConforme: false, afsConforme: true });
  expect(d.portataRows[0]).toMatchObject({ terminale: LABEL, portataSingola: '8' });
  expect(d.disinfettanteRows[0]).toMatchObject({ puntoMisura: LABEL, ph: '7,2' });
  expect(d.ramiMortiRows.filter((r) => r.condizione).map((r) => r.linea)).toEqual(['ACS', 'AFS']);
  expect(fieldSample(d, findFieldPoint(d, id)!, 'ACS')).toMatchObject({ controlPointCode: 'P01-C', puntoPrelievo: LABEL, circuito: 'ACS' });
  for (const code of ['FR.AC.6', 'FR.AC.4', 'FR.AF.3']) expect(d.frAnswers[code].risposta).toBe('NO');
  for (const code of ['B6', 'D2']) expect(d.sez7Answers[code]).toMatchObject({ risposta: 'NO', rilievoStatoDiFatto: expect.stringContaining(LABEL) });
  expect(d.frAnswers['FR.AF.5'].risposta).not.toBe('NO');
  const zone = d.rilievoImpianto!.zone;
  expect(zone).toHaveLength(1);
  expect(zone[0]).toMatchObject({ edificio: 'Corpo A', piano: 'P1', nome: 'Degenza', puntiUso: {} });
  expect(zone[0].rilieviIds).toHaveLength(3);
  expect(fieldPointFindings(d, findFieldPoint(d, id)!)).toEqual(expect.arrayContaining(['B6', 'FR.AC.6', 'D2']));
});

test('Una misura corretta ritira il «NO» automatico, ma non quello motivato dal tecnico', () => {
  const { d: d0, id } = start();
  let d = rules(setFieldReading(d0, id, 'tempAcs', '5'));
  expect(d.frAnswers['FR.AC.6'].risposta).toBe('NO');
  d = rules(setFieldReading(d, id, 'tempAcs', '52'));
  expect(d.frAnswers['FR.AC.6']).toMatchObject({ risposta: 'NON_VERIFICATO', note: '' });
  expect(d.sez7Answers['B6']).toEqual({ risposta: 'NON_VERIFICATO', rilievoStatoDiFatto: '' });

  d = rules(setFieldReading(d, id, 'tempAcs', '45'));
  d = { ...d, frAnswers: { ...d.frAnswers, 'FR.AC.6': { risposta: 'NO', note: 'Verificato anche con il manutentore.' } } };
  d = rules(setFieldReading(d, id, 'tempAcs', '52'));
  expect(d.frAnswers['FR.AC.6']).toMatchObject({ risposta: 'NO', note: 'Verificato anche con il manutentore.' });
});

test('Rami morti e terminali poco usati registrati non diventano «non censiti» (A6, D5)', () => {
  const { d: d0, id } = start();
  let d = rules(setFieldStagnation(d0, id, { condizione: 'ramo_morto', linea: 'ACS' }));
  expect(d.sez7Answers['A6']).toMatchObject({ rilievoStatoDiFatto: expect.stringContaining('Censiti n. 1') });
  expect(d.sez7Answers['A6'].risposta).not.toBe('NO');
  // B11 chiede dei tratti non ricircolati di lunghezza significativa: si annota, non si risponde
  expect(d.sez7Answers['B11']).toMatchObject({ risposta: 'NON_VERIFICATO', rilievoStatoDiFatto: expect.stringContaining('Da valutare la lunghezza') });
  expect(d.sez9Components['rami_morti'].esito).toBe('rilevato_parte');
  // la scelta del tecnico resta
  d = rules({ ...d, sez7Answers: { ...d.sez7Answers, A6: { ...d.sez7Answers['A6'], risposta: 'NO' } } });
  expect(d.sez7Answers['A6'].risposta).toBe('NO');
  d = rules(setFieldStagnation(d, id, { condizione: '' }));
  expect(d.sez9Components['rami_morti']).toMatchObject({ esito: 'non_verificato', statoDiFatto: '' });
  expect(d.frAnswers['FR.AC.3'].risposta).toBe('NON_VERIFICATO');
});

test('Il testo di Sez. 9 scritto dal tecnico non viene sostituito dalle regole automatiche', () => {
  const { d: d0, id } = start();
  d0.sez9Components['rami_morti'] = { esito: 'rilevato_parte', statoDiFatto: 'Testo del tecnico.' };
  const d = rules(setFieldStagnation(d0, id, { condizione: 'ramo_morto', linea: 'ACS' }));
  expect(d.sez9Components['rami_morti'].statoDiFatto).toBe('Testo del tecnico.');
});

test('Rinominare il punto aggiorna tutte le righe; una modifica dalla Sez. 8 si vede nella scheda', () => {
  const { d: d0, id } = start();
  let d = setFieldSample(setFieldReading(d0, id, 'tempAcs', '52'), id, 'ACS', true);
  d = updateFieldPoint(d, id, { zona: 'Pediatria', codice: 'X9' });
  const renamed = 'Corpo A · P1 · Pediatria · Camera 104 (doccia)';
  expect(d.temperatureRows[0].puntoControllo).toBe(renamed);
  expect(d.legionellaRows[0]).toMatchObject({ puntoPrelievo: renamed, controlPointCode: 'X9-C' });
  expect(d.rilievoImpianto!.zone.map((z) => z.nome)).toEqual(['Pediatria']);
  d = { ...d, temperatureRows: d.temperatureRows.map((r, i) => (i ? r : { ...r, tempAcs: '49' })) };
  expect(fieldReadings(d, findFieldPoint(d, id)!).tempAcs).toBe('49');
});

test('Accumulo e ricircolo vanno in 8.7 e 8.6, non tra le temperature di erogazione', () => {
  let { d, id } = start({ tipo: 'fondo_bollitore', locale: 'Centrale' });
  d = rules(setFieldReading(d, id, 'tempAccumulo', '55'));
  expect(d.temperatureRows.every((r) => !r.tempAcs)).toBe(true);
  expect(d.altreMisureRows.filter((r) => r.valoreRilevato === '55')).toHaveLength(1);
  expect(d.sez7Answers['B5'].risposta).toBe('NO');
  expect(d.frAnswers['FR.AC.7'].risposta).toBe('NO');
  expect(d.sez7Answers['B6']?.risposta).not.toBe('NO');
  const before = d.altreMisureRows.length;
  d = rules(setFieldReading(d, id, 'tempAccumulo', ''));
  expect(d.altreMisureRows).toHaveLength(before);
  expect(d.frAnswers['FR.AC.7'].risposta).toBe('NON_VERIFICATO');

  ({ data: d, id } = addFieldPoint(d, { tipo: 'ritorno_ricircolo', locale: 'C1' }));
  d = rules(setFieldReading(setFieldReading(d, id, 'tempMandata', '58'), id, 'tempRitorno', '47'));
  expect(d.ricircoloRows[0]).toMatchObject({ tempRitorno: '47', deltaMandataRitorno: '11.0', esito: 'CRITICO_LT_50' });
  expect(d.rilievoImpianto!.colonne[0]).toMatchObject({ codice: 'C1', ricircolata: 'SI', ricircoloRowId: d.ricircoloRows[0].id });
  expect(d.sez7Answers['B8'].risposta).toBe('NO');
  expect(d.hotWater.reteRicircoloPresente).toBe('SI');
});

test('Con il miscelatore la temperatura a monte vale anche per la check-list TMV', () => {
  const { d: d0, id } = start();
  let d = setFieldMixer(d0, id, true);
  d = setFieldReading(setFieldReading(d, id, 'tempAcs', '55'), id, 'tempMiscelata', '40');
  expect(d.tmvAudit).toMatchObject({ presente: 'SI', devices: [{ ubicazione: LABEL, tempAcsMonteC: '55', tempMiscelataC: '40' }] });
});

test('Le conferme propongono «Sì» solo se tutte le misure sono a norma e la voce è in sospeso', () => {
  const { d: d0, id } = start();
  let d = rules(setFieldReading(setFieldReading(d0, id, 'tempAcs', '52'), id, 'tempAfs', '22'));
  const codes = () => fieldConfirmations(d).map((c) => c.code);
  // senza tempo di scorrimento la misura non prova la temperatura a regime
  expect(codes()).toEqual([]);
  expect(fieldPending(d).map((c) => c.code)).toEqual(['B6', 'FR.AC.6']);
  d = rules(setFieldReading(d, id, 'scorrimento', '60'));
  expect(codes()).toEqual(['B6', 'FR.AC.6']);
  expect(d.sez7Answers['B6']?.risposta).not.toBe('SI');
  d = rules(applyFieldConfirmations(d, fieldConfirmations(d)));
  expect(d.sez7Answers['B6'].risposta).toBe('SI');
  expect(codes()).toEqual([]);
  d = rules(setFieldReading(d, id, 'tempAcs', '40'));
  expect(d.sez7Answers['B6'].risposta).toBe('NO');
});

test('Il piano prepara la scheda, il prelievo lo segna eseguito e non si creano doppioni in 8.8', () => {
  const demo = createDemoChecklistData();
  demo.legionellaRows = [];
  const plan = calculateSamplingPointsPlan(demo);
  const active = plan.puntiConsigliati.filter((p) => p.stato !== 'escluso');
  const { data, added } = importPlanPoints(demo, plan);
  expect(added).toBe(active.length);
  expect(data.legionellaRows).toHaveLength(active.length);
  expect(planPointsToImport(data, calculateSamplingPointsPlan(data))).toEqual([]);
  expect(syncRecommendedPointsToSection88(data, calculateSamplingPointsPlan(data)).addedLegionellaCount).toBe(0);
  expect(data.schedaCampo!.punti.map((p) => p.tipo)).toEqual(expect.arrayContaining(['mandata_acs', 'ritorno_ricircolo', 'fondo_bollitore']));

  const first = data.schedaCampo!.punti[0];
  const done = patchFieldSample(data, first.id, first.circuiti as 'ACS', { tempPrelievo: '58' });
  const planId = fieldSample(done, first, first.circuiti as 'ACS')!.planPointId;
  expect(calculateSamplingPointsPlan(done).puntiConsigliati.find((p) => p.id === planId)?.stato).toBe('eseguito');
  // seconda importazione: nulla da aggiungere
  expect(importPlanPoints(done, calculateSamplingPointsPlan(done)).added).toBe(0);
});

test('La criticità nata da un punto è coperta dal prelievo dello stesso punto', () => {
  const { d: d0, id } = start();
  d0.hotWater.modalitaProduzione = 'istantanea';
  let d = rules(setFieldReading(d0, id, 'tempAcs', '42'));
  const critical = () => calculateSamplingPointsPlan(d).puntiConsigliati.find((p) => p.id.startsWith('rec-crit-temp-'))!;
  expect(critical().stato).toBe('programmato');
  d = patchFieldSample(setFieldSample(d, id, 'ACS', true), id, 'ACS', { tempPrelievo: '42' });
  expect(critical().stato).toBe('eseguito');
  const names = syncRecommendedPointsToSection88(d, calculateSamplingPointsPlan(d)).updatedLegionellaRows.map((r) => r.puntoPrelievo);
  expect(names.some((n) => n.includes('verifica anomalia'))).toBe(false);
});

test('I punti già compilati in Sez. 8 si riprendono senza toccare le righe', () => {
  const demo = createDemoChecklistData();
  const { data, added } = importSection8Points(demo);
  expect(added).toBeGreaterThan(0);
  expect(data.temperatureRows).toEqual(demo.temperatureRows);
  expect(data.legionellaRows).toEqual(demo.legionellaRows);
  expect(data.ricircoloRows).toEqual(demo.ricircoloRows);
  expect(importSection8Points(data).added).toBe(0);
});

test('Eliminare un punto toglie le sue misure ma conserva i prelievi con referto', () => {
  const { d: d0, id } = start();
  let d = setFieldSample(setFieldSample(setFieldReading(d0, id, 'tempAcs', '42'), id, 'ACS', true), id, 'AFS', true);
  const acs = findFieldPoint(d, id)!.righe.legAcs;
  d = { ...d, legionellaRows: d.legionellaRows.map((r) => (r.id === acs ? { ...r, valoreRilevato: '200' } : r)) };
  d = rules(removeFieldPoint(rules(d), id));
  expect(d.schedaCampo!.punti).toEqual([]);
  expect(d.temperatureRows.some((r) => r.tempAcs)).toBe(false);
  expect(d.legionellaRows.filter((r) => r.puntoPrelievo).map((r) => r.id)).toEqual([acs]);
  expect(d.rilievoImpianto!.zone).toEqual([]);
  expect(d.frAnswers['FR.AC.6'].risposta).toBe('NON_VERIFICATO');
});

test('Il CSV del laboratorio abbina calda e fredda dello stesso punto', () => {
  const { d: d0, id } = start();
  const d = setFieldSample(setFieldSample(d0, id, 'ACS', true), id, 'AFS', true);
  const csv = 'codice_punto;id_campione;rapporto;risultato;unita;lod;loq\nP01-C;C1;R1;50;UFC/L;;\nP01-F;C2;R1;20;UFC/L;;';
  const rows = previewLabImport(csv, d.legionellaRows);
  const righe = findFieldPoint(d, id)!.righe;
  expect(rows.map((r) => [r.targetId, r.issues])).toEqual([[righe.legAcs, []], [righe.legAfs, []]]);
});

test('Punto simile e sopralluogo successivo riportano posizione e prelievi, mai le misure', () => {
  const { d: d0, id } = start();
  let d = setFieldSample(setFieldReading(d0, id, 'tempAcs', '52'), id, 'ACS', true);
  const copy = duplicateFieldPoint(d, id);
  d = copy.data;
  const p2 = findFieldPoint(d, copy.id)!;
  expect(p2).toMatchObject({ codice: 'P02', tipo: 'doccia', zona: 'Degenza', locale: '' });
  expect(fieldReadings(d, p2).tempAcs).toBe('');
  expect(fieldSample(d, p2, 'ACS')?.controlPointCode).toBe('P02-C');

  const next = createFollowUpSurvey(d);
  const again = next.schedaCampo!.punti;
  expect(again.map(fieldPointLabel)).toEqual(d.schedaCampo!.punti.map(fieldPointLabel));
  expect(fieldReadings(next, again[0]).tempAcs).toBe('');
  expect(fieldSample(next, again[0], 'ACS')?.tempPrelievo).toBe('');
  expect(fieldStagnation(next, again[0]).condizione).toBe('');
});

test('Una scheda danneggiata o assente si carica senza errori; il codice resta unico', () => {
  expect(normalizeFieldSheet(undefined)).toEqual({ punti: [] });
  expect(normalizeFieldSheet({ punti: [null, { tipo: 'inventato', righe: { legAcs: 3 } }] }).punti[0]).toMatchObject({ codice: 'P01', tipo: '', righe: {} });
  const { d: d0, id } = start();
  const b = addFieldPoint(d0, place);
  expect(findFieldPoint(updateFieldPoint(b.data, b.id, { codice: 'p01' }), b.id)!.codice).toBe('P02');
  expect(findFieldPoint(updateFieldPoint(b.data, id, { codice: ' ' }), id)!.codice).toBe('P01');
});

import { describe, expect, test } from 'vitest';
import { actionProposals } from './vracu.actions';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { declaredAnswers } from './vracu.declared-answers';
import { reviewFinalReport } from './vracu.final-check';
import { buildFinalReport } from './vracu.final-report';
import { createInitialChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { chooseSamplingHistory, editSamplingNote, samplingHistory, samplingHistoryNote } from './vracu.sampling-history';
import type { SamplingReports, VracuChecklistData } from './vracu.types';

function pratica(choice?: SamplingReports | 'mai', result = false): VracuChecklistData {
  const d = createInitialChecklistData();
  d.general.dataSopralluogo = '2026-07-15';
  if (result) d.legionellaRows[0] = { ...d.legionellaRows[0], puntoPrelievo: 'Doccia', circuito: 'ACS', valoreRilevato: '50' };
  return choice ? chooseSamplingHistory(d, choice) : d;
}
const open = (d: VracuChecklistData) => evaluateCrossConsistencyChecks(d, DEFAULT_ALERT_THRESHOLDS).checks
  .filter((c) => c.status === 'INCOERENZA' || c.status === 'BLOCCO').map((c) => c.code);
const report = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d).blocks);
const f3 = (d: VracuChecklistData) => declaredAnswers(d).find((x) => x.code === 'F3')?.esito;
const DRAFT = 'REFERTI-CAMPIONAMENTI';

describe('Campionamenti precedenti', () => {
  test('ogni risposta porta in relazione la propria nota e la risposta F3', () => {
    expect(report(pratica('visionati'))).toContain('Sono stati visionati i referti');
    expect(report(pratica('non_disponibili'))).toContain('I referti non sono stati esibiti e i risultati non sono stati considerati');
    expect(report(pratica('mai'))).toContain('Non risultano campionamenti precedenti.');
    expect([f3(pratica('visionati')), f3(pratica('non_disponibili')), f3(pratica('mai'))]).toEqual(['SI', 'NO', 'NO']);
  });

  test('«mai effettuati» propone il campionamento con una scadenza; le altre risposte no', () => {
    const has = (d: VracuChecklistData) => actionProposals(d, DEFAULT_ALERT_THRESHOLDS).has('AC-GEST-03');
    expect([has(pratica('mai')), has(pratica('non_disponibili')), has(pratica('visionati'))]).toEqual([true, false, false]);
  });

  test('i risultati senza referto tengono la relazione in bozza e non vengono cancellati', () => {
    const d = pratica('non_disponibili', true);
    expect(open(d)).toContain(DRAFT);
    expect(reviewFinalReport(d).draftChecks.map((c) => c.code)).toContain(DRAFT);
    expect(d.legionellaRows[0].valoreRilevato).toBe('50');
    expect(open(pratica('non_disponibili'))).not.toContain(DRAFT);
    expect(open(pratica('mai', true))).toContain('COERENZA-CAMPIONAMENTI-SEZ2');
  });

  test('un campione prelevato per questa valutazione non contraddice la risposta', () => {
    for (const choice of ['mai', 'non_disponibili'] as const) {
      const d = pratica(choice, true);
      d.legionellaRows[0].dataPrelievo = '2026-07-15';
      expect(open(d)).not.toContain(DRAFT);
      expect(open(d)).not.toContain('COERENZA-CAMPIONAMENTI-SEZ2');
      d.legionellaRows[0].dataPrelievo = '2025-07-15';
      expect(open(d).some((c) => c === DRAFT || c === 'COERENZA-CAMPIONAMENTI-SEZ2')).toBe(true);
    }
  });

  test('referti disponibili: nessun controllo chiede di trascrivere i risultati', () => {
    for (const d of [pratica('visionati'), pratica('visionati', true)]) {
      expect(open(d).filter((c) => /REFERTI|CAMPIONAMENTI/.test(c))).toEqual([]);
    }
  });

  test('un prelievo della Scheda di campo, senza data, è di questo sopralluogo', () => {
    const d = pratica('mai');
    d.legionellaRows[0] = { ...d.legionellaRows[0], puntoPrelievo: 'Doccia', circuito: 'ACS', tempPrelievo: '45' };
    expect(open(d)).not.toContain('COERENZA-CAMPIONAMENTI-SEZ2');
    expect(actionProposals(d, DEFAULT_ALERT_THRESHOLDS).has('AC-GEST-03')).toBe(false);
  });

  test('una pratica salvata con il solo «Sì» resta da precisare, salvo rapporti già consegnati', () => {
    const d = pratica(undefined, true);
    d.structure.campionamentiEffettuati = 'SI';
    expect(samplingHistory(d)).toBe('da_precisare');
    expect(open(d)).toContain(DRAFT);
    d.general.documentazioneConsegnata.rapportiProvaPrecedenti = true;
    expect(samplingHistory(d)).toBe('visionati');
    expect(open(d)).not.toContain(DRAFT);
  });

  test('la nota del tecnico resta legata alla sua risposta e non si perde', () => {
    let d = editSamplingNote(pratica('mai'), 'Nota mia.');
    expect(samplingHistoryNote(d)).toBe('Nota mia.');
    d = chooseSamplingHistory(d, 'non_disponibili');
    expect(samplingHistoryNote(d)).toContain('dichiarato in sede di sopralluogo');
    d = chooseSamplingHistory(d, 'mai');
    expect(samplingHistoryNote(d)).toBe('Nota mia.');
    expect(samplingHistoryNote(editSamplingNote(d, ''))).toContain('Non risultano campionamenti precedenti.');
  });
});

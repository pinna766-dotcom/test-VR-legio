import { describe, expect, test } from 'vitest';
import { actionProposals } from './vracu.actions';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { addFieldPoint, findFieldPoint, setFieldSample } from './vracu.field-sheet';
import { buildFinalReport } from './vracu.final-report';
import { generateStandaloneHtml } from './vracu.html-export';
import { removeStoredAnalyses, reportsState, resultsInReports, storedAnalyses } from './vracu.lab-reports';
import { calculatePlantRisk, createDemoChecklistData, createInitialChecklistData, evaluateCrossConsistencyChecks, validateSurveyState } from './vracu.logic';
import { chooseSamplingHistory } from './vracu.sampling-history';
import type { SamplingReports, VracuChecklistData } from './vracu.types';

/** La pratica dimostrativa senza analisi registrate, con una delle risposte della Sez. 2. */
const pratica = (choice: SamplingReports | 'mai' | 'non_verificato') => chooseSamplingHistory(removeStoredAnalyses(createDemoChecklistData()), choice);
const blocks = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d, DEFAULT_ALERT_THRESHOLDS).blocks);
const NOT_CONSIDERED = 'Il giudizio sul rischio si basa sul sopralluogo e non tiene conto ';

describe('Risultati nei referti allegati', () => {
  test('lo stato dei referti viene solo dalla risposta della Sez. 2', () => {
    expect((['visionati', 'non_disponibili', 'mai', 'non_verificato'] as const).map((c) => reportsState(pratica(c))))
      .toEqual(['allegati', 'non_disponibili', 'da_eseguire', 'non_indicato']);
  });

  test('disponibili: la relazione li allega e non mostra colonne vuote', () => {
    const text = blocks(pratica('visionati'));
    expect(text).toContain('allegati alla presente relazione come sua parte integrante');
    expect(text).toContain('Referti di laboratorio');
    expect(text).toContain(NOT_CONSIDERED + 'dei risultati analitici riportati nei referti allegati.');
    expect(text).toContain('Superiore a 10.000');
    for (const absent of ['Risultato (UFC/L)', 'Risultato (µg/L)', 'Dato non disponibile', 'Fascia riscontrata', 'saranno allegati separatamente', 'Data prevista per i referti']) {
      expect(text).not.toContain(absent);
    }
  });

  test('negli altri casi la relazione non afferma che i referti sono allegati', () => {
    const expected = {
      non_disponibili: 'I referti delle analisi già eseguite non sono disponibili.',
      mai: 'I campionamenti e le analisi per la ricerca di Legionella sono da eseguire.',
      non_verificato: 'Gli eventuali risultati delle analisi'
    };
    for (const [choice, sentence] of Object.entries(expected)) {
      const text = blocks(pratica(choice as keyof typeof expected));
      expect(text).toContain(sentence);
      expect(text).toContain('In assenza di referti non è possibile escludere');
      expect(text).toContain(NOT_CONSIDERED + 'di risultati analitici.');
      expect(text).not.toContain('parte integrante');
      expect(text).not.toContain('Referti di laboratorio');
    }
  });

  test('campioni prelevati con la Scheda di campo: i referti sono attesi', () => {
    const d = pratica('mai');
    d.legionellaRows = [{ id: 'x', puntoPrelievo: 'Doccia', circuito: 'ACS', tipologiaPrelievo: 'dopo_scorrimento', tempPrelievo: '45', configurazione: 'con_terminale' }];
    expect(reportsState(d)).toBe('attesa');
    expect(blocks(d)).toContain('I referti non sono ancora disponibili e saranno allegati');
    expect(blocks(chooseSamplingHistory(d, 'visionati'))).toContain('saranno allegati al loro ricevimento');
  });

  test('nessun controllo chiede risultati, LoD o limiti', () => {
    for (const choice of ['visionati', 'non_disponibili', 'mai'] as const) {
      const d = pratica(choice);
      d.general.documentazioneConsegnata.rapportiProvaPrecedenti = choice === 'visionati';
      expect(validateSurveyState(d, DEFAULT_ALERT_THRESHOLDS).filter((i) => /Analisi|8\.8/.test(i.section || ''))).toEqual([]);
      expect(evaluateCrossConsistencyChecks(d, DEFAULT_ALERT_THRESHOLDS).inconsistencies.filter((c) => /CAMPIONAMENTI|REFERTI/.test(c.code))).toEqual([]);
    }
  });

  test('anche il verbale HTML rimanda ai referti', () => {
    const d = pratica('visionati');
    const risk = calculatePlantRisk('FR_AF', d.frAnswers, true);
    const html = generateStandaloneHtml(d, risk, risk, risk, risk, risk, []);
    expect(html).toContain('Punti di Prelievo e Referti');
    expect(html).not.toMatch(/In analisi|IN ATTESA|Prevalenza del Lotto<|In attesa</);
  });
});

describe('Analisi registrate nelle pratiche salvate', () => {
  test('restano in uso finché il tecnico non le toglie', () => {
    const demo = createDemoChecklistData();
    demo.legionellaRows[0].valoreRilevato = '1500';
    expect(resultsInReports(demo)).toBe(false);
    expect(storedAnalyses(demo)!.legionella.length).toBeGreaterThan(0);
    expect(actionProposals(demo, DEFAULT_ALERT_THRESHOLDS).get('AC-DIS-03')?.some((o) => o.key.startsWith('8.8:'))).toBe(true);
    const cleaned = removeStoredAnalyses(demo);
    expect(storedAnalyses(cleaned)).toBeNull();
    expect(resultsInReports(cleaned)).toBe(true);
    expect(actionProposals(cleaned, DEFAULT_ALERT_THRESHOLDS).get('AC-DIS-03')?.some((o) => o.key.startsWith('8.8:')) ?? false).toBe(false);
  });

  test('una pratica nuova non ne contiene', () => expect(storedAnalyses(createInitialChecklistData())).toBeNull());

  test('i prelievi della Scheda di campo restano, senza il risultato', () => {
    const point = addFieldPoint(createDemoChecklistData(), { tipo: 'doccia', circuiti: 'ACS', edificio: '', piano: '', zona: '', locale: 'Bagno 1' });
    const d = setFieldSample(point.data, point.id, 'ACS', true);
    const row = findFieldPoint(d, point.id)!.righe.legAcs!;
    d.legionellaRows = d.legionellaRows.map((r) => (r.id === row ? { ...r, valoreRilevato: '1500', tempPrelievo: '44' } : r));
    const after = removeStoredAnalyses(d).legionellaRows;
    expect(after.map((r) => [r.id, r.valoreRilevato, r.tempPrelievo])).toEqual([[row, '', '44']]);
  });
});

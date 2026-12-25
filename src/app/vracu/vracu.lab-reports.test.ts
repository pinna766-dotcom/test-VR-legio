import { describe, expect, test } from 'vitest';
import { actionProposals, createSelectedActionFromCatalog } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { addFieldPoint, findFieldPoint, setFieldSample } from './vracu.field-sheet';
import { buildFinalReport } from './vracu.final-report';
import { generateStandaloneHtml } from './vracu.html-export';
import { FUTURE_EXCEEDANCE, removeStoredAnalyses, reportsState, resultsInReports, storedAnalyses } from './vracu.lab-reports';
import { calculatePlantRisk, createDemoChecklistData, createInitialChecklistData, evaluateCrossConsistencyChecks, validateSurveyState } from './vracu.logic';
import { chooseSamplingHistory } from './vracu.sampling-history';
import type { SamplingReports, VracuChecklistData } from './vracu.types';

/** La pratica dimostrativa senza analisi registrate, con una delle risposte della Sez. 2. */
const pratica = (choice: SamplingReports | 'mai' | 'non_verificato') => chooseSamplingHistory(removeStoredAnalyses(createDemoChecklistData()), choice);
const blocks = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d, DEFAULT_ALERT_THRESHOLDS).blocks);
const PROVISIONAL = 'Il giudizio sul rischio è quindi provvisorio su questo punto';
const NOT_FINAL = 'il giudizio sul rischio non è definitivo finché non sono prescritte le misure previste dalle Linee guida';

describe('Risultati nei referti allegati', () => {
  test('lo stato dei referti viene solo dalla risposta della Sez. 2', () => {
    expect((['visionati', 'non_disponibili', 'mai', 'non_verificato'] as const).map((c) => reportsState(pratica(c))))
      .toEqual(['allegati', 'non_disponibili', 'da_eseguire', 'non_indicato']);
  });

  test('disponibili: la relazione li allega e non mostra colonne vuote', () => {
    const text = blocks(pratica('visionati'));
    expect(text).toContain('allegati alla presente relazione come sua parte integrante');
    expect(text).toContain('Referti di laboratorio');
    expect(text).toContain('La valutazione del rischio comprende gli esiti delle analisi riportati nei referti allegati');
    expect(text).toContain('Se un referto riporta un superamento dei valori di riferimento per Legionella, ' + NOT_FINAL);
    expect(text).not.toMatch(/non tiene conto|provvisorio su questo punto/);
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
      expect(text).toContain(PROVISIONAL);
      expect(text).not.toContain('non tiene conto');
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

  test('i referti allegati seguono la risposta sui superamenti', () => {
    const d = pratica('visionati');
    expect(blocks(d)).toContain('Se un referto riporta un superamento');
    d.structure.superamentiReferti = 'NO';
    expect(blocks(d)).toContain('non risultano superamenti dei valori di riferimento');
    Object.assign(d.structure, { superamentiReferti: 'SI', superamentiRefertiNota: '1.200 UFC/L, doccia 12' });
    expect(blocks(d)).toMatch(/risulta un superamento[^"]*\(1\.200 UFC\/L, doccia 12\), per il quale nel piano non risulta/);
    d.selectedCorrectiveActions = [createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === 'AC-DIS-03')!, d)];
    expect(blocks(d)).toContain('gestito con le azioni correttive prescritte');
  });

  test('un superamento senza l’azione corrispondente rende il giudizio non definitivo', () => {
    const recorded = (value: string, ...ids: string[]) => {
      const d = createDemoChecklistData();
      d.legionellaRows = [{ ...d.legionellaRows[0], id: 'qa', puntoPrelievo: 'Doccia', valoreRilevato: value, limiteRiferimento: '100' }];
      d.selectedCorrectiveActions = ids.map((id) => createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === id)!, d));
      return blocks(d);
    };
    const open = /È registrato un superamento.*\(12000 UFC\/L: Doccia\).*Il giudizio sul rischio non è definitivo/;
    expect(recorded('12000')).toMatch(open);
    // Il solo ricampionamento non corregge l'impianto.
    expect(recorded('12000', 'AC-GEST-02', 'AC-GEST-03')).toMatch(open);
    expect(recorded('12000', 'AC-DIS-03')).not.toContain('È registrato un superamento');
    expect(recorded('300')).toContain('È registrato un superamento');
    expect(recorded('300', 'AC-GEST-03')).toContain('È registrato un superamento');
    expect(recorded('50')).toContain('comprende gli esiti delle analisi per Legionella riportati nella presente relazione');
  });

  test('l’impegno per i superamenti futuri è in ogni relazione, accanto a quello già noto', () => {
    const known = createDemoChecklistData();
    known.legionellaRows = [{ ...known.legionellaRows[0], id: 'qa', valoreRilevato: '12000', limiteRiferimento: '100' }];
    known.selectedCorrectiveActions = [];
    for (const d of [known, createDemoChecklistData(), pratica('visionati'), pratica('non_disponibili'), pratica('mai'), createInitialChecklistData()]) {
      expect(blocks(d).split(FUTURE_EXCEEDANCE)).toHaveLength(2);
    }
    expect(blocks(known)).toContain('È registrato un superamento');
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

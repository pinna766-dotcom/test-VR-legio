import { describe, expect, test } from 'vitest';
import { actionProposals } from './vracu.actions';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { reviewFinalReport } from './vracu.final-check';
import { buildFinalReport } from './vracu.final-report';
import { hasTypedResults, moveResultsToReports, reportedExceedance, resultsInReports } from './vracu.lab-reports';
import { calculatePlantRisk, createDemoChecklistData, createInitialChecklistData, evaluateCrossConsistencyChecks, validateSurveyState } from './vracu.logic';
import { generateStandaloneHtml } from './vracu.html-export';
import type { VracuChecklistData } from './vracu.types';

type Outcome = VracuChecklistData['legionellaHeader']['esitoReferti'];
/** La pratica dimostrativa senza i valori: punti, date e modalità di prelievo restano. */
function pratica(esitoReferti?: Outcome): VracuChecklistData {
  const d = moveResultsToReports(createDemoChecklistData());
  d.legionellaHeader = { ...d.legionellaHeader, esitoReferti };
  return d;
}
const blocks = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d, DEFAULT_ALERT_THRESHOLDS).blocks);
const verbale = (d: VracuChecklistData) => {
  const risk = calculatePlantRisk('FR_AF', d.frAnswers, true);
  return generateStandaloneHtml(d, risk, risk, risk, risk, risk, []);
};
const codes = (d: VracuChecklistData) => evaluateCrossConsistencyChecks(d, DEFAULT_ALERT_THRESHOLDS).inconsistencies.map((c) => c.code);

describe('Risultati nei referti allegati', () => {
  test('una pratica nuova usa i referti; una con valori già inseriti continua a usarli', () => {
    expect(resultsInReports(createInitialChecklistData())).toBe(true);
    const demo = createDemoChecklistData();
    expect(resultsInReports(demo)).toBe(false);
    demo.legionellaHeader.esitoReferti = 'legionella';
    expect(reportedExceedance(demo, 'legionella')).toBe(false);
  });

  test('passare ai referti toglie solo i risultati', () => {
    const before = createDemoChecklistData(), after = pratica();
    expect(hasTypedResults(before)).toBe(true);
    expect(hasTypedResults(after)).toBe(false);
    expect(after.legionellaRows.map((r) => [r.puntoPrelievo, r.tempPrelievo, r.dataPrelievo])).toEqual(before.legionellaRows.map((r) => [r.puntoPrelievo, r.tempPrelievo, r.dataPrelievo]));
  });

  test('la relazione rimanda ai referti, li elenca tra gli allegati e non mostra colonne vuote', () => {
    const text = blocks(pratica('nessuno'));
    expect(text).toContain('allegati alla presente relazione come sua parte integrante. I referti non riportano superamenti');
    expect(text).toContain('Referti di laboratorio');
    for (const absent of ['Risultato (UFC/L)', 'Risultato (µg/L)', 'Dato non disponibile', 'Fascia riscontrata', 'saranno allegati separatamente', 'Data prevista per i referti', 'non tiene conto dei risultati']) {
      expect(text).not.toContain(absent);
    }
    expect(text).toContain('Superiore a 10.000');
  });

  test('senza esito indicato la relazione dichiara che il giudizio non considera le analisi', () => {
    expect(blocks(pratica())).toContain('non tiene conto dei risultati delle analisi');
    const waiting = blocks(pratica('attesa'));
    expect(waiting).toContain('non sono ancora disponibili');
    expect(waiting).toContain('Data prevista per i referti');
    expect(waiting).not.toContain('Rapporti di prova dei campioni prelevati, allegati');
  });

  test('senza prelievi la relazione non afferma che i referti sono allegati', () => {
    const text = blocks(createInitialChecklistData());
    expect(text).toContain('In assenza di referti non è possibile escludere');
    expect(text).not.toContain('parte integrante');
    expect(text).not.toContain('Referti di laboratorio');
  });

  test('un superamento indicato propone le azioni e, senza azioni, tiene la relazione in bozza', () => {
    const d = { ...pratica('entrambi'), selectedCorrectiveActions: [] };
    const proposals = actionProposals(d, DEFAULT_ALERT_THRESHOLDS);
    for (const [id, key] of [['AC-DIS-03', '8.8:referti'], ['AC-SPEC-01', '8.8pb:referti']]) {
      expect(proposals.get(id)?.some((o) => o.key === key)).toBe(true);
    }
    expect(codes(d)).toContain('COERENZA-SUPERAMENTO-AZIONI');
    expect(reviewFinalReport(d).draftChecks.map((c) => c.code)).toContain('COERENZA-SUPERAMENTO-AZIONI');
    expect(blocks(d)).toContain('Superamento per Legionella riportato nei referti');
    expect(codes({ ...pratica('nessuno'), selectedCorrectiveActions: [] })).not.toContain('COERENZA-SUPERAMENTO-AZIONI');
  });

  test('i controlli non chiedono risultati, LoD o limiti', () => {
    const issues = validateSurveyState(pratica('nessuno'), DEFAULT_ALERT_THRESHOLDS).filter((i) => /8\.8/.test(i.section || ''));
    expect(issues.map((i) => i.code)).toEqual([]);
  });

  test('anche il verbale HTML rimanda ai referti', () => {
    const html = verbale(pratica('nessuno'));
    expect(html).toContain('Punti di Prelievo e Referti');
    expect(html).not.toMatch(/In analisi|IN ATTESA|Prevalenza del Lotto<|In attesa</);
  });
});

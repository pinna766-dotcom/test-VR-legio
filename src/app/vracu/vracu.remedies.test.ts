import { describe, expect, test } from 'vitest';
import { actionProposals, actionsToReview, createSelectedActionFromCatalog, getRecommendedCorrectiveActionIds } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS, NO_SOURCE, VRACU_SCHEMA } from './vracu.constants';
import { reviewFinalReport } from './vracu.final-check';
import { isMitigating, mitigationProposals, reviewFindings } from './vracu.findings';
import { generateStandaloneHtml } from './vracu.html-export';
import { calculatePlantRisk, createDemoChecklistData } from './vracu.logic';
import { buildFinalReport } from './vracu.final-report';
import { MITIGATIONS, REMEDIES, mitigationsFor } from './vracu.remedies';
import type { SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

const ids = new Set(CORRECTIVE_ACTIONS_CATALOG.map((a) => a.id));
const catalog = (id: string) => CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === id)!;
const action = (d: VracuChecklistData, id: string, x: Partial<SelectedCorrectiveAction> = {}) => ({ ...createSelectedActionFromCatalog(catalog(id), d), ...x });
const text = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d, DEFAULT_ALERT_THRESHOLDS));
const html = (d: VracuChecklistData) => {
  const risk = calculatePlantRisk('FR_AF', d.frAnswers, true);
  return generateStandaloneHtml(d, risk, risk, risk, risk, risk, []);
};
/** Pratica definitiva con una sola criticità in più: ramo morto sull'acqua fredda. */
const deadLeg = () => {
  const d = createDemoChecklistData();
  d.frAnswers['FR.AF.2'] = { risposta: 'NO', note: 'Tratto cieco in lavanderia' };
  return d;
};
const KEY = 'fr:FR.AF.2';

describe('Tabelle delle azioni', () => {
  test('ogni domanda delle Sez. 5 e 7 ha un’azione risolutiva del catalogo', () => {
    const codes = [...VRACU_SCHEMA.section7.map((x) => x.cod), ...VRACU_SCHEMA.section5.flatMap((p) => p.factors.map((f) => f.code))];
    for (const code of codes) expect(REMEDIES[code]?.length, code).toBeGreaterThan(0);
    for (const id of Object.values(REMEDIES).flat()) expect(ids.has(id), id).toBe(true);
  });
  test('ogni azione risolutiva dichiara le sue mitiganti e nessuna mitiga se stessa', () => {
    for (const id of Object.values(REMEDIES).flat()) expect(MITIGATIONS[id], id).toBeDefined();
    for (const [id, list] of Object.entries(MITIGATIONS)) {
      expect(ids.has(id), id).toBe(true);
      expect(list).not.toContain(id);
      for (const m of list) expect(ids.has(m), m).toBe(true);
    }
    for (const list of Object.values(REMEDIES)) for (const m of mitigationsFor(list)) expect(list).not.toContain(m);
  });
  test('ogni voce del catalogo cita la fonte o dichiara di non averla, senza promettere l’eliminazione della Legionella', () => {
    for (const a of CORRECTIVE_ACTIONS_CATALOG) {
      expect(a.fonte?.trim(), a.id).toBeTruthy();
      if (a.fonte !== NO_SOURCE) expect(a.fonte, a.id).toMatch(/\d/);
      expect(a.title + a.description, a.id).not.toMatch(/definitiva(mente)? (eliminazione|la Legionella)|elimina(re|zione)? definitiv/i);
    }
  });
});

describe('Misure mitiganti', () => {
  test('proposte ma mai selezionate da sole, e assenti dalla relazione finché non sono approvate', () => {
    const d = deadLeg();
    const { findings } = reviewFindings(d);
    const proposed = mitigationProposals(findings).filter((m) => m.daApprovare.includes(KEY)).map((m) => m.item.id);
    expect(proposed).toEqual(expect.arrayContaining(['AC-TERM-02', 'AC-GEST-07']));
    const recommended = getRecommendedCorrectiveActionIds(d, DEFAULT_ALERT_THRESHOLDS);
    expect(recommended).toContain('AC-AFS-02');
    for (const id of proposed) expect(recommended).not.toContain(id);
    const out = text(d);
    for (const id of proposed) { expect(out).not.toContain(id); expect(out).not.toContain(catalog(id).title); }
    expect(out).not.toMatch(/[Mm]isur[ae] mitigant/);
  });

  test('approvata: compare distinta, ma la relazione resta in bozza', () => {
    const d = deadLeg();
    for (const link of [{}, { gestisce: [KEY] }]) {
      const c = structuredClone(d);
      c.selectedCorrectiveActions!.push(action(c, 'AC-TERM-02', { mitiga: [KEY], ...link }));
      const review = reviewFinalReport(c);
      expect(review.reasons.map((r) => r.id)).toContain('criticita-' + KEY);
      const { findings } = reviewFindings(c);
      expect(isMitigating(c.selectedCorrectiveActions!.at(-1)!, findings)).toBe(true);
      const out = text(c);
      expect(out).toContain('Misure mitiganti approvate dal tecnico · 1');
      expect(out).toContain('AC-TERM-02 (mitigante)');
      expect(out).toMatch(/Manca l’azione correttiva|Copertura parziale/);
      expect(out).toMatch(/Criticità mitigate\\n[^"]*Tratto cieco in lavanderia/);
      expect(out).not.toContain('AC-GEST-07');
      expect(html(c)).toContain('Misura mitigante · ' + catalog('AC-TERM-02').title);
    }
  });

  test('con la risolutiva la relazione è definitiva e la mitigante resta distinta', () => {
    const d = deadLeg();
    d.selectedCorrectiveActions!.push(action(d, 'AC-AFS-02'), action(d, 'AC-TERM-02', { mitiga: [KEY] }));
    expect(reviewFinalReport(d).reasons).toEqual([]);
    expect(text(d)).toContain('Misure mitiganti approvate dal tecnico · 1');
  });

  test('criticità sparita: la mitigante approvata va rivista', () => {
    const d = createDemoChecklistData();
    d.selectedCorrectiveActions!.push(action(d, 'AC-TERM-02', { mitiga: [KEY] }));
    expect(reviewFinalReport(d).reasons.map((r) => r.id)).toEqual(['mitigante-AC-TERM-02']);
  });

  test('pratica salvata: il flussaggio prescritto per le linee poco usate torna in bozza, senza rilievo sparito', () => {
    const d = createDemoChecklistData();
    d.frAnswers['FR.AC.4'] = { risposta: 'NO', note: 'Camere poco usate' };
    d.selectedCorrectiveActions!.push(action(d, 'AC-TERM-02', { origini: actionProposals(d, DEFAULT_ALERT_THRESHOLDS).get('AC-TERM-04') }));
    expect(actionsToReview(d, DEFAULT_ALERT_THRESHOLDS)).toEqual([]);
    expect(reviewFinalReport(d).reasons.map((r) => r.id)).toEqual(['criticita-fr:FR.AC.4']);
  });
});

import { describe, expect, test } from 'vitest';
import { actionProposals, actionsToReview, createSelectedActionFromCatalog, getRecommendedCorrectiveActionIds } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS, NO_SOURCE, VRACU_SCHEMA } from './vracu.constants';
import { reviewFinalReport } from './vracu.final-check';
import { isMitigating, mitigationProposals, reviewFindings } from './vracu.findings';
import { generateStandaloneHtml } from './vracu.html-export';
import { calculatePlantRisk, createDemoChecklistData } from './vracu.logic';
import { buildFinalReport } from './vracu.final-report';
import { MITIGATIONS, REMEDIES, mitigationsFor } from './vracu.remedies';
import { LOW_SEVERITY } from './vracu.severity';
import type { FindingSeverity, SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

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
    expect(out).not.toMatch(/Misure mitiganti|\(mitigante/);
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

});

describe('Gravità', () => {
  const lowUse = (note = 'Bagno del piano terra usato di rado') => {
    const d = createDemoChecklistData();
    d.frAnswers['FR.AC.4'] = { risposta: 'NO', note };
    return d;
  };
  const LOW = 'fr:FR.AC.4';
  const of = (d: VracuChecklistData, key: string) => reviewFindings(d).findings.find((f) => f.key === key)!;
  const choose = (d: VracuChecklistData, key: string, livello: FindingSeverity, motivo: string) => {
    d.gravitaCriticita = { ...d.gravitaCriticita, [key]: { livello, motivo, rilievo: of(d, key).label } };
  };

  test('le misure che bastano sono mitiganti della stessa criticità e mai un campionamento', () => {
    for (const [key, low] of Object.entries(LOW_SEVERITY)) {
      const allowed = mitigationsFor(REMEDIES[key.split(':')[1]]);
      expect(low.bastano.length, key).toBeGreaterThan(0);
      for (const id of low.bastano) { expect(allowed, key).toContain(id); expect(catalog(id).defaultFrequenza, id).toBeTruthy(); expect(id).not.toMatch(/AC-GEST-0[37]/); }
    }
  });

  test('gravità bassa: il flussaggio approvato basta e la relazione dice perché', () => {
    const d = lowUse();
    expect(reviewFinalReport(d).reasons.map((r) => r.id)).toEqual(['criticita-' + LOW]);
    d.selectedCorrectiveActions!.push(action(d, 'AC-TERM-02', { mitiga: [LOW] }));
    expect(reviewFinalReport(d).reasons).toEqual([]);
    const out = text(d);
    expect(out).toMatch(/usato di rado","Bassa","[^"]*ISTISAN 22\/32, pag\. 88\)","AC-TERM-02 \(mitigante, sufficiente/);
    expect(out).toMatch(/Criticità gestite, gravità bassa\\n[^"]*usato di rado[^"]*Frequenza · Settimanale/);
  });

  test('gravità bassa: il solo campionamento non basta', () => {
    const d = lowUse();
    d.selectedCorrectiveActions!.push(action(d, 'AC-GEST-07', { mitiga: [LOW] }));
    expect(reviewFinalReport(d).reasons.map((r) => r.id)).toEqual(['criticita-' + LOW]);
  });

  test('con un superamento per Legionella nessuna criticità resta bassa', () => {
    const d = lowUse();
    d.selectedCorrectiveActions!.push(action(d, 'AC-TERM-02', { mitiga: [LOW] }));
    d.legionellaRows = [{ ...d.legionellaRows[0], id: 'qa', valoreRilevato: '12000', limiteRiferimento: '100' }];
    choose(d, LOW, 'bassa', 'Prova');
    expect(of(d, LOW)).toMatchObject({ gravita: 'media', bastano: [], gestita: false });
    choose(d, '8.8:qa', 'bassa', 'Prova');
    expect(of(d, '8.8:qa')).toMatchObject({ gravita: 'grave', livelli: ['grave'], scelta: false });
  });

  test.each([['fr:FR.AF.1', 'b'], ['s7:A10', 'b'], ['fr:FR.AC.2', 'c'], ['s7:B12', 'c']])('serbatoi e bollitori (%s): media, e l’alternativa vale solo se motivata due volte', (key, lettera) => {
    const code = key.split(':')[1];
    const d = createDemoChecklistData();
    if (key.startsWith('fr:')) d.frAnswers[code] = { risposta: 'NO', note: 'Non eseguita' };
    else d.sez7Answers[code] = { ...d.sez7Answers[code], risposta: 'NO', rilievoStatoDiFatto: 'Non eseguita' };
    const mine = () => reviewFinalReport(d).reasons.map((r) => r.id).filter((id) => id.endsWith(key));
    d.selectedCorrectiveActions!.push(action(d, 'AC-DIS-05', { mitiga: [key] }));
    expect(of(d, key)).toMatchObject({ gravita: 'media', bastano: [], gestita: false });
    expect(of(d, key).criterio).toContain('pag. 58, lett. ' + lettera);
    expect(mine()).toEqual(['criticita-' + key]);

    choose(d, key, 'bassa', 'Accumulo non svuotabile');
    expect(of(d, key)).toMatchObject({ gravita: 'media', scelta: false, gestita: false });
    d.gravitaCriticita![key].equivalenza = 'Residuo misurato ogni giorno sul reintegro';
    expect(of(d, key)).toMatchObject({ gravita: 'bassa', bastano: ['AC-DIS-05'], gestita: true });
    expect(mine()).toEqual([]);
    expect(text(d)).toContain('Residuo misurato ogni giorno sul reintegro');

    // Con depositi nel serbatoio di acqua fredda la pulizia serve comunque.
    d.sez7Answers['A9'] = { ...d.sez7Answers['A9'], risposta: 'NO', rilievoStatoDiFatto: 'Depositi sul fondo' };
    expect(of(d, key).gestita).toBe(lettera === 'c');
  });

  test('un tratto cieco non si può portare a gravità bassa', () => {
    const d = deadLeg();
    choose(d, KEY, 'bassa', 'Prova');
    expect(of(d, KEY)).toMatchObject({ gravita: 'grave', bastano: [], scelta: false });
  });

  test('la scelta del tecnico vale solo con il motivo e finché il rilievo resta lo stesso', () => {
    const d = createDemoChecklistData();
    d.frAnswers['FR.AF.4'] = { risposta: 'NO', note: 'Tratto di 2 m non coibentato' };
    const key = 'fr:FR.AF.4';
    expect(of(d, key).gravita).toBe('media');
    choose(d, key, 'bassa', ' ');
    expect(of(d, key).gravita).toBe('media');
    choose(d, key, 'bassa', 'Temperature misurate regolari');
    expect(of(d, key)).toMatchObject({ gravita: 'bassa', scelta: true, criterio: 'Valutata dal tecnico: Temperature misurate regolari' });
    expect(of(d, key).bastano).toEqual(['AC-DIS-05', 'AC-TERM-02']);
    d.selectedCorrectiveActions!.push(action(d, 'AC-TERM-02', { mitiga: [key] }));
    expect(reviewFinalReport(d).reasons).toEqual([]);
    expect(text(d)).toContain('Valutata dal tecnico: Temperature misurate regolari');
    d.frAnswers['FR.AF.4'].note = 'Tratto di 40 m non coibentato';
    expect(of(d, key)).toMatchObject({ gravita: 'media', scelta: false, gestita: false });
  });

  test('pratica salvata: il flussaggio già prescritto per le linee poco usate resta valido', () => {
    const d = lowUse();
    d.selectedCorrectiveActions!.push(action(d, 'AC-TERM-02', { origini: actionProposals(d, DEFAULT_ALERT_THRESHOLDS).get('AC-TERM-04') }));
    expect(actionsToReview(d, DEFAULT_ALERT_THRESHOLDS)).toEqual([]);
    expect(reviewFinalReport(d).reasons).toEqual([]);
  });
});

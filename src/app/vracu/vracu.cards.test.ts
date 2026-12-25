// @vitest-environment node
import { describe, expect, test } from 'vitest';
import { getRecommendedCorrectiveActionIds, createDemoChecklistData, createEmptyThreeStageNode } from './vracu.logic';
import { createSelectedActionFromCatalog } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG } from './vracu.constants';
import { criticalityCards, mergeCards, mergeSuggestions, renameCard, splitFinding } from './vracu.cards';
import { reviewFinalReport } from './vracu.final-check';
import { buildFinalReport } from './vracu.final-report';
import { reviewFindings } from './vracu.findings';
import { actionFromEvent } from './vracu.prescriptions';
import {
  cardClosureError, createEmptyManagementStore, extractNonConformitiesRegister, registerCards
} from './management/vracu-management.logic';
import type { ThreeStageRiskNode, VracuChecklistData } from './vracu.types';

const TODAY = '2026-12-25';
const action = (d: VracuChecklistData, id: string, patch = {}) => ({ ...createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === id)!, d), ...patch });
const review = (d: VracuChecklistData) => reviewFindings(d);
const cards = (d: VracuChecklistData) => criticalityCards(d, review(d).findings);
const open = (d: VracuChecklistData) => review(d).uncovered.map((f) => f.key);
const register = (d: VracuChecklistData, store = createEmptyManagementStore()) => extractNonConformitiesRegister([d], store);
const demo = () => { const d = createDemoChecklistData(); d.surveyId = 'schede'; return d; };
const node = (patch: Partial<ThreeStageRiskNode>): ThreeStageRiskNode => ({ ...createEmptyThreeStageNode(), isExample: false, nodoId: 'n1', nomeNodo: 'Accumulo', ...patch });

describe('Criticità che prima stavano solo nel registro', () => {
  test('una linea a limitato utilizzo mette in bozza e propone l’intervento', () => {
    const d = demo();
    d.ramiMortiRows = [...d.ramiMortiRows, { ...d.ramiMortiRows[0], id: 'uso', ubicazione: 'Bagno ospiti', condizione: 'limitato_utilizzo' as never }];
    expect(open(d)).toContain('8.5u:uso');
    expect(getRecommendedCorrectiveActionIds(d)).toContain('AC-TERM-04');
    expect(reviewFinalReport(d).draft).toBe(true);
    d.selectedCorrectiveActions!.push(action(d, 'AC-TERM-04'));
    expect(open(d)).not.toContain('8.5u:uso');
  });

  test('una misura inefficace nella matrice è una criticità finché l’intervento non è prescritto', () => {
    const d = demo();
    const n = node({ giudizioEfficaciaMisura: 'INEFFICACE', probabilitaRivalutata: 2, gravitaRivalutata: 3, azioneMiglioramento: 'Spurgo programmato' });
    d.threeStageRiskNodes = [n];
    expect(open(d)).toEqual(['6:n1']);
    d.selectedCorrectiveActions!.push(actionFromEvent(n, 9));
    expect(open(d)).toEqual([]);
  });

  test('un rischio Alto con misura documentata come efficace non è una criticità', () => {
    const d = demo();
    d.threeStageRiskNodes = [node({ giudizioEfficaciaMisura: 'EFFICACE', probabilitaRivalutata: 1, gravitaRivalutata: 5 })];
    expect(open(d)).toEqual([]);
    d.threeStageRiskNodes = [node({ giudizioEfficaciaMisura: 'EFFICACE', probabilitaRivalutata: 5, gravitaRivalutata: 5 })];
    expect(open(d)).toEqual(['6:n1']);
  });
});

describe('Schede', () => {
  const dead = ['8.5:dead-1', 'fr:FR.AC.3', 's7:B11'];
  test('l’app propone l’unione dello stesso ramo e non la applica da sola', () => {
    const d = demo(), before = JSON.stringify(d);
    const list = cards(d), first = mergeSuggestions(d, list).find((m) => m.rilievi.includes('8.5:dead-1'))!;
    expect(first.rilievi).toEqual(dead.slice(0, 2));
    // B11 può riguardare un altro tratto: si propone dopo, con l'avviso.
    const next = mergeCards(d, first.rilievi);
    const second = mergeSuggestions(next, cards(next)).find((m) => m.rilievi.includes('s7:B11'))!;
    expect(second.rilievi).toEqual(expect.arrayContaining(dead));
    expect(second.avviso).toBeTruthy();
    expect(list.filter((c) => c.rilievi.some((f) => dead.includes(f.key)))).toHaveLength(3);
    expect(JSON.stringify(d)).toBe(before);
  });

  test('uniti, i rilievi restano tutti e l’azione è descritta una volta sola', () => {
    const d = mergeCards(demo(), dead, 'Ramo morto ACS');
    const card = cards(d).find((c) => c.rilievi.length === 3)!;
    expect(card.rilievi.map((f) => f.key).sort()).toEqual([...dead].sort());
    expect(card.gravita).toBe('grave');
    const text = JSON.stringify(buildFinalReport(d).blocks).split('"id":"8.4"').at(-1)!;
    for (const id of new Set(card.azioni.map((a) => a.id))) expect(text.split('Evidenza di chiusura · ' + card.azioni.find((a) => a.id === id)!.evidenzaChiusura)).toHaveLength(2);
    expect(text).toMatch(/FR\.AC\.3 \(§ 4\.1\)/);
    expect(text).toMatch(/B11 \(§ 8\.1\)/);
    expect(cards(splitFinding(d, 's7:B11')).filter((c) => c.rilievi.some((f) => dead.includes(f.key)))).toHaveLength(2);
  });

  test('il titolo scelto dal tecnico resta finché il rilievo è lo stesso', () => {
    const base = demo(), card = cards(base).find((c) => c.key === 's7:A2')!;
    const d = renameCard(base, card, 'Schema idraulico da rifare');
    expect(cards(d).find((c) => c.key === 's7:A2')!.titolo).toBe('Schema idraulico da rifare');
    d.sez7Answers['A2'] = { ...d.sez7Answers['A2'], rilievoStatoDiFatto: 'Nessuno schema disponibile' };
    expect(cards(d).find((c) => c.key === 's7:A2')!.titolo).toBe('Nessuno schema disponibile');
  });

  test('una mitigante approvata non chiude una scheda che non è di gravità bassa', () => {
    const d = demo();
    d.sez7Answers['D6'] = { risposta: 'NO', rilievoStatoDiFatto: 'Flussaggi non eseguiti' };
    const before = open(d);
    const f = review(d).findings.find((x) => x.mitiganti.length && x.gravita !== 'bassa')!;
    d.selectedCorrectiveActions = [action(d, f.mitiganti[0], { mitiga: [f.key] })];
    expect(open(d)).toContain(f.key);
    expect(before).toContain('s7:D6');
  });

  test('una domanda senza nota non diventa un titolo che dice il contrario', () => {
    const d = demo();
    d.sez7Answers['F5'] = { risposta: 'NO', rilievoStatoDiFatto: '' };
    expect(cards(d).find((c) => c.key === 's7:F5')!.titolo).toMatch(/^Esito negativo della verifica «/);
  });
});

describe('Registro dell’attuazione', () => {
  test('ha le stesse criticità, la stessa gravità e gli stessi interventi della relazione', () => {
    const d = demo();
    for (const code of Object.keys(d.sez7Answers)) d.sez7Answers[code] = { ...d.sez7Answers[code], risposta: 'NO' };
    for (const code of Object.keys(d.frAnswers)) d.frAnswers[code] = { ...d.frAnswers[code], risposta: 'NO' };
    d.temperatureRows[0] = { ...d.temperatureRows[0], puntoControllo: 'Bagno 1', tempAfs: '27', tempAcs: '41' };
    d.structure.pianoGestione = 'NO';
    const list = cards(d), items = registerCards(register(d));
    expect(new Set(items.map((c) => c.main.cardKey))).toEqual(new Set(list.map((c) => c.key)));
    expect(items).toHaveLength(list.length);
    const label = { grave: 'ALTA', media: 'MEDIA', bassa: 'BASSA' };
    for (const c of list) {
      const item = items.find((x) => x.main.cardKey === c.key)!;
      expect(item.records.every((nc) => nc.severity === label[c.gravita] && nc.cardId === c.id), c.key).toBe(true);
      expect(item.main.interventi.filter((a) => !a.mitigante).map((a) => a.id)).toEqual(c.azioni.map((a) => a.id));
    }
  });

  test('un rilievo corretto esce dal registro, ma non se contiene dati', () => {
    const d = demo(), store = createEmptyManagementStore();
    const nc = register(d).find((x) => x.code === 'SEZ7-A2')!;
    d.sez7Answers['A2'] = { risposta: 'SI', rilievoStatoDiFatto: '' };
    expect(register(d).some((x) => x.code === 'SEZ7-A2')).toBe(false);
    store.nonConformityOverlays[nc.ncKey] = { ncKey: nc.ncKey, status: 'chiusa', updatedAt: '2026-01-01T00:00:00Z' };
    d.sez7Answers['A2'] = { risposta: 'NO', rilievoStatoDiFatto: 'Schema assente' };
    const card = registerCards(register(d, store)).find((c) => c.main.code === 'SEZ7-A2')!;
    expect(card).toMatchObject({ status: 'chiusa', senzaProva: true });
  });

  test('si chiude solo con data, prova ed esito della verifica', () => {
    const ok = { closedAt: '2026-12-20', evidenza: 'Rapporto 12', verifica: 'Misura 52 °C', efficace: true };
    expect(cardClosureError(ok, TODAY)).toBe('');
    for (const bad of [{ closedAt: '' }, { closedAt: '2027-01-01' }, { evidenza: ' ' }, { verifica: '' }, { efficace: null }]) {
      expect(cardClosureError({ ...ok, ...bad }, TODAY), JSON.stringify(bad)).not.toBe('');
    }
  });
});

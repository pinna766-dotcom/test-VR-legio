import { describe, expect, test } from 'vitest';
import { alignToDeclaration, answerHints, applyAnswerHints, applyDeclaredAnswers, declarationConflicts, declaredAnswers, questionText } from './vracu.declared-answers';
import { applySection8AutoRules, createBlankResetChecklistData } from './vracu.logic';
import type { VracuChecklistData } from './vracu.types';

const blank = () => createBlankResetChecklistData();
const cold = (d: VracuChecklistData, serbatoiRaccolta: VracuChecklistData['coldWater']['serbatoiRaccolta']) =>
  applyDeclaredAnswers({ ...d, coldWater: { ...d.coldWater, serbatoiRaccolta } });
const hot = (d: VracuChecklistData, patch: Partial<VracuChecklistData['hotWater']>) => applyDeclaredAnswers({ ...d, hotWater: { ...d.hotWater, ...patch } });

describe('Dati già dichiarati e domande collegate', () => {
  test('senza accumuli AFS le domande collegate diventano N.A. motivate, e solo quelle', () => {
    const d = cold(blank(), 'NO');
    for (const code of ['FR.AF.1', 'FR.AF.6']) expect(d.frAnswers[code]).toMatchObject({ risposta: 'NA', note: expect.stringContaining('Sez. 3.1') });
    for (const code of ['A9', 'A10']) expect(d.sez7Answers[code]).toMatchObject({ risposta: 'NA', rilievoStatoDiFatto: expect.stringContaining('Nessun serbatoio') });
    expect(d.frAnswers['FR.AF.5'].risposta).toBe('NON_VERIFICATO');
    expect(d.sez7Answers['B2']?.risposta).not.toBe('NA');
  });

  test('se la dichiarazione cambia le voci tornano da verificare; una nota del tecnico resta', () => {
    let d = cold(blank(), 'NO');
    d = { ...d, sez7Answers: { ...d.sez7Answers, A9: { risposta: 'NA', rilievoStatoDiFatto: 'Vasca dismessa e scollegata.' } } };
    d = cold(d, 'SI_CEMENTO');
    expect(d.frAnswers['FR.AF.1']).toMatchObject({ risposta: 'NON_VERIFICATO', note: '' });
    expect(d.sez7Answers['A10']).toMatchObject({ risposta: 'NON_VERIFICATO', rilievoStatoDiFatto: '' });
    expect(d.sez7Answers['A9'].rilievoStatoDiFatto).toBe('Vasca dismessa e scollegata.');
  });

  test('non sostituisce una risposta già data: la segnala come contrasto', () => {
    const d0 = blank();
    d0.frAnswers['FR.AF.1'] = { risposta: 'SI', note: 'Verbale 2026' };
    const d = cold(d0, 'NO');
    expect(d.frAnswers['FR.AF.1'].risposta).toBe('SI');
    expect(answerHints(d).get('fr:FR.AF.1')).toMatchObject({ esito: 'NA', contrasto: true });
  });

  test('una scelta diversa del tecnico sulla voce compilata resta anche dopo altre modifiche', () => {
    let d = cold(blank(), 'NO');
    d = { ...d, sez7Answers: { ...d.sez7Answers, A9: { ...d.sez7Answers['A9'], risposta: 'NON_VERIFICATO' } } };
    d = hot(d, { reteRicircoloPresente: 'SI' });
    expect(d.sez7Answers['A9'].risposta).toBe('NON_VERIFICATO');
  });

  test('senza accumuli ACS e senza ricircolo: N.A. in Sez. 5, 7, 8.6 e 9', () => {
    const d = hot(blank(), { bollitoriAccumuloPresenti: 'NO', reteRicircoloPresente: 'NO' });
    for (const code of ['FR.AC.1', 'FR.AC.2', 'FR.AC.7']) expect(d.frAnswers[code].risposta).toBe('NA');
    for (const code of ['B2', 'B3', 'B4', 'B5', 'B7', 'B8', 'B12', 'B13', 'B14']) expect(d.sez7Answers[code].risposta).toBe('NA');
    expect(d.ricircoloNonPresente).toBe(true);
    expect(d.sez9Components['accumuli_acs'].esito).toBe('non_presente');
    // L'assenza del ricircolo resta da valutare sui tratti non ricircolati.
    expect(answerHints(d).get('s7:B11')).toMatchObject({ esito: 'GUIDA' });
    const again = hot(d, { reteRicircoloPresente: 'SI' });
    expect(again.ricircoloNonPresente).toBe(false);
    expect(again.sez7Answers['B7'].risposta).toBe('NON_VERIFICATO');
    expect(again.sez9Components['ricircolo_acs'].esito).toBe('non_verificato');
  });

  test('un «No» a B7 già salvato non cambia da solo: il contrasto si segnala e si allinea con conferma', () => {
    const d0 = blank();
    d0.sez7Answers['B7'] = { risposta: 'NO', rilievoStatoDiFatto: 'Rete di ricircolo ACS assente' };
    const d = hot(d0, { reteRicircoloPresente: 'NO' });
    expect(d.sez7Answers['B7'].risposta).toBe('NO');
    const conflict = declarationConflicts(d).find((c) => c.risposte.some((r) => r.code === 'B7'))!;
    expect(alignToDeclaration(d, conflict).sez7Answers['B7'].risposta).toBe('NA');
  });

  test('la domanda condizionale distingue «fatto», «non fatto» e «non applicabile»', () => {
    const hint = (disinfezioneSemestraleBollitori: 'SI' | 'NO') =>
      answerHints(hot(blank(), { bollitoriAccumuloPresenti: 'SI', disinfezioneSemestraleBollitori })).get('fr:FR.AC.2');
    expect(hint('SI')).toMatchObject({ esito: 'SI' });
    expect(hint('NO')).toMatchObject({ esito: 'GUIDA', note: expect.stringContaining('alternativa') });
  });

  test('una misura che smentisce l’assenza ritira il N.A. e segnala il contrasto', () => {
    let d = hot(blank(), { bollitoriAccumuloPresenti: 'NO' });
    d = { ...d, altreMisureNonPresente: false, altreMisureRows: [{ grandezza: 'Temperatura al fondo dell’accumulo, punto più freddo (°C)', valoreRilevato: '55', puntoNote: 'Bollitore' }] };
    d = applyDeclaredAnswers(applySection8AutoRules(d).updatedData);
    expect(d.frAnswers['FR.AC.7'].risposta).toBe('NO');
    expect(d.sez7Answers['B5'].risposta).toBe('NO');
    expect(answerHints(d).get('s7:B5')?.note).toContain('Dati in contrasto');
  });

  test('un N.A. applicato dal suggerimento segue la dichiarazione', () => {
    const d0 = blank();
    d0.coldWater.serbatoiRaccolta = 'NO';
    const hint = answerHints(d0).get('s7:A9')!;
    let d = applyAnswerHints(d0, [hint]);
    expect(d.sez7Answers['A9'].risposta).toBe('NA');
    d = cold(d, 'SI_MURATURA');
    expect(d.sez7Answers['A9'].risposta).toBe('NON_VERIFICATO');
  });

  test('un fascicolo vuoto non genera risposte; ogni codice usato è una domanda esistente', () => {
    const d = blank();
    expect(applyDeclaredAnswers(d)).toBe(d);
    expect(declaredAnswers(d)).toEqual([]);
    const all = blank();
    Object.assign(all.coldWater, { serbatoiRaccolta: 'NO' });
    Object.assign(all.hotWater, { bollitoriAccumuloPresenti: 'NO', reteRicircoloPresente: 'NO' });
    Object.assign(all.structure, { sistemaDisinfezione: 'NO', localiPrioritari: 'NO', pianoGestione: 'NO', registroIgiene: 'NO', campionamentiEffettuati: 'NO', legionellaCasiSegnalati: 'NO', periodoEsercizio: 'annuale' });
    all.coolingTowers.presente = 'NO';
    all.aeraulic.presente = 'NO';
    all.otherPlantsPresence = { riuniti: 'assente', piscine: 'assente', vasche: 'assente', irrigazione: 'assente', fontane: 'assente' };
    const list = declaredAnswers(all).filter((x) => x.target !== 'sez9');
    expect(list.length).toBeGreaterThan(30);
    for (const x of list) expect(questionText(x.target as 'fr' | 'sez7', x.code), x.code).not.toBe('');
  });
});

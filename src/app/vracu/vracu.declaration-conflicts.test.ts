import { describe, expect, test } from 'vitest';
import { alignToDeclaration, answerHints, applyDeclaredAnswers, declarationConflicts } from './vracu.declared-answers';
import { reviewFinalReport } from './vracu.final-check';
import { createInitialChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { applyQualityFix, qualityFixes, undoQualityFix } from './vracu.quality-fixes';
import type { VracuChecklistData } from './vracu.types';

type Tank = VracuChecklistData['coldWater']['serbatoiRaccolta'];
const blank = () => structuredClone(createInitialChecklistData());
const declare = (d: VracuChecklistData, serbatoiRaccolta: Tank) => applyDeclaredAnswers({ ...d, coldWater: { ...d.coldWater, serbatoiRaccolta } });
const check = (d: VracuChecklistData) => evaluateCrossConsistencyChecks(d).checks.find((c) => c.code === 'COMPONENTE-ASSENTE');
const answered = () => {
  const d = blank();
  d.frAnswers['FR.AF.1'] = { risposta: 'NO', note: 'Pulizia non eseguita' };
  d.sez7Answers['A9'] = { risposta: 'SI', rilievoStatoDiFatto: 'Coperture integre' };
  return d;
};
const point = (puntoControllo: string, tempAfs: string) => {
  const d = blank();
  d.temperatureRows = [{ ...d.temperatureRows[0], id: 'p1', puntoControllo, tempAcs: '', tempAfs, tempoScorrimento: '60' }];
  return d;
};

describe('componente dichiarato assente ma presente altrove', () => {
  test.each(['NO', 'NA'] as const)('serbatoi AFS = %s: indica le voci in conflitto e un tocco le porta a N.A.', (value) => {
    const d = declare(answered(), value);
    const [conflict, ...others] = declarationConflicts(d);
    expect(others).toEqual([]);
    expect(conflict.source.targetId).toBe('field-cw-serbatoi');
    expect(conflict.risposte.map((x) => x.code)).toEqual(['FR.AF.1', 'A9']);
    expect(check(d)?.reviewTargets?.map((t) => t.targetId)).toEqual(['field-cw-serbatoi', 'fr-FR.AF.1', 'sez7-A9']);

    const fixed = alignToDeclaration(d, conflict);
    expect(fixed.frAnswers['FR.AF.1'].risposta).toBe('NA');
    expect(fixed.sez7Answers['A9'].risposta).toBe('NA');
    expect(declarationConflicts(fixed)).toEqual([]);
    expect(check(fixed)).toBeUndefined();
    expect(reviewFinalReport(fixed).reasons.some((r) => r.id === 'cross-componente-assente')).toBe(false);
  });

  test('le risposte sostituite restano nello storico e si ripropongono se il serbatoio c’è', () => {
    const d = declare(answered(), 'NO');
    const back = declare(alignToDeclaration(d, declarationConflicts(d)[0]), 'SI_MURATURA');
    expect(back.frAnswers['FR.AF.1'].risposta).toBe('NON_VERIFICATO');
    expect(answerHints(back).get('fr:FR.AF.1')).toMatchObject({ esito: 'NO', testo: 'Pulizia non eseguita' });
  });

  test('la verifica finale propone la stessa correzione, annullabile', () => {
    const d = declare(answered(), 'NO');
    const fix = qualityFixes(d).find((f) => f.code === 'COMPONENTE-ASSENTE')!;
    const fixed = applyQualityFix(d, fix);
    expect(check(fixed)).toBeUndefined();
    expect(undoQualityFix(fixed, fix).sez7Answers['A9']).toEqual(d.sez7Answers['A9']);
  });

  test.each([['Bollitore centrale', '15'], ['Serbatoio AFS', 'N.A.'], ['Serbatoio AFS', 'assente'], ['Serbatoio AFS', '-'], ['Lavabo', '15']])(
    'nessun falso contrasto: %s con AFS «%s»', (name, value) => {
      for (const answer of ['NO', 'NA'] as const) {
        const d = declare(point(name, value), answer);
        expect(declarationConflicts(d)).toEqual([]);
        expect(d.frAnswers['FR.AF.6'].risposta).toBe('NA');
        expect(check(d)).toBeUndefined();
      }
    });

  test('una misura vera su un serbatoio AFS resta un contrasto e dice dove si trova', () => {
    const d = declare(point('Serbatoio AFS interrato', '15'), 'NO');
    const [conflict] = declarationConflicts(d);
    expect(conflict.risposte).toEqual([]);
    expect(conflict.misure).toEqual([{ sectionId: 'sec-8', targetId: 'cross-temp-afs-p1', label: '8.1 · Serbatoio AFS interrato · 15 °C' }]);
    expect(check(d)).toMatchObject({ blocking: true, message: expect.stringContaining('Serbatoio AFS interrato · 15 °C') });
    expect(qualityFixes(d).some((f) => f.code === 'COMPONENTE-ASSENTE')).toBe(false);
  });

  test('vale anche per bollitori, ricircolo e disinfezione', () => {
    const d = blank();
    d.hotWater.bollitoriAccumuloPresenti = 'NO';
    d.hotWater.reteRicircoloPresente = 'NA';
    d.structure.sistemaDisinfezione = 'NO';
    for (const code of ['B2', 'B8', 'C7']) d.sez7Answers[code] = { risposta: 'NO', rilievoStatoDiFatto: 'x' };
    expect(declarationConflicts(d).map((x) => x.source.targetId)).toEqual(['field-hw-bollitori', 'field-hw-ricircolo', 'field-structure-disinfezione']);
  });
});

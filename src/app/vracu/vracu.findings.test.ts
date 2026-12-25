import { describe, expect, test } from 'vitest';
import { createSelectedActionFromCatalog, rejectActionProposal } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, VRACU_SCHEMA } from './vracu.constants';
import { reviewFinalReport } from './vracu.final-check';
import { reviewFindings } from './vracu.findings';
import { createDemoChecklistData, createInitialChecklistData } from './vracu.logic';
import { chooseSamplingHistory } from './vracu.sampling-history';
import type { SelectedCorrectiveAction, VracuChecklistData } from './vracu.types';

const action = (d: VracuChecklistData, id: string) => createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === id)!, d);
const custom = (...gestisce: string[]): SelectedCorrectiveAction => ({
  id: 'AC-CUST-1', category: 'custom', isCustom: true, title: 'Misura provvisoria', description: 'Uso sospeso', priorita: 'Media', responsabile: 'GIDI',
  scadenza: 'Entro 90 giorni', evidenzaChiusura: 'Verbale', ...(gestisce.length ? { gestisce } : {})
});
const add = (d: VracuChecklistData, ...actions: SelectedCorrectiveAction[]) => { d.selectedCorrectiveActions = [...d.selectedCorrectiveActions!, ...actions]; };
const reasons = (d: VracuChecklistData) => reviewFinalReport(d).reasons.map((r) => r.id);
const open = (d: VracuChecklistData) => reviewFindings(d).uncovered.map((f) => f.key);
/** La demo è definitiva: ogni voce trovata dipende dalla modifica fatta nel test. */
const demo = () => createDemoChecklistData();
const withSample = (value: string) => {
  const d = demo();
  d.legionellaRows = [{ ...d.legionellaRows[0], id: 'qa', puntoPrelievo: 'Doccia', valoreRilevato: value, limiteRiferimento: '100' }];
  return d;
};

describe('Una criticità senza azione correttiva tiene la relazione in bozza', () => {
  test('la pratica dimostrativa è definitiva', () => {
    expect(open(demo())).toEqual([]);
    expect(reasons(demo())).toEqual([]);
  });

  test('superamento registrato: né il rifiuto, né un’azione estranea, né le sole misure mitiganti bastano', () => {
    let d = withSample('12000');
    expect(open(d)).toEqual(['8.8:qa']);
    for (const id of ['AC-DIS-04', 'AC-GEST-03', 'AC-TERM-03']) d = rejectActionProposal(d, id);
    expect(reasons(d)).toContain('criticita-8.8:qa');
    add(d, action(d, 'AC-GEST-02'), action(d, 'AC-GEST-03'), action(d, 'AC-TERM-03'), action(d, 'AC-DIS-03'), custom());
    expect(reasons(d)).toContain('criticita-8.8:qa');
    const disinfected = structuredClone(d);
    add(disinfected, action(d, 'AC-DIS-04'));
    expect(open(disinfected)).toEqual([]);
    add(d, { ...custom('8.8:qa'), id: 'AC-CUST-2' });
    expect(open(d)).toEqual([]);
  });

  test('ogni risposta «No» è una criticità e si può sempre chiudere con un’azione collegata', () => {
    for (const [prefix, codes] of [['s7:', VRACU_SCHEMA.section7.map((x) => x.cod)], ['fr:', ['FR_AF', 'FR_AC'].flatMap((id) => VRACU_SCHEMA.section5.find((p) => p.id === id)!.factors.map((f) => f.code))]] as const) {
      for (const code of codes) {
        const d = createInitialChecklistData();
        if (prefix === 's7:') d.sez7Answers[code] = { ...d.sez7Answers[code], risposta: 'NO', rilievoStatoDiFatto: '' };
        else d.frAnswers[code] = { risposta: 'NO', note: '' };
        const keys = open(d);
        expect(keys, code).toContain(prefix + code);
        d.selectedCorrectiveActions = [custom(...keys)];
        expect(open(d), code).toEqual([]);
      }
    }
  });

  test('una prescrizione confermata nel registro delle non conformità copre il suo rilievo', () => {
    const d = withSample('2500');
    d.reportCorrectiveActions = [...d.selectedCorrectiveActions!, {
      ...custom(), id: 'NC-LEG-qa',
      findingRefs: [{ key: 's::ANALITICA_LEGIONELLA::leg-qa', code: 'LEG-qa', source: 'Analitica', title: '', responsible: '', deadline: '' }]
    }];
    expect(open(d)).toEqual([]);
  });

  test('i fattori di un impianto assente non sono criticità', () => {
    const d = createInitialChecklistData();
    d.frAnswers['FR.TC.1'] = { risposta: 'NO', note: '' };
    d.coolingTowers.presente = 'NO';
    expect(open(d)).not.toContain('fr:FR.TC.1');
  });

  test('una segnalazione senza rilievi propri è una criticità', () => {
    const d = createInitialChecklistData();
    d.coldWater.epocaCostruzioneEdificio = 'ante_1970';
    expect(open(d).filter((k) => k.startsWith('seg:'))).toHaveLength(1);
    d.selectedCorrectiveActions = [action(d, 'AC-GEST-03')];
    expect(open(d).filter((k) => k.startsWith('seg:'))).toHaveLength(1);
    const [point] = reviewFindings(d).uncovered.filter((f) => f.key.startsWith('seg:'));
    d.selectedCorrectiveActions = [action(d, point.proposte[0])];
    expect(open(d).filter((k) => k.startsWith('seg:'))).toEqual([]);
  });
});

describe('Superamenti nei referti allegati', () => {
  const answered = (value?: 'SI' | 'NO') => {
    const d = demo();
    delete d.structure.superamentiReferti;
    if (value) d.structure.superamentiReferti = value;
    d.legionellaRows = [];
    d.leadRows = [];
    return d;
  };
  test('senza risposta resta in bozza, con No è definitiva, con Sì serve un’azione', () => {
    const d = answered();
    expect(reviewFinalReport(d).reasons.map((r) => r.targetId)).toEqual(['field-structure-superamenti']);
    expect(reasons(answered('NO'))).toEqual([]);
    const yes = answered('SI');
    expect(reasons(yes)).toEqual(['criticita-2:superamento-referti']);
    add(yes, action(yes, 'AC-DIS-04'));
    expect(reasons(yes)).toEqual([]);
  });
  test('la risposta decade se cambia lo stato dei referti', () => {
    const d = answered('SI');
    d.structure.superamentiRefertiNota = 'Doccia 12';
    const next = chooseSamplingHistory(d, 'non_disponibili');
    expect(next.structure.superamentiReferti).toBeUndefined();
    expect(next.structure.superamentiRefertiNota).toBeUndefined();
    expect(open(next)).not.toContain('2:superamento-referti');
  });
});

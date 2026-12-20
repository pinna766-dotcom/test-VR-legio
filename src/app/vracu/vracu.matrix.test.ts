import { expect, test } from 'vitest';
import { classifyIstisanMatrixCell } from './vracu.logic';

/**
 * Matrice P × G usata dall'app (ISTISAN_TABLE_6_MATRIX), cella per cella.
 *
 * DA VERIFICARE con la Tabella 6 del Rapporto ISTISAN 22/32: la matrice non segue
 * lo schema P × G classico (prodotto < 6 basso, 6–9 medio, 10–15 alto, > 15 molto alto)
 * ed è asimmetrica, per esempio P5×G1 = MEDIO ma P1×G5 = ALTO.
 * Questo test non dice che i valori sono giusti: impedisce che cambino senza volerlo.
 * Quando la tabella sarà confrontata con la fonte, aggiornare qui e annotare l'esito.
 */
const B = 'BASSO';
const M = 'MEDIO';
const A = 'ALTO';
const E = 'ELEVATO';

// Righe: probabilità P da 5 a 1. Colonne: gravità G da 1 a 5.
const EXPECTED: Record<number, readonly string[]> = {
  5: [M, A, A, E, E],
  4: [M, M, A, A, E],
  3: [B, M, M, A, E],
  2: [B, B, M, A, A],
  1: [B, B, B, M, A]
};

test('matrice P × G: le 25 celle restano quelle approvate', () => {
  for (const p of [5, 4, 3, 2, 1]) {
    for (const g of [1, 2, 3, 4, 5]) {
      expect(classifyIstisanMatrixCell(p, g), `P${p} × G${g}`).toBe(EXPECTED[p][g - 1]);
    }
  }
});

test('matrice P × G: valori mancanti o fuori scala danno valutazione incompleta', () => {
  expect(classifyIstisanMatrixCell(null, 3)).toBe('INCOMPLETO');
  expect(classifyIstisanMatrixCell(3, undefined)).toBe('INCOMPLETO');
  expect(classifyIstisanMatrixCell(0, 3)).toBe('INCOMPLETO');
  expect(classifyIstisanMatrixCell(3, 6)).toBe('INCOMPLETO');
  expect(classifyIstisanMatrixCell(Number.NaN, 3)).toBe('INCOMPLETO');
});

test('matrice P × G: il rischio non diminuisce quando cresce P o G', () => {
  const rank: Record<string, number> = { BASSO: 1, MEDIO: 2, ALTO: 3, ELEVATO: 4 };
  for (let p = 1; p <= 5; p++) {
    for (let g = 1; g <= 5; g++) {
      const here = rank[classifyIstisanMatrixCell(p, g)];
      if (p < 5) expect(rank[classifyIstisanMatrixCell(p + 1, g)]).toBeGreaterThanOrEqual(here);
      if (g < 5) expect(rank[classifyIstisanMatrixCell(p, g + 1)]).toBeGreaterThanOrEqual(here);
    }
  }
});

import { expect, test } from 'vitest';
import { createDemoChecklistData } from './vracu.logic';
import { buildFinalReport } from './vracu.final-report';
import { dm174Abrogated, materialsLabel } from './vracu.norme';

/** Fissa i riferimenti normativi del capitolo 11: se cambiano, il test lo segnala. */
function chapter11(date: string, disinfection: boolean): string {
  const data = createDemoChecklistData();
  data.general.dataSopralluogo = date;
  data.structure.sistemaDisinfezione = disinfection ? 'SI' : 'NO';
  if (data.structure.remfa) data.structure.remfa.tipoBiocida = disinfection ? 'PT5' : 'NESSUNO';
  const text = JSON.stringify(buildFinalReport(data).blocks);
  const start = text.indexOf('"kind":"heading","id":"11"');
  const end = text.indexOf('"kind":"heading","id":"12"');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return text.slice(start, end);
}

test('il capitolo 11 cita i riferimenti di base', () => {
  const ch = chapter11('2026-12-01', false);
  for (const ref of ['D.Lgs. 18/2023, modificato dal D.Lgs. 102/2025', 'L’art. 9 e l’Allegato VIII',
    'Allegato I, Parte D', 'inferiore a 1.000 UFC/L', 'D.Lgs. 81/2008, Titolo X', 'Accordo Stato-Regioni del 7 maggio 2015',
    'Rapporti ISTISAN 22/32', 'UNI EN ISO 11731'])
    expect(ch).toContain(ref);
  expect(ch).not.toContain('Regolamento (UE) 528/2012');
});

test('biocidi e ReMaF compaiono solo con un trattamento', () => {
  const ch = chapter11('2026-12-01', true);
  expect(ch).toContain('Regolamento (UE) 528/2012');
  expect(ch).toContain('art. 11 e Allegato IX');
});

test('il riferimento ai materiali dipende dalla data del sopralluogo', () => {
  expect(dm174Abrogated('2026-12-30')).toBe(false);
  expect(dm174Abrogated('2026-12-31')).toBe(true);
  expect(dm174Abrogated('')).toBe(false);
  expect(materialsLabel('2027-01-15')).toContain('art. 10');
  expect(chapter11('2026-12-01', false)).toContain('D.M. 174/2004 (abrogato dal 31/12/2026');
  const after = chapter11('2027-01-15', false);
  expect(after).toContain('Regolamenti delegati (UE) 2024/367–371');
  expect(after).not.toContain('D.M. 174/2004 (abrogato');
});

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { createBlankResetChecklistData } from './vracu.logic';
import { samplingSummary, writeSampling } from './vracu.pdf-sampling';
import type { PdfWriter } from './vracu.pdf-writer';
import type { VracuChecklistData } from './vracu.types';

function capture(d: VracuChecklistData, thresholds = DEFAULT_ALERT_THRESHOLDS) {
  const chapters: number[] = [];
  const text: string[] = [];
  const rows: string[][] = [];
  const add = (value: string) => text.push(value);
  const w: PdfWriter = {
    chapter(n, title) { chapters.push(n); add(title); },
    section(num, title) { add(num + ' ' + title); },
    label: add, note: add, paragraph: add,
    bullets(items) { text.push(...items); },
    table(headers, values, widths) {
      if (widths) assert.equal(headers.length, widths.length);
      for (const row of values) assert.equal(headers.length, row.length);
      rows.push(...values);
    },
    ensure() { return; }
  };
  writeSampling(w, d, thresholds);
  return { chapters, text: text.join('\n'), rows, intro: samplingSummary(d) };
}

test('PDF · i punti vuoti e pianificati non sono campioni analizzati', () => {
  const d = createBlankResetChecklistData();
  const empty = capture(d);
  assert.deepEqual(empty.chapters, [6, 7]);
  assert.match(empty.intro, /non sono disponibili risultati/);
  assert.equal(empty.rows.length, 0);
  d.legionellaRows[0].puntoPrelievo = 'Doccia A';
  d.legionellaRows[0].esitoConformita = 'conforme';
  d.legionellaHeader.rapportiAttesiEntro = '2030-07-14';
  d.reportTextOverrides = { report: { 'sez88.notaCampionamento': 'Nota A\nNota B' } };
  const pending = capture(d);
  assert.match(pending.text, /Termine atteso per i rapporti di prova · 14\/07\/2030/);
  assert.match(pending.text, /Nota A\nNota B/);
  assert.match(pending.text, /Allegato 2/);
  assert.doesNotMatch(pending.rows.flat().join(' '), /conforme/i);
});

test('PDF · il piombo è valutato per data del campione anche con limite ed esito memorizzati obsoleti', () => {
  const d = createBlankResetChecklistData();
  d.general.dataSopralluogo = '';
  d.leadRows = ['2036-01-10', '2036-01-20', ''].map((dataPrelievo, i) => ({
    ...d.leadRows![i], dataPrelievo, puntoPrelievo: 'Punto ' + i, valoreRilevatoUgL: '7',
    limiteUgL: '10 µg/L', esitoConformita: 'conforme', noteAzioni: 'Verificare il materiale'
  }));
  const { rows } = capture(d);
  assert.deepEqual(rows.map(r => r[4]), ['≤ 10 µg/L\nconforme', '≤ 5 µg/L\nsuperamento', 'Limite da verificare\nverifica manuale']);
  assert.ok(rows.every(r => r[5] === 'Verificare il materiale'));
});

test('PDF · distingue i circuiti, i valori censurati e le soglie interne', () => {
  const d = createBlankResetChecklistData();
  d.structure.legionellaCasiSegnalati = 'NO';
  d.structure.tabellaRiferimento = 'TABELLA_6';
  d.otherPlantsPresence.vasche = 'presente';
  Object.assign(d.legionellaRows[0], {
    puntoPrelievo: 'Lavabo', valoreRilevato: '< LoQ', metodoLoQUfcL: 80, impiantoAssociato: 'IMPIANTO_IDRICO'
  });
  Object.assign(d.legionellaRows[1], {
    puntoPrelievo: 'Vasca', valoreRilevato: '2500', impiantoAssociato: 'VASCA_IDROMASSAGGIO'
  });
  Object.assign(d.temperatureRows[0], { puntoControllo: 'Lavabo', tempAcs: '52,1', tempAfs: '19' });
  const result = capture(d, { ...DEFAULT_ALERT_THRESHOLDS, acsErogazioneMinC: 53 });
  assert.match(result.text, /Tabella 6/);
  assert.match(result.text, /Tabella 8/);
  assert.match(result.text, /sospensione immediata/i);
  assert.match(result.text, /soglia interna di 53 °C/);
  assert.match(result.rows[0][4], /< LoQ\nLoQ 80/);
  assert.match(result.rows[0][5], /conforme/);
  assert.match(result.rows[1][5], /superamento/);
  assert.match(result.rows[2][1], /Fuori soglia/);
});

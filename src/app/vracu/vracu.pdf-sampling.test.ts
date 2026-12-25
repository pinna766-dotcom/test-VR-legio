import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { createBlankResetChecklistData } from './vracu.logic';
import { included } from './vracu.sections';
import { samplingSummary, writeSampling } from './vracu.pdf-sampling';
import type { PdfWriter } from './vracu.pdf-writer';
import type { VracuChecklistData } from './vracu.types';

function capture(d: VracuChecklistData, thresholds = DEFAULT_ALERT_THRESHOLDS) {
  const chapters: number[] = [];
  const text: string[] = [];
  const rows: string[][] = [];
  let visible = true;
  const add = (value: string) => { if (visible) text.push(value); };
  const w: PdfWriter = {
    include: id => included(d.pdfExcluded, id),
    chapter(n, title) { visible = included(d.pdfExcluded, String(n)); if (visible) chapters.push(n); add(title); },
    section(num, title) { visible = included(d.pdfExcluded, num); add(num + ' ' + title); },
    label: add, note: add, paragraph: add,
    bullets(items) { items.forEach(add); },
    table(headers, values, widths) {
      if (widths) assert.equal(headers.length, widths.length);
      for (const row of values) assert.equal(headers.length, row.length);
      if (visible) rows.push(...values);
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
  // Solo la tabella di intervento delle Linee guida: nessuna riga di campioni.
  assert.deepEqual(empty.rows.map(r => r.length), [2, 2, 2, 2]);
  d.legionellaRows[0].puntoPrelievo = 'Doccia A';
  d.legionellaRows[0].esitoConformita = 'conforme';
  d.legionellaHeader.rapportiAttesiEntro = '2030-07-14';
  d.reportTextOverrides = { report: { 'sez88.notaCampionamento': 'Nota A\nNota B' } };
  const pending = capture(d);
  assert.match(pending.text, /Data prevista per i referti del laboratorio · 14\/07\/2030/);
  assert.match(pending.text, /Nota A\nNota B/);
  assert.doesNotMatch(pending.text, /Allegato 2|saranno allegati|rapporti di prova/i);
  assert.match(pending.intro, /non sono disponibili risultati/);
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

test('Referti separati solo in presenza di evidenze di prelievo, consegna o risultato', () => {
  const d = createBlankResetChecklistData();
  const notice = /referti del laboratorio .*saranno allegati separatamente.*tecnico/i;
  d.structure.campionamentiEffettuati = 'SI';
  d.legionellaHeader.laboratorio = 'Laboratorio Alfa';
  d.leadRows![0].puntoPrelievo = 'Punto da verificare';
  d.leadRows![0].noteAzioni = 'Campionamento programmato';
  d.legionellaRows[0].valoreRilevato = 'in attesa';
  assert.doesNotMatch(capture(d).text, notice);
  d.leadRows![0].dataPrelievo = '2026-03-19';
  assert.match(capture(d).text, notice);
  d.pdfExcluded = ['6.1.piombo'];
  assert.doesNotMatch(capture(d).text, notice);
  d.legionellaHeader.dataConsegna = '2026-03-20';
  assert.match(capture(d).text, notice);
  d.legionellaHeader.dataConsegna = '';
  d.legionellaRows[0].valoreRilevato = '0';
  const zero = capture(d);
  assert.match(zero.text, notice);
  assert.doesNotMatch(zero.text, /Allegato 2/);
  d.pdfExcluded = ['6.1'];
  assert.doesNotMatch(capture(d).text, notice);
});

test('Le sintesi e i rimandi si limitano ai capitoli e ai gruppi visibili', () => {
  const d = createBlankResetChecklistData();
  d.pdfExcluded = ['8.2'];
  assert.doesNotMatch(capture(d).text, /capitolo 8|§ 8\.2/);
  d.structure.tabellaRiferimento = 'TABELLA_6';
  d.structure.legionellaCasiSegnalati = 'NO';
  d.otherPlantsPresence.vasche = 'presente';
  Object.assign(d.legionellaRows[0], { puntoPrelievo: 'Punto visibile', valoreRilevato: '0', impiantoAssociato: 'IMPIANTO_IDRICO' });
  Object.assign(d.legionellaRows[1], { puntoPrelievo: 'Punto escluso', valoreRilevato: '2500', impiantoAssociato: 'VASCA_IDROMASSAGGIO' });
  assert.match(capture(d).intro, /2 risultati valutabili/);
  d.pdfExcluded = ['6.1.TABELLA_8', '7.TABELLA_8'];
  const one = capture(d);
  assert.match(one.intro, /un risultato valutabile/);
  assert.match(one.text, /una registrazione/);
  assert.doesNotMatch(one.text + one.rows.flat().join(' '), /Punto escluso|sospensione immediata|Tabella 8/);
  d.pdfExcluded = ['7.TABELLA_8'];
  assert.doesNotMatch(capture(d).text + capture(d).intro, /capitolo 7/);
  d.pdfExcluded = ['7'];
  assert.doesNotMatch(capture(d).text + capture(d).intro, /capitolo 7/);
  d.pdfExcluded = ['6.1.TABELLA_8', '6.1.TABELLA_6'];
  assert.equal(capture(d).intro, '');
  d.pdfExcluded = ['6'];
  assert.equal(capture(d).intro, '');
});

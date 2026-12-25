import { buildFinalReport } from './vracu.final-report';
import { test, expect } from 'vitest';
import { createDemoChecklistData, createInitialChecklistData } from './vracu.logic';
import { pdfOutline } from './vracu.pdf';
import { included, PDF_TITLES, toggleReportItem } from './vracu.sections';

test('La lista PDF deriva dal documento e aggiunge le tabelle dei dati presenti', () => {
  const d = createDemoChecklistData();
  d.photos = [{ id: '1', timestamp: '', componentLabel: '', sectionRef: '', caption: '', dataUrl: '' }];
  const ids = pdfOutline(d).map(s => s.id);
  for (const id of [...Object.keys(PDF_TITLES), '14.firme', '14.1', '14.3', '14.4',
    '6.1.piombo', '6.2.flows', '8.1.terminali', '8.2.istisan']) expect(ids).toContain(id);
  expect(new Set(ids).size).toBe(ids.length);
  const empty = pdfOutline(createInitialChecklistData()).map(s => s.id);
  expect(empty).not.toContain('14.4');
  expect(empty).not.toContain('6.1.piombo');
  for (const id of Object.keys(PDF_TITLES)) expect(empty).toContain(id);
});

test('Riattivare una singola tabella recupera i genitori senza includere le sezioni vicine', () => {
  const items = pdfOutline(createDemoChecklistData());
  const next = toggleReportItem(items, ['6'], '6.2.flows');
  for (const id of ['6', '6.2', '6.2.flows']) expect(included(next, id)).toBe(true);
  for (const id of ['6.1', '6.2.filters', '6.3']) expect(included(next, id)).toBe(false);
  expect(toggleReportItem(items, [], '2.1')).toEqual(['2.1']);
});

test('Indice comune senza capitoli vuoti e ripristino di un singolo impianto', () => {
  const d = createDemoChecklistData();
  const items = pdfOutline(d);
  const ids = items.map(s => s.id);
  d.pdfExcluded = toggleReportItem(items, ids, '5.1');
  expect(buildFinalReport(d).contents.map(h => h.id)).toEqual(['5', '5.1']);
  d.pdfExcluded = toggleReportItem(items, d.pdfExcluded, '5.1');
  expect(buildFinalReport(d).contents).toHaveLength(0);
  expect(included(['1'], '10')).toBe(true);
});

test('Le scelte precedenti a 11 capitoli non alterano il nuovo documento condiviso', () => {
  const d = createDemoChecklistData();
  d.wordExcluded = ['1', '3', '6'];
  const all = buildFinalReport(d);
  expect(all.contents.filter(h => !h.sub && !h.annex)).toHaveLength(14);
  d.pdfExcluded = ['2.1', '6.2.flows', '8', '14.firme', '14.2'];
  const report = buildFinalReport(d);
  expect(report.contents.some(h => /^(2\.1|8|14\.2)(\.|$)/.test(h.id))).toBe(false);
  expect(report.blocks.some(b => b.kind === 'signatures')).toBe(false);
  expect(report.blocks.some(b => b.kind === 'table' && b.headers.includes('Portata singola (L/min)'))).toBe(false);
  expect(pdfOutline(d)).toEqual(pdfOutline({ ...d, pdfExcluded: [] }));
});

test('La relazione distingue i dati non disponibili dalle assenze e conserva le dichiarazioni del tecnico', () => {
  const blank = createInitialChecklistData();
  const report = buildFinalReport(blank);
  expect(report.draft).toBe(true);
  const text = report.blocks.flatMap(b => 'text' in b ? [b.text] : []).join(' ');
  expect(text).toContain('non è possibile escludere la presenza di Legionella');
  expect(text).toContain('Non costituisce un’attestazione di conformità');
  const custom = 'Valutazione del tecnico — documento da acquisire.';
  blank.reportTextOverrides = { report: { 'final.1': custom } };
  expect(buildFinalReport(blank).blocks.some(b => b.kind === 'editorial' && b.text === custom)).toBe(true);
});

test('Le selezioni salvate senza il padre non lasciano titoli vuoti e si possono ripristinare', () => {
  const d = createDemoChecklistData();
  const items = pdfOutline(d);
  for (const id of ['5', '6', '6.2', '8', '8.1']) {
    const children = items.filter(item => item.parent === id).map(item => item.id);
    expect(children.length).toBeGreaterThan(0);
    d.pdfExcluded = children;
    expect(buildFinalReport(d).contents.map(item => item.id)).not.toContain(id);
    expect(pdfOutline(d)).toEqual(items);
    d.pdfExcluded = toggleReportItem(items, children, id);
    expect(buildFinalReport(d).contents.map(item => item.id)).toContain(id);
    expect(children.every(child => included(d.pdfExcluded, child))).toBe(true);
  }
  d.pdfExcluded = ['6.1', '6.3', ...items.filter(i => i.parent === '6.2').map(i => i.id)];
  expect(buildFinalReport(d).contents.some(h => /^6(\.|$)/.test(h.id))).toBe(false);
});

test('Gli allegati mantengono le scelte precedenti e ignorano il vecchio prospetto dei referti', () => {
  const d = createDemoChecklistData();
  d.pdfExcluded = ['14.2'];
  d.photos = [{ id: 'a', componentLabel: '', sectionRef: '', caption: '', dataUrl: '', timestamp: '' }];
  d.reportTextOverrides = { report: { 'final.14.2': 'Vecchio prospetto' }, word: { 'cap7.rapportiProvaAllegati': 'Vecchio prospetto' } };
  const full = buildFinalReport(d);
  expect(full.contents.filter(h => h.annex).map(h => h.text)).toEqual([
    'Allegato 1 · Registro di autocontrollo', 'Allegato 2 · Matrice di congruenza', 'Allegato 3 · Documentazione fotografica'
  ]);
  expect(full.notices.join(' ')).not.toContain('Estratto');
  expect(JSON.stringify(full)).not.toMatch(/Vecchio prospetto|Rapporti di prova da allegare|N\. rapporto/);
  expect(pdfOutline(d).map(s => s.id)).not.toContain('14.2');
  d.pdfExcluded = ['14.3'];
  expect(buildFinalReport(d).contents.filter(h => h.annex).map(h => h.id)).toEqual(['14.1', '14.4']);
});

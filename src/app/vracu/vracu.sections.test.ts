import { buildFinalReport } from './vracu.final-report';
import { test, expect } from 'vitest';
import { createDemoChecklistData, createInitialChecklistData } from './vracu.logic';
import { pdfOutline } from './vracu.pdf';
import { included, PDF_TITLES, toggleReportItem } from './vracu.sections';

test('La lista PDF deriva dal documento e aggiunge le tabelle dei dati presenti', () => {
  const d = createDemoChecklistData();
  d.photos = [{ id: '1', timestamp: '', componentLabel: '', sectionRef: '', caption: '', dataUrl: '' }];
  const ids = pdfOutline(d).map(s => s.id);
  for (const id of [...Object.keys(PDF_TITLES), '14.firme', '14.1', '14.2', '14.3', '14.4',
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
  expect(report.blocks.some(b => b.kind === 'table' && b.headers.includes('Portata singola'))).toBe(false);
  expect(pdfOutline(d)).toEqual(pdfOutline({ ...d, pdfExcluded: [] }));
});

test('La relazione distingue i dati non disponibili dalle assenze e conserva le dichiarazioni del tecnico', () => {
  const blank = createInitialChecklistData();
  const report = buildFinalReport(blank);
  expect(report.draft).toBe(true);
  const text = report.blocks.flatMap(b => 'text' in b ? [b.text] : []).join(' ');
  expect(text).toContain('non è possibile escludere la presenza del batterio');
  expect(text).toContain('Non costituisce un’attestazione di conformità');
  const custom = 'Valutazione del tecnico — documento da acquisire.';
  blank.reportTextOverrides = { report: { 'final.1': custom } };
  expect(buildFinalReport(blank).blocks.some(b => b.kind === 'editorial' && b.text === custom)).toBe(true);
});

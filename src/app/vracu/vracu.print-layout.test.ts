// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { generateVracuWordDoc } from './vracu.docx';
import { buildFinalReport } from './vracu.final-report';
import { createDemoChecklistData } from './vracu.logic';
import { generateVracuPdf } from './vracu.pdf';
import { layoutReport } from './vracu.print-layout';
import { bodyBottom, bodyWidth, sheet, type PrintPage } from './vracu.print-model';
import { PDF_TITLES } from './vracu.sections';

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync('public' + url)));
});
afterEach(() => { vi.unstubAllGlobals(); });

function checkPages(pages: PrintPage[]) {
  expect(pages[0].kind).toBe('cover');
  expect(pages.findIndex(page => page.kind === 'index')).toBeGreaterThan(0);
  const contents = [];
  const headings = [];
  for (const [index, page] of pages.entries()) {
    expect(page.number).toBe(index + 1);
    expect(page.pagination).toBe('Pagina ' + (index + 1) + ' di ' + pages.length);
    expect(page.items.length).toBeGreaterThan(0);
    let cursor = sheet.top;
    for (const item of page.items) {
      expect(item.y).toBeGreaterThanOrEqual(cursor - 0.01);
      cursor = item.y + (item.kind === 'rule' ? 0 : item.height);
      expect(cursor).toBeLessThanOrEqual(bodyBottom + 0.01);
      if (item.kind === 'text') {
        if (item.heading) headings.push([item.heading.id, item.heading.text, page.number]);
        if (item.toc) contents.push([item.toc.id, item.toc.text, Number(item.right)]);
      }
      if (item.kind === 'table') {
        expect(item.columns.reduce((sum, width) => sum + width, 0)).toBeCloseTo(bodyWidth);
        expect(item.rows.reduce((sum, row) => sum + row.height, 0)).toBeCloseTo(item.height);
        for (const row of item.rows) expect(row.cells).toHaveLength(item.columns.length);
      }
    }
  }
  expect(contents).toEqual(headings);
}

test('Sommario e salti di pagina seguono le modifiche, anche con una copertina su più fogli', async () => {
  const data = createDemoChecklistData();
  data.pdfExcluded = ['4', '5', '7', '8.3', '14.1'];
  const original = await layoutReport(buildFinalReport(data));
  checkPages(original);
  expect(original[1].kind).toBe('index');
  const numberOf = (pages: PrintPage[], id: string) =>
    pages.find(page => page.items.some(item => item.kind === 'text' && item.heading?.id === id))?.number;
  expect(numberOf(original, '7')).toBeUndefined();
  expect(numberOf(original, '8.3')).toBeUndefined();
  const lines = Array.from({ length: 155 }, (_, i) => 'Riga ' + i);
  data.reportTextOverrides = { report: {
    'header.title': 'Titolo personalizzato\n'.repeat(34),
    'final.1': lines.join('\n'), 'final.7': 'Testo escluso',
    'footer.text': 'Nota a piè di pagina'
  } };
  const changed = await layoutReport(buildFinalReport(data));
  checkPages(changed);
  expect(changed[1].kind).toBe('cover');
  expect(numberOf(changed, '2')).toBeGreaterThan(numberOf(original, '2')!);
  expect(changed.every(page => page.footer.includes('Nota a piè di pagina'))).toBe(true);
  const texts = changed.flatMap(page => page.items).filter(item => item.kind === 'text');
  expect(texts.flatMap(item => item.lines)).not.toContain('Testo escluso');
  expect(texts.filter(item => item.editKey === 'final.1').flatMap(item => item.lines)).toEqual(lines);
  // A long cover shifts the index to the first sheet after its last page.
  expect(changed.findIndex(page => page.kind === 'index')).toBeGreaterThan(1);
});

test('Una riga più alta di un foglio conserva tutti i dati e ripete le intestazioni', async () => {
  const report = buildFinalReport(createDemoChecklistData());
  const title = report.contents[0];
  const lines = Array.from({ length: 150 }, (_, i) => 'Verifica ' + i);
  const pages = await layoutReport({ ...report, contents: [title], blocks: [
    title, { kind: 'table', headers: ['Codice', 'Descrizione'], rows: [
      ['A', lines.join('\n')], ['B', 'Ultima voce']
    ] }
  ] });
  checkPages(pages);
  const headingPage = pages.find(page => page.items.some(item => item.kind === 'text' && item.heading?.id === title.id));
  expect(headingPage?.items.some(item => item.kind === 'table')).toBe(true);
  const tables = pages.filter(page => page.kind === 'body').flatMap(page => page.items)
    .filter(item => item.kind === 'table');
  expect(tables.length).toBeGreaterThan(2);
  for (const table of tables) {
    expect(table.rows[0].header).toBe(true);
    expect(table.rows[0].cells.flatMap(cell => cell.lines)).toEqual(['Codice', 'Descrizione']);
    expect(table.rows.length).toBeGreaterThan(1);
  }
  const rows = tables.flatMap(table => table.rows.slice(1));
  expect(rows.flatMap(row => row.cells[0].lines)).toEqual(['A', 'B']);
  expect(rows.flatMap(row => row.cells[1].lines)).toEqual([...lines, 'Ultima voce']);
});

test('La selezione vuota non genera pagine stampabili', async () => {
  const data = createDemoChecklistData();
  data.pdfExcluded = Object.keys(PDF_TITLES);
  expect(await layoutReport(buildFinalReport(data))).toEqual([]);
  const message = 'Seleziona almeno un capitolo della relazione.';
  await expect(generateVracuWordDoc(data)).rejects.toThrow(message);
  await expect(generateVracuPdf(data)).rejects.toThrow(message);
});

// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { generateVracuWordDoc } from './vracu.docx';
import { buildFinalReport } from './vracu.final-report';
import { createDemoChecklistData } from './vracu.logic';
import { generateVracuPdf } from './vracu.pdf';
import { layoutReport } from './vracu.print-layout';
import { bodyBottom, bodyWidth, sheet, sourceText, type PrintPage } from './vracu.print-model';
import { resolveReportStyle, type ReportStyle } from './vracu.report-style';
import { PDF_TITLES } from './vracu.sections';

beforeEach(() => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync('public' + url))); });
afterEach(() => { vi.unstubAllGlobals(); });

function checkPages(pages: PrintPage[]) {
  const contents: unknown[] = [], headings: unknown[] = [];
  for (const [index, page] of pages.entries()) {
    expect(page.pagination).toBe('Pagina ' + (index + 1) + ' di ' + pages.length);
    expect(page.items.length).toBeGreaterThan(0);
    let cursor = sheet.top;
    for (const item of page.items) {
      const end = item.y + (item.kind === 'rule' ? 0 : item.height);
      expect(end).toBeLessThanOrEqual(bodyBottom + 0.01);
      // The cover also places marks at fixed positions.
      if (page.kind !== 'cover') expect(item.y).toBeGreaterThanOrEqual(cursor - 0.01);
      cursor = end;
      if (item.kind === 'text') {
        if (item.heading) headings.push([item.heading.id, item.heading.text, page.number]);
        if (item.toc) contents.push([item.toc.id, item.toc.text, Number(item.right)]);
      }
      if (item.kind === 'table') {
        expect(item.columns.reduce((sum, width) => sum + width, 0)).toBeCloseTo(bodyWidth);
        expect(item.rows.reduce((sum, row) => sum + row.height, 0)).toBeCloseTo(item.height);
      }
    }
  }
  expect(contents).toEqual(headings);
}

test.each<Partial<ReportStyle>>([
  {}, { cover: 'fascia', font: 'serif', density: 'ariosa', confidentiality: 'riservato' },
  { cover: 'istituzionale', density: 'compatta', palette: 'blu_istituzionale' }
])('Le pagine rispettano margini, sommario e stile %j', async style => {
  const data = createDemoChecklistData();
  data.reportStyle = { ...resolveReportStyle().style, ...style };
  const pages = await layoutReport(buildFinalReport(data), resolveReportStyle(data.reportStyle));
  checkPages(pages);
  expect(pages[1].kind).toBe('index');
  expect((await generateVracuPdf(data)).getNumberOfPages()).toBe(pages.length);
});

test('I testi lunghi passano alla pagina seguente senza perdere righe', async () => {
  const data = createDemoChecklistData();
  const lines = Array.from({ length: 155 }, (_, i) => 'Riga ' + i);
  data.reportTextOverrides = { report: { 'header.title': 'Titolo personalizzato\n'.repeat(34), 'final.1': lines.join('\n') } };
  const pages = await layoutReport(buildFinalReport(data));
  checkPages(pages);
  expect(pages[1].kind).toBe('cover');
  const printed = pages.flatMap(p => p.items).flatMap(item => item.kind === 'text' ? item.lines.map(line => line.text) : []);
  expect(printed.filter(line => /^Riga \d+$/.test(line))).toEqual(lines);
});

test('Una riga più alta di un foglio conserva i dati e ripete le intestazioni', async () => {
  const report = buildFinalReport(createDemoChecklistData());
  const lines = Array.from({ length: 150 }, (_, i) => 'Verifica ' + i);
  const pages = await layoutReport({ ...report, contents: [report.contents[0]], blocks: [report.contents[0],
    { kind: 'table', headers: ['Codice', 'Descrizione'], rows: [['A', lines.join('\n')], ['B', 'Ultima voce']] }] });
  checkPages(pages);
  const tables = pages.filter(p => p.kind === 'body').flatMap(p => p.items).filter(item => item.kind === 'table');
  expect(tables.length).toBeGreaterThan(2);
  expect(tables.every(t => t.rows[0].header && t.rows.length > 1)).toBe(true);
  expect(tables.flatMap(t => t.rows.slice(1)).flatMap(r => r.cells[1].lines.map(l => l.text))).toEqual([...lines, 'Ultima voce']);
});

test('Il testo per Word torna quello originale, senza gli a capo dell’impaginazione', async () => {
  const report = buildFinalReport(createDemoChecklistData());
  const value = 'Parola  doppio spazio e testo lungo '.repeat(9) + 'https://esempio.it/' + 'a'.repeat(150) + '\nseconda riga';
  const pages = await layoutReport({ ...report, contents: [report.contents[0]], blocks: [report.contents[0], { kind: 'paragraph', text: value }] });
  const item = pages[2].items.find(i => i.kind === 'text' && !i.heading);
  expect(item?.kind === 'text' && item.lines.length).toBeGreaterThan(4);
  expect(item?.kind === 'text' && sourceText(item.lines)).toBe(value);
});

test('Senza capitoli selezionati non si genera nessun file', async () => {
  const data = createDemoChecklistData();
  data.pdfExcluded = Object.keys(PDF_TITLES);
  expect(await layoutReport(buildFinalReport(data))).toEqual([]);
  await expect(generateVracuWordDoc(data)).rejects.toThrow('Seleziona almeno un capitolo');
  await expect(generateVracuPdf(data)).rejects.toThrow('Seleziona almeno un capitolo');
});

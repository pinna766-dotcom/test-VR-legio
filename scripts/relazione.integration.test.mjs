import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('@angular/build/package.json'))('esbuild');
const { unzipSync, strFromU8 } = createRequire(require.resolve('docx'))('fflate');
const root = new URL('../', import.meta.url);

test('Il pacchetto offline contiene l’HTML completo e i caratteri del PDF', async () => {
  const dist = new URL('dist/app/browser/', root);
  const zip = unzipSync(await readFile(new URL('vr-legio.zip', dist)));
  const html = await readFile(new URL('vr-legio.html', dist));
  assert.ok(html.equals(zip['VR-Legio.html']), 'HTML nello ZIP diverso da quello scaricabile');
  assert.match(strFromU8(zip['LEGGIMI.txt']), /VR-Legio\.html/);
  const { document } = new JSDOM(html.toString()).window;
  assert.ok(document.querySelector('html[data-vr-legio-html] app-root'));
  assert.equal(document.querySelector('script[src], link[rel="stylesheet"]'), null);
  assert.match(document.querySelector('link[rel="icon"]').href, /^data:/);
  const css = document.querySelector('style').textContent;
  assert.ok(css.length > 0);
  for (const [, path] of css.matchAll(/url\(\s*["']?([^)"']+)/g)) {
    assert.ok(path.startsWith('data:'), 'Risorsa CSS esterna ' + path.slice(0, 80));
  }
  assert.equal(document.scripts.length, 1);
  const script = document.scripts[0].textContent;
  new Script(script); // Controlla la sintassi senza eseguire il codice del browser.
  for (const face of ['Regular', 'Bold', 'Italic']) {
    const bytes = await readFile(new URL('public/assets/fonts/Inter-' + face + '.ttf', root));
    assert.ok(script.includes('data:font/ttf;base64,' + bytes.toString('base64')), face);
  }
});

async function reportModules(t) {
  const dir = await mkdtemp(join(tmpdir(), 'vr-legio-relazione-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const outfile = join(dir, 'report.cjs');
  await build({
    stdin: {
      resolveDir: fileURLToPath(new URL('src/app/vracu/', root)),
      contents: `
        export { validateArchive } from './vracu.archive';
        export { createDemoChecklistData } from './vracu.logic';
        export { buildFinalReport, reportOutline } from './vracu.final-report';
        export { toggleReportItem } from './vracu.sections';
        export { layoutReport } from './vracu.print-layout';
        export { generateVracuWordDoc } from './vracu.docx';
        export { generateVracuPdf } from './vracu.pdf';
      `
    },
    platform: 'node', bundle: true, outfile
  });
  return require(outfile);
}

const normalize = text => text.replace(/\s+/gu, ' ').trim();

// The preview and PDF position the bullet as a mark. Word uses a text glyph.
// Ignore spacing introduced by forced line breaks, but compare all values in order.
const compact = text => text.replace(/[\s•]/gu, '');
const anchor = heading => 'VRACU_' + heading.id.replaceAll('.', '_');

function pageBody(page) {
  return page.items.map(item => {
    if (item.kind === 'text') return item.lines.join('') + (item.right || '');
    if (item.kind === 'table') return item.rows.flatMap(row => row.cells.flatMap(cell => cell.lines)).join('');
    return '';
  }).join('');
}

async function checkWord(blob, titles, layout) {
  const xml = unzipSync(new Uint8Array(await blob.arrayBuffer()))['word/document.xml'];
  const { document } = new JSDOM(strFromU8(xml), { contentType: 'application/xml' }).window;
  const elements = tag => Array.from(document.getElementsByTagNameNS('*', tag));
  const paragraphs = elements('p');
  const headings = paragraphs.filter(p =>
    p.getElementsByTagNameNS('*', 'pStyle')[0]?.getAttribute('w:val')?.startsWith('Heading'));
  const text = node => normalize(node.textContent);
  assert.deepEqual(headings.map(text), titles, 'Intestazioni Word');
  assert.deepEqual(elements('hyperlink').map(text), titles, 'Indice Word');
  assert.equal(elements('bookmarkStart').length, titles.length, 'Segnalibri Word');
  const toc = layout.flatMap(page => page.items.filter(item => item.toc));
  const links = elements('hyperlink').map(n => n.getAttribute('w:anchor'));
  assert.deepEqual(links, toc.map(item => anchor(item.toc)), 'Destinazioni dei link Word');
  const references = elements('fldSimple').filter(n => n.getAttribute('w:instr')?.trim().startsWith('PAGEREF '));
  assert.deepEqual(references.map(n => [normalize(n.getAttribute('w:instr')), text(n)]),
    toc.map(item => ['PAGEREF ' + anchor(item.toc), item.right]), 'Campi e numeri del sommario Word');

  // Inspect real paragraph page breaks, including breaks immediately before a table.
  const body = [''];
  const bookmarks = [];
  const first = (node, tag) => node.getElementsByTagNameNS('*', tag)[0];
  assert.deepEqual(references.map(field => first(field.parentNode, 'pStyle')?.getAttribute('w:val')),
    toc.map(item => item.toc.sub ? 'VRAcuContentsSection' : 'VRAcuContentsChapter'),
    'Stile per il ricalcolo dei numeri di pagina nel sommario Word');
  assert.deepEqual(references.map(field => [
    Number(first(field, 'sz')?.getAttribute('w:val')) / 2,
    first(field, 'color')?.getAttribute('w:val'),
    !!first(field, 'b') && first(field, 'b').getAttribute('w:val') !== 'false'
  ]), toc.map(item => [item.size, item.color, item.bold]), 'Stile dei numeri di pagina nel sommario Word');
  for (const paragraph of paragraphs) {
    if (first(paragraph, 'pageBreakBefore')) body.push('');
    const bookmark = first(paragraph, 'bookmarkStart');
    if (bookmark) bookmarks.push([bookmark.getAttribute('w:name'), String(body.length)]);
    body[body.length - 1] += Array.from(paragraph.getElementsByTagNameNS('*', 't'), n => n.textContent).join('');
  }
  assert.equal(body.length, layout.length, 'Pagine esplicite Word');
  assert.deepEqual(bookmarks, toc.map(item => [anchor(item.toc), item.right]), 'Pagine dei segnalibri Word');
  for (const p of layout) {
    assert.equal(compact(body[p.number - 1]), compact(pageBody(p)), 'Contenuto Word a pagina ' + p.number);
  }
  const images = layout.flatMap(p => p.items).reduce((count, item) => {
    if (item.kind === 'photo') return count + 1;
    if (item.kind !== 'table') return count;
    return count + item.rows.flatMap(row => row.cells).filter(cell => cell.image).length;
  }, 0);
  assert.equal(elements('drawing').length, images, 'Immagini Word');
  return paragraphs.map(text).join(' ');
}

function checkPdf(pdf, titles, layout) {
  const input = Buffer.from(pdf.output('arraybuffer'));
  const extract = mode => execFileSync('pdftotext', [mode, '-', '-'], {
    input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
  });
  // Raw order follows table cells, so adjacent columns cannot interleave.
  const raw = extract('-raw').replace(/\f$/u, '').split('\f');
  assert.equal(raw.length, layout.length, 'Numero di pagine PDF');
  for (const p of layout) {
    const header = p.number === 1 ? '' : p.header + 'RELAZIONE TECNICA';
    const expected = header + pageBody(p) + p.footer + p.pagination;
    assert.equal(compact(raw[p.number - 1]), compact(expected), 'Contenuto PDF a pagina ' + p.number);
  }
  const text = extract('-layout');
  const pages = text.split('\f');
  const index = layout.filter(p => p.kind === 'index').flatMap(p => [...pages[p.number - 1].matchAll(/^\s*((?:Allegato |\d+).*? · .*?)\s{2,}(\d+)\s*$/gmu)]);
  assert.deepEqual(index.map(m => normalize(m[1])), titles, 'Indice PDF');
  for (const [, title, page] of index) {
    assert.ok(normalize(pages[Number(page) - 1]).includes(normalize(title)), title + ' a pagina ' + page);
  }
  return normalize(text);
}

test('Word e PDF generati dai medesimi rilievi', async t => {
  const api = await reportModules(t);
  t.mock.method(globalThis, 'fetch', async path => {
    assert.match(path, /^\/assets\/fonts\/Inter-(Regular|Italic|Bold)\.ttf$/);
    return new Response(await readFile(new URL('public' + path, root)));
  });

  async function check(data, expected, absent) {
    const report = api.buildFinalReport(data);
    const layout = await api.layoutReport(report);
    const titles = report.contents.map(h => normalize(h.text));
    const word = await checkWord(await api.generateVracuWordDoc(data), titles, layout);
    const pdf = checkPdf(await api.generateVracuPdf(data), titles, layout);
    for (const [format, text] of Object.entries({ word, pdf })) {
      for (const value of expected) assert.ok(text.includes(value), format + ' senza ' + value);
      for (const value of absent) assert.ok(!text.includes(value), format + ' include ' + value);
    }
  }

  await t.test('Tutti i capitoli con motivazione N.A. e azione prescritta', async () => {
    const data = api.createDemoChecklistData();
    data.frAnswers['FR.IA.1'] = { risposta: 'NA', note: 'MotivoNA01' };
    data.selectedCorrectiveActions[0].title = 'AzioneAC01';
    data.structure.periodoEsercizio = 'stagionale';
    data.general.condizioni.impiantoFermo = false;
    data.reportTextOverrides = { report: { 'final.14.2': 'NotaVecchioAllegato' } };
    const chapters = api.buildFinalReport(data).contents.filter(h => !h.sub && !h.annex);
    assert.deepEqual(chapters.map(h => h.id), Array.from({ length: 14 }, (_, i) => String(i + 1)));
    await check(data, ['MotivoNA01', 'AzioneAC01', 'attività è stagionale'],
      ['Rapporti di prova da allegare', 'NotaVecchioAllegato']);
  });

  await t.test('Esclusioni e foto dopo la lettura di un archivio JSON', async () => {
    const data = api.createDemoChecklistData();
    data.surveyId = 'demo';
    data.photos = [{
      id: 'foto1', caption: 'FotoVerifica01', componentLabel: 'Impianto', sectionRef: '5',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    }];
    data.pdfExcluded = ['7', '8.3', '6.2.flows', '14.firme', '14.2'];
    data.reportTextOverrides = { report: {
      'final.6.1': 'NotaVisibile', 'final.7': 'NotaCapitolo', 'final.8.3': 'NotaSezione'
    }};
    const archive = {
      format: 'VRACU_OFFLINE_PACKAGE', formatVersion: 3, activeSurveyId: 'demo',
      surveys: { demo: data }, archiveIndex: [{ id: 'demo', photosCount: 1 }],
      stats: { surveysCount: 1, photosCount: 1, signaturesCount: 2 }
    };
    const restored = api.validateArchive(JSON.parse(JSON.stringify(archive)));
    await check(restored.surveys.get(restored.activeSurveyId), [
      'NotaVisibile', 'Allegato 2 · Matrice', 'Allegato 3 · Documentazione fotografica', 'FotoVerifica01'
    ], [
      'NotaCapitolo', 'NotaSezione', '7 · Interventi in funzione', '8.3 · Analisi storica',
      'Portata singola', 'Firme del sopralluogo'
    ]);
  });

  await t.test('Testo personalizzato e motivazione distribuiti su più pagine', async () => {
    const data = api.createDemoChecklistData();
    const lines = label => Array.from({ length: 135 }, (_, n) => label + (n + 1)).join('\n');
    data.reportTextOverrides = { report: { 'header.title': 'TitoloVerifica02', 'final.1': lines('NotaTecnica') } };
    data.frAnswers['FR.IA.1'] = { risposta: 'NA', note: lines('Motivazione') };
    data.pdfExcluded = ['5', '7', '14.1'];
    await check(data, ['TitoloVerifica02', 'NotaTecnica135', 'Motivazione135'], ['Allegato 1 · Registro']);
  });

  await t.test('Riattivazione della sola tabella delle portate', async () => {
    const data = api.createDemoChecklistData();
    const outline = api.reportOutline(data);
    data.pdfExcluded = api.toggleReportItem(outline, outline.map(s => s.id), '6.2.flows');
    assert.deepEqual(api.buildFinalReport(data).contents.map(h => h.id), ['6', '6.2']);
    await check(data, ['Portata singola'], ['Firme del sopralluogo', '6.1 · Campionamento']);
  });
});

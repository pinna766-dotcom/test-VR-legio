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
  // Same page breaks and contents as the layout, with the page numbers already written in the file.
  const breaks = elements('pageBreakBefore').filter(n => n.getAttribute('w:val') !== 'false').length;
  assert.equal(breaks + 1, layout.length, 'Pagine Word');
  assert.deepEqual(elements('fldSimple').map(text), layout.flatMap(p => p.items).filter(i => i.toc).map(i => i.right), 'Numeri del sommario Word');
  return paragraphs.map(text).join(' ');
}

function checkPdf(pdf, titles, layout) {
  const text = execFileSync('pdftotext', ['-layout', '-', '-'], {
    input: Buffer.from(pdf.output('arraybuffer')), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
  });
  const pages = text.split('\f');
  assert.equal(pages.length - 1, layout.length, 'Pagine PDF');
  const index = [...pages[1].matchAll(/^\s*((?:Allegato |\d+).*? · .*?)\s{2,}(\d+)\s*$/gmu)];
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
    const report = api.buildFinalReport(data), layout = await api.layoutReport(report);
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

  await t.test('Riattivazione della sola tabella delle portate', async () => {
    const data = api.createDemoChecklistData();
    const outline = api.reportOutline(data);
    data.pdfExcluded = api.toggleReportItem(outline, outline.map(s => s.id), '6.2.flows');
    assert.deepEqual(api.buildFinalReport(data).contents.map(h => h.id), ['6', '6.2']);
    await check(data, ['Portata singola'], ['Firme del sopralluogo', '6.1 · Campionamento']);
  });
});

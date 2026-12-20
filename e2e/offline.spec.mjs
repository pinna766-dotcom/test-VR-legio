import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const require = createRequire(import.meta.url);
const { unzipSync, strFromU8 } = createRequire(require.resolve('docx'))('fflate');

async function boot(page) {
  await page.goto('/');
  await page.getByLabel('Denominazione struttura').waitFor();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}
const den = (page) => page.getByLabel('Denominazione struttura');
const offline = (page) => page.getByRole('region', { name: 'Modalità offline' });
const save = (page) => page.getByTitle(/Salva ora/);

test('ricarica senza rete, persistenza e ripristino del backup in un profilo pulito', async ({ browser, baseURL }) => {
  const origin = new URL(baseURL).origin;
  const first = await browser.newContext({ baseURL, acceptDownloads: true });
  const clean = await browser.newContext({ baseURL, acceptDownloads: true });
  const name = 'Sopralluogo sintetico - collaudo offline';
  try {
    const page = await first.newPage();
    const external = [];
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) external.push(request.url());
    });
    await boot(page);
    await first.setOffline(true);
    await expect(offline(page)).toBeVisible();
    await den(page).fill(name);
    await save(page).click();
    const backupReady = page.waitForEvent('download');
    await offline(page).getByRole('button', { name: /Esporta Pacchetto Offline/ }).click();
    const backup = await backupReady;
    const bytes = await readFile(await backup.path());
    expect(backup.suggestedFilename()).toMatch(/VRACU_PACCHETTO_OFFLINE.*\.json$/);
    expect(JSON.parse(bytes.toString()).format).toBe('VRACU_OFFLINE_PACKAGE');

    await page.close();
    const restart = await first.newPage();
    await restart.goto('/');
    await expect(den(restart)).toHaveValue(name);
    expect(external).toEqual([]);

    const restored = await clean.newPage();
    await boot(restored);
    await clean.setOffline(true);
    await restored.locator('input[type=file][accept=".json,application/json"]').setInputFiles({
      name: backup.suggestedFilename(), mimeType: 'application/json', buffer: bytes
    });
    await expect(den(restored)).toHaveValue(name);
  } finally {
    await first.close();
    await clean.close();
  }
});

test('etichette accessibili nella scheda anagrafica', async ({ page }) => {
  await page.goto('/');
  await expect(den(page)).toBeVisible();
  const report = await new AxeBuilder({ page })
    .include('#field-general-denominazione')
    .include('#field-general-indirizzo')
    .include('#field-general-committente')
    .withRules(['label'])
    .analyze();
  expect(report.violations).toEqual([]);
});

test('sincronizzazione cloud disattivata nel server di collaudo', async ({ request }) => {
  const response = await request.get('/api/surveys');
  expect(response.status()).toBe(503);
  expect(await response.json()).toMatchObject({ success: false });
});

test('CSV offline: anteprima leggibile, punti non abbinati non importabili', async ({ context, page }) => {
  await boot(page);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();
  const panel = page.locator('app-lab-import-section');
  await panel.getByText('Importa risultati dal laboratorio').click();
  await panel.getByLabel('File CSV').setInputFiles({
    name: 'laboratorio-demo.csv', mimeType: 'text/csv',
    buffer: Buffer.from('codice_punto;id_campione;rapporto;risultato;unita;lod;loq\nNON-CENSITO;DEMO-1;RDP-DEMO;<10;UFC/L;10;20\n')
  });
  await expect(panel.getByText('Nessun punto con questo codice.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Importa solo gli abbinamenti pronti' })).toBeDisabled();
});

test('emissione Word offline, riapertura e download dagli stessi byte', async ({ context, page }) => {
  await boot(page);
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();
  const workflow = page.locator('app-survey-workflow-section');
  await workflow.getByRole('button', { name: 'Passa in revisione' }).click();
  await expect(workflow.getByText('In revisione', { exact: true })).toBeVisible();
  await save(page).click();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();
  await expect(workflow.getByText('In revisione', { exact: true })).toBeVisible();
  const issued = page.waitForEvent('download');
  await workflow.getByRole('button', { name: 'Emetti e archivia Word e PDF' }).click();
  const original = await issued;
  expect(original.suggestedFilename()).toMatch(/_rev1\.docx$/);
  const bytes = await readFile(await original.path());
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  const xml = strFromU8(unzipSync(bytes)['word/document.xml']);
  expect(xml).toContain('I rapporti di prova relativi ai campionamenti effettuati');
  expect(xml).toContain('<w:numPr>');
  expect(xml).not.toContain('LEG-04');
  expect(xml).toContain('Referti attesi entro:');
  expect(xml).toContain('Non registrata');
  const getPdf = async (label) => {
    const pending = page.waitForEvent('download');
    await workflow.getByRole('button', { name: label }).click();
    const download = await pending;
    return { filename: download.suggestedFilename(), bytes: await readFile(await download.path()) };
  };
  const pdf = await getPdf('Scarica PDF della revisione 1');
  expect(pdf.filename).toMatch(/_rev1\.pdf$/);
  expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  await page.reload();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();
  await expect(workflow.getByText('Emesso', { exact: true })).toBeVisible();
  const again = page.waitForEvent('download');
  await workflow.getByRole('button', { name: 'Scarica Word della revisione 1' }).click();
  expect(await readFile(await (await again).path())).toEqual(bytes);
  await den(page).fill('Nome bozza QA modificato');
  await save(page).click();
  expect(await getPdf('Scarica PDF della revisione 1')).toEqual(pdf);
  const draftReady = page.waitForEvent('download');
  await page.getByTitle('Scarica bozza PDF dai dati correnti').click();
  expect((await draftReady).suggestedFilename()).toMatch(/Bozza_Nome_bozza_QA_modificato/);
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  const backupReady = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta JSON', exact: false }).click();
  const legacy = JSON.parse(await readFile(await (await backupReady).path(), 'utf8'));
  delete legacy.issuedRevisions[0].pdfBase64;
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({
    name: 'revisione-legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy))
  });
  const reconstructed = await getPdf('Rigenera PDF della revisione 1');
  expect(reconstructed.filename).toBe(pdf.filename.replace('.pdf', '_rigenerato.pdf'));
  expect(reconstructed.bytes.subarray(0, 5).toString()).toBe('%PDF-');
});

test('lo ZIP HTML si apre, salva e ripristina il backup senza rete', async ({ browser, context, page }, testInfo) => {
  const zip = await readFile(new URL('../dist/app/browser/vr-legio.zip', import.meta.url));
  const htmlPath = testInfo.outputPath('VR-Legio.html');
  const files = unzipSync(zip);
  await writeFile(htmlPath, files['VR-Legio.html']);
  expect(strFromU8(files['LEGGIMI.txt'])).toContain('Chrome');
  const network = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) network.push(request.url());
  });
  await context.setOffline(true);
  await page.goto(pathToFileURL(htmlPath).href);
  await expect(offline(page).getByText('Versione HTML.')).toBeVisible();
  const name = 'Sopralluogo sintetico HTML';
  await den(page).fill(name);
  await save(page).click();
  const pending = page.waitForEvent('download');
  await offline(page).getByRole('button', { name: /Esporta Pacchetto Offline/ }).click();
  const download = await pending;
  const backup = await readFile(await download.path());
  expect(backup.toString()).toContain(name);
  await page.reload();
  await expect(den(page)).toHaveValue(name);
  const clean = await browser.newContext({ offline: true });
  try {
    const restored = await clean.newPage();
    restored.on('request', request => {
      if (/^https?:/.test(request.url())) network.push(request.url());
    });
    await restored.goto(pathToFileURL(htmlPath).href);
    await expect(den(restored)).toHaveValue('');
    await restored.locator('input[type=file][accept=".json,application/json"]').setInputFiles({
      name: download.suggestedFilename(), mimeType: 'application/json', buffer: backup
    });
    await expect(den(restored)).toHaveValue(name);
  } finally {
    await clean.close();
  }
  expect(network).toEqual([]);
});

test('HTML offline: icone, indice e intestazioni non si sovrappongono', async ({ context, page }) => {
  await context.setOffline(true);
  await page.setViewportSize({ width: 1100, height: 820 });
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await expect(den(page)).toBeVisible();

  const icon = page.locator('header mat-icon').filter({ hasText: /^water_drop$/ });
  await expect(icon).toHaveCSS('font-family', /Material Icons/);
  expect(await icon.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('20px "Material Icons"');
  })).toBe(true);

  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();

  const index = page.locator('aside nav');
  const sections = page.locator('main > section[id^="sec-"]');
  const ids = await sections.evaluateAll(nodes => nodes.map(node => node.id));
  expect(ids.length).toBeGreaterThan(10);
  const titleBelowHeader = (id) => page.locator(`#${id}`).evaluate(section => {
    const heading = section.querySelector('h2') ?? section;
    const rect = heading.getBoundingClientRect();
    const header = document.querySelector('app-root > div > header').getBoundingClientRect();
    return rect.top >= header.bottom && rect.bottom <= innerHeight;
  });

  // Exercise the real section navigation for every section after scrolling.
  const buttons = index.locator('button.text-left');
  await expect(buttons).toHaveCount(ids.length);
  const bySection = new Map((await buttons.allTextContents()).map((label, i) => [label.trim().split(/\s+/)[0], i]));
  const badges = { 'sec-campionamento': '8b', 'sec-tmv': '8t', 'sec-nc': 'NC', 'sec-azioni': 'AC', 'sec-diag': 'DG' };
  const buttonFor = id => buttons.nth(bySection.get(badges[id] ?? id.slice(4)));
  for (const id of ids) {
    await buttonFor(id).click();
    await expect.poll(() => titleBelowHeader(id), { message: id }).toBe(true);
  }
  expect(await page.locator('aside').evaluate(aside =>
    aside.getBoundingClientRect().top + 1 >= document.querySelector('header').getBoundingClientRect().bottom
  )).toBe(true);

  await page.setViewportSize({ width: 320, height: 730 });
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  const menu = page.getByText('Utility & Esportazioni', { exact: true }).locator('..');
  await expect.poll(() => menu.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
  })).toBe(true);
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: 'Apri menu sezioni' }).click();
  await buttonFor('sec-8').click();
  await expect.poll(() => titleBelowHeader('sec-8')).toBe(true);
  await page.getByText('Importa risultati dal laboratorio').click();
  await expect(page.getByLabel('File CSV')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('HTML offline: il PSA si nasconde solo finché non è iniziata la compilazione', async ({ context, page }) => {
  await context.setOffline(true);
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();

  const psa = page.locator('#istisan-risk-box');
  const body = psa.locator('#psa-content');
  const addEvent = psa.getByRole('button', { name: 'Aggiungi il Primo Evento Pericoloso' });
  const hide = psa.getByRole('button', { name: 'Nascondi PSA' });
  const show = psa.getByRole('button', { name: 'Mostra PSA' });

  await expect(addEvent).toBeVisible();
  await hide.click();
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await expect(body).toBeHidden();
  await expect(page.locator('#sec-6')).toBeVisible();
  await show.click();
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await expect(addEvent).toBeVisible();

  const override = psa.getByRole('checkbox', { name: /Abilita Giudizio Tecnico/ });
  await override.check();
  await expect(hide).toHaveCount(0);
  await override.uncheck();
  await expect(hide).toBeVisible();

  await addEvent.click();
  await expect(psa.getByTitle('Rimuovi questo evento pericoloso')).toBeVisible();
  await expect(body).toBeVisible();
  await expect(hide).toHaveCount(0);
});

test('HTML offline: piombo, materiali e punti di prelievo vuoti si possono nascondere separatamente', async ({ context, page }) => {
  await context.setOffline(true);
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();

  const panels = [
    ['ReMaF', 'field-structure-remfa', 'input[name="remfaDm174"][value="NA"]', 'radio'],
    ['materiali AFS', 'materiali-afs', 'input[type="checkbox"]', 'check'],
    ['materiali ACS', 'materiali-acs', 'input[type="checkbox"]', 'check'],
    ['punti di prelievo', 'sec-8-legionella', 'input[placeholder="es. Laboratorio Analisi Accreditato"]', 'text'],
    ['campionamento piombo', 'sec-8-piombo', 'input[placeholder^="es. Nessuna azione"]', 'text']
  ];
  for (const [label, id] of panels) {
    await page.getByRole('button', { name: `Nascondi ${label}`, exact: true }).click();
    await expect(page.locator(`#${id}-content`)).toBeHidden();
  }
  // Following the calculator shortcut reopens only the linked panel.
  await page.getByRole('button', { name: 'Vai a Sez. 8.8', exact: true }).click();
  await expect(page.locator('#sec-8-legionella-content')).toBeVisible();
  await expect(page.locator('#sec-8-piombo-content')).toBeHidden();

  for (const [label, id, selector, kind] of panels) {
    const body = page.locator(`#${id}-content`);
    if (id !== 'sec-8-legionella') {
      const show = page.getByRole('button', { name: `Mostra ${label}`, exact: true });
      await expect(show).toHaveAttribute('aria-expanded', 'false');
      await show.click();
    }
    await expect(body).toBeVisible();
    const field = body.locator(selector).first();
    if (kind === 'text') await field.fill('Dato sintetico');
    else await field.check();
    await expect(page.getByRole('button', { name: `Nascondi ${label}`, exact: true })).toHaveCount(0);
    await expect(body).toBeVisible();
  }
});

test('HTML offline: la matrice apre le domande e le misure esatte anche in sezioni compresse', async ({ context, page }) => {
  await context.setOffline(true);
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await expect(den(page)).toBeVisible();

  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: /Esporta JSON/ }).click();
  const survey = JSON.parse(await readFile(await (await exported).path(), 'utf8'));
  const grandezza = 'Temperatura al fondo dell’accumulo ACS';
  survey.altreMisureRows = [
    { grandezza, valoreRilevato: '55', puntoNote: 'Bollitore A' },
    { grandezza, valoreRilevato: '64', puntoNote: 'Bollitore B' },
    { grandezza, valoreRilevato: '57', puntoNote: 'Bollitore C' }
  ];
  survey.frAnswers['FR.AC.7'] = { risposta: 'SI', note: '' };
  survey.sez7Answers['B5'] = { ...survey.sez7Answers.B5, risposta: 'SI' };
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({
    name: 'congruenza.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(survey))
  });
  const matrix = page.locator('#sec-11');
  const openMatrix = () => page.locator('aside nav').getByRole('button', { name: /11 Matrice Congruenza/ }).click();
  await openMatrix();
  const check = matrix.locator('[data-cross-check="COERENZA-ACCUMULO-FRAC7"]');
  await expect(check.getByRole('button', { name: /Bollitore B/ })).toHaveCount(0);
  await check.getByRole('button', { name: /Vai a 8.7 · Bollitore C/ }).click();
  const measured = page.locator('#cross-accumulo-2');
  await expect(measured).toBeFocused();
  await expect(measured).toHaveValue('57');

  await page.locator('#sec-8').getByRole('button', { name: 'Comprimi', exact: true }).click();
  await openMatrix();
  const matrixRow = matrix.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Accumuli ACS', exact: true }) });
  await matrixRow.getByRole('button', { name: /Vai a 8.7 · Bollitore A/ }).click();
  await expect(page.locator('#cross-accumulo-0')).toBeFocused();
  await openMatrix();
  await check.getByRole('button', { name: 'Vai a Rilievo B5', exact: true }).click();
  await expect(page.locator('#sez7-B5')).toBeFocused();
  await openMatrix();
  await check.getByRole('button', { name: 'Vai a FR.AC.7', exact: true }).click();
  await expect(page.locator('[id="fr-FR.AC.7"]')).toBeFocused();
});

test('HTML offline: la dashboard filtra anteprima e report, e la revisione conserva la selezione', async ({ context, page }) => {
  await context.setOffline(true);
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();

  const matrix = page.locator('#sec-11');
  const matrixHeading = matrix.getByRole('heading', { name: /Matrice di congruenza/ });
  const panel = page.getByRole('dialog', { name: 'Sezioni del report' });
  await matrix.getByRole('button', { name: 'Sezioni del report' }).click();
  await panel.getByRole('checkbox', { name: 'Matrice di congruenza e controlli incrociati' }).uncheck();
  await panel.getByRole('checkbox', { name: /1\. Premessa e finalità/ }).uncheck();
  await panel.getByRole('checkbox', { name: /Identificazione della struttura e ReMaF/ }).uncheck();
  await panel.getByLabel('Sottosezioni: 2. Riferimenti normativi e documentali').click();
  await panel.getByRole('checkbox', { name: /Linee guida e documenti tecnici/ }).uncheck();
  await expect(panel.getByRole('checkbox', { name: '1.2 Norme tecniche applicabili' })).toBeChecked();
  await panel.getByLabel('Sottosezioni: Annotazioni finali e firme').click();
  await panel.getByRole('checkbox', { name: 'Sottoscrizioni', exact: true }).uncheck();
  await panel.getByRole('button', { name: 'Fatto' }).click();
  await expect(matrixHeading).toBeVisible();
  await save(page).click();
  await page.reload();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();

  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: 'Anteprima Report A4', exact: true }).click();
  const report = page.locator('app-report-preview-modal');
  await expect(report.getByText('Anteprima Report Finale')).toBeVisible();
  await expect(report.getByTestId('report-congruence')).toHaveCount(0);
  await expect(report.getByRole('heading', { name: /^1\. Dati generali/ })).toBeVisible();
  await expect(report.getByRole('heading', { name: /^2\. Sintesi Esiti/ })).toBeVisible();
  await expect(report.locator('article').getByText('Il Tecnico Incaricato (Valutatore)', { exact: true })).toHaveCount(0);
  await expect(report.locator('article').getByText(/\d+\. Identificazione della struttura/i)).toHaveCount(0);
  const htmlResult = page.waitForEvent('download');
  await report.getByTitle(/Esporta file HTML autonomo/).click();
  const finalHtml = await readFile(await (await htmlResult).path(), 'utf8');
  expect(finalHtml).not.toContain('report-congruence');
  expect(finalHtml).not.toContain('Dati Descrittivi della Struttura e ReMaF');
  expect(finalHtml).toContain('Chiusura, Firme e Presa d');
  expect(finalHtml).not.toContain('Presa d\'Atto</div>\n          <div class="info-val">');
  expect(finalHtml).toContain('2. Sintesi dei Livelli di Rischio');
  await report.getByTitle('Chiudi anteprima').click();

  await page.getByTitle('Apri anteprima relazione Word (.docx) ed esportazione').click();
  const wordPreview = page.locator('app-word-preview-modal');
  await expect(wordPreview.locator('#doc-cap-1')).toHaveCount(0);
  await expect(wordPreview.locator('#doc-cap-3')).toBeVisible();
  await expect(wordPreview.getByRole('heading', { name: '1. Riferimenti normativi e documentali' })).toBeVisible();
  await expect(wordPreview.getByRole('heading', { name: '1.2 Norme tecniche applicabili' })).toBeVisible();
  await expect(wordPreview.getByRole('heading', { name: /Linee guida e documenti tecnici/ })).toHaveCount(0);
  await expect(wordPreview.locator('#doc-indice').getByText('1.2 Norme tecniche applicabili', { exact: true })).toBeVisible();
  await expect(wordPreview.getByTestId('report-congruence')).toHaveCount(0);
  await wordPreview.getByRole('button', { name: 'Chiudi', exact: true }).click();

  const workflow = page.locator('app-survey-workflow-section');
  await workflow.getByRole('button', { name: 'Passa in revisione' }).click();
  const issued = page.waitForEvent('download');
  await workflow.getByRole('button', { name: 'Emetti e archivia Word e PDF' }).click();
  const bytes = await readFile(await (await issued).path());
  const xml = strFromU8(unzipSync(bytes)['word/document.xml']);
  expect(xml).not.toContain('Premessa e finalità');
  expect(xml).not.toContain('Matrice di congruenza e controlli automatici incrociati');
  expect(xml).not.toContain('Matrice Sez. 11');
  expect(xml).toContain('2. Identificazione e descrizione della struttura');
  expect(xml).toContain('1.2 Norme tecniche applicabili');
  expect(xml).not.toContain('Linee guida e documenti tecnici');

  await matrix.getByRole('button', { name: 'Sezioni del report' }).click();
  await panel.getByRole('button', { name: 'Seleziona tutte' }).click();
  await panel.getByRole('button', { name: 'Fatto' }).click();
  const archived = page.waitForEvent('download');
  await workflow.getByRole('button', { name: 'Scarica Word della revisione 1' }).click();
  expect(await readFile(await (await archived).path())).toEqual(bytes);
});

test('HTML offline: il metodo di valutazione si può escludere mentre si compila', async ({ context, page }) => {
  await context.setOffline(true);
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();

  await page.getByTitle('Apri anteprima relazione Word (.docx) ed esportazione').click();
  const word = page.locator('app-word-preview-modal');
  const chapter = word.locator('#doc-cap-6');
  const index = word.locator('#doc-indice');
  const choice = chapter.getByRole('checkbox', { name: 'Includi Metodo e risultato della valutazione nella relazione Word' });
  await expect(choice).toBeChecked();
  await word.getByRole('button', { name: 'Modifica tutto' }).click();
  const editor = chapter.getByRole('textbox', { name: 'Modifica Metodo e risultato della valutazione', exact: true });
  const retained = 'Testo di prova del metodo, salvato anche se escluso.';
  await editor.fill(retained);
  await choice.uncheck();
  await expect(editor).toHaveValue(retained);
  await expect(index.getByText('6.5 Criticità e priorità', { exact: true })).toBeVisible();
  await expect(index.getByText(/Metodo e risultato della valutazione/)).toHaveCount(0);

  await page.emulateMedia({ media: 'print' });
  await expect(chapter.getByText(retained, { exact: true })).toBeHidden();
  await expect(chapter.getByRole('heading', { name: /Metodo e risultato della valutazione/ })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  const xmlAfterDownload = async () => {
    const pending = page.waitForEvent('download');
    await word.getByRole('button', { name: 'Scarica Word (.docx)' }).click();
    return strFromU8(unzipSync(await readFile(await (await pending).path()))['word/document.xml']);
  };
  const withoutMethod = await xmlAfterDownload();
  expect(withoutMethod).not.toContain('Metodo e risultato della valutazione');
  expect(withoutMethod).not.toContain(retained);

  await word.locator('header').getByRole('button', { name: 'Fine modifica' }).click();
  await expect(choice).not.toBeChecked();
  await expect(chapter.getByText(retained, { exact: true })).toHaveCount(0);
  await word.getByRole('button', { name: 'Sezioni del report' }).click();
  const panel = page.getByRole('dialog', { name: 'Sezioni del report' });
  await panel.getByLabel('Sottosezioni: 6. Identificazione dei pericoli e valutazione del rischio').click();
  await expect(panel.getByRole('checkbox', { name: 'Metodo e risultato della valutazione', exact: true })).not.toBeChecked();
  await panel.getByRole('button', { name: 'Fatto' }).click();

  await choice.check();
  await expect(index.getByText('6.5 Metodo e risultato della valutazione', { exact: true })).toBeVisible();
  await expect(chapter.getByText(retained, { exact: true })).toBeVisible();
  const withMethod = await xmlAfterDownload();
  expect(withMethod).toContain('6.5 Metodo e risultato della valutazione');
  expect(withMethod).toContain(retained);
});

test('HTML offline: il registro propone, salva e conserva una prescrizione per la non conformità', async ({ context, page }) => {
  await context.setOffline(true);
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();
  await save(page).click();

  const register = page.locator('#sec-nc app-non-conformities-register');
  const first = register.locator('article').first();
  const proposal = first.getByText('Azione correttiva proposta · da validare', { exact: true });
  await expect(proposal).toBeVisible();
  const suggested = (await proposal.locator('..').locator('p').textContent()).trim();
  expect(suggested.length).toBeGreaterThan(20);

  await first.getByRole('button', { name: 'Dettagli / Scadenza' }).click();
  const action = first.getByRole('textbox', { name: 'Azione correttiva da prescrivere' });
  await expect(action).toHaveValue(suggested);
  // Saving only the existing details does not validate the suggested action.
  await first.getByRole('button', { name: 'Salva Dettagli' }).click();
  await expect(proposal).toBeVisible();

  await first.getByRole('button', { name: 'Dettagli / Scadenza' }).click();
  const prescribed = 'Verifica QA del componente con esito documentato.';
  await action.fill(prescribed);
  await first.getByRole('checkbox', { name: /Conferma come prescrizione/ }).check();
  await first.getByRole('button', { name: 'Salva Dettagli' }).click();
  const card = register.locator('article').filter({ hasText: prescribed });
  await expect(card.getByText('Azione correttiva prescritta', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();
  await expect(card.getByText(prescribed, { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Dettagli / Scadenza' }).click();
  await expect(card.getByRole('checkbox', { name: /Conferma come prescrizione/ })).toBeChecked();
  await expect(card.getByRole('textbox', { name: 'Azione correttiva da prescrivere' })).toHaveValue(prescribed);
});

test('HTML offline: report e revisioni archiviano una sola prescrizione con tutti i rilievi', async ({ context, page }) => {
  await context.setOffline(true);
  await page.goto(new URL('../dist/app/browser/vr-legio.html', import.meta.url).href);
  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();

  const register = page.locator('#sec-nc app-non-conformities-register');
  const confirm = async (code, text) => {
    const card = register.locator('article').filter({ has: page.getByText(code, { exact: true }) });
    await card.getByRole('button', { name: 'Dettagli / Scadenza' }).click();
    await card.getByRole('textbox', { name: 'Azione correttiva da prescrivere' }).fill(text);
    const flag = card.getByRole('checkbox', { name: /Conferma come prescrizione/ });
    await flag.check();
    await card.getByRole('button', { name: 'Salva Dettagli' }).click();
  };
  const shared = 'Prescrizione QA: verifica del ramo cieco';
  await confirm('FR.AC.3', shared);
  await confirm('SEZ7-B11', shared + '.');
  await save(page).click();

  await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
  await page.getByRole('button', { name: 'Anteprima Report A4', exact: true }).click();
  const preview = page.locator('app-report-preview-modal');
  const action = preview.locator('tr').filter({ hasText: shared });
  await expect(action).toHaveCount(1);
  await expect(action).toContainText('FR.AC.3');
  await expect(action).toContainText('SEZ7-B11');
  const pendingHtml = page.waitForEvent('download');
  await preview.getByTitle(/Esporta file HTML autonomo/).click();
  const html = await readFile(await (await pendingHtml).path(), 'utf8');
  expect(html.split(shared)).toHaveLength(2);
  expect(html).toMatch(/Rilievi collegati:[\s\S]*FR\.AC\.3[\s\S]*SEZ7-B11/);
  await preview.getByTitle('Chiudi anteprima').click();

  const workflow = page.locator('app-survey-workflow-section');
  await workflow.getByRole('button', { name: 'Passa in revisione' }).click();
  const pendingWord = page.waitForEvent('download');
  await workflow.getByRole('button', { name: 'Emetti e archivia Word e PDF' }).click();
  const bytes = await readFile(await (await pendingWord).path());
  const xml = strFromU8(unzipSync(bytes)['word/document.xml']);
  expect(xml.split(shared)).toHaveLength(2);
  expect(xml).toMatch(/Rilievi collegati:[\s\S]*FR\.AC\.3[\s\S]*SEZ7-B11/);
  await expect(workflow.getByText('Emesso', { exact: true })).toBeVisible();

  await confirm('FR.AC.3', 'Prescrizione modificata dopo emissione');
  await expect(workflow.getByText('Bozza', { exact: true })).toBeVisible();
  const archived = page.waitForEvent('download');
  await workflow.getByRole('button', { name: 'Scarica Word della revisione 1' }).click();
  expect(await readFile(await (await archived).path())).toEqual(bytes);
});

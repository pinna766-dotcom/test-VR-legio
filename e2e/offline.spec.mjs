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

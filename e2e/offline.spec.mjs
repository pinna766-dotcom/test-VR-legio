import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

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
  await workflow.getByRole('button', { name: 'Emetti e archivia Word' }).click();
  const original = await issued;
  expect(original.suggestedFilename()).toMatch(/_rev1\.docx$/);
  const bytes = await readFile(await original.path());
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  await page.reload();
  await page.getByRole('button', { name: 'Tutte', exact: true }).click();
  await expect(workflow.getByText('Emesso', { exact: true })).toBeVisible();
  const again = page.waitForEvent('download');
  await workflow.getByRole('button', { name: 'Scarica Word della revisione 1' }).click();
  expect(await readFile(await (await again).path())).toEqual(bytes);
});

import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`senza Sez. 8.8: lo stato dei referti si indica in Sez. 2 su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    await page.getByRole('button', { name: 'Tutte', exact: true }).first().click();
    await expect(page.locator('#sec-8')).toBeVisible();
    await expect(page.getByText(/8\.8/)).toHaveCount(0);
    await expect(page.locator('#sec-8-legionella')).toHaveCount(0);

    const card = page.locator('#field-structure-campionamenti');
    const preview = page.locator('#survey-report').getByRole('button', { name: 'Anteprima', exact: true });
    const modal = page.locator('app-word-preview-modal');
    for (const [choice, sentence] of [
      ['Referti esistenti e disponibili', /allegati alla presente relazione come sua parte integrante/],
      ['Referti esistenti ma non disponibili', /I referti delle analisi già eseguite non sono disponibili\. In assenza/],
      ['Campionamenti e analisi da eseguire', /per la ricerca di Legionella sono da eseguire\. In assenza/]
    ]) {
      await card.getByLabel(choice).check();
      if (process.env.SHOTS) await card.locator('..').screenshot({ path: `${process.env.SHOTS}/referti-${device}.png` });
      await preview.click();
      await expect(modal.getByText(sentence)).toHaveCount(1);
      await modal.getByRole('button', { name: /Chiudi/ }).first().click();
      await expect(modal).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('una pratica salvata con analisi registrate le mostra e le toglie solo dopo conferma', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Denominazione struttura').waitFor();
  const menu = page.getByTitle('Menu Strumenti, Esportazioni e Utility');
  await menu.click();
  const ready = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta JSON', exact: false }).click();
  const saved = JSON.parse(await readFile(await (await ready).path(), 'utf8'));
  Object.assign(saved.legionellaRows[0], { puntoPrelievo: 'Doccia di prova', circuito: 'ACS', valoreRilevato: '1500' });
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({
    name: 'pratica.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved))
  });
  const stored = page.locator('#sec-8-legionella');
  await page.getByRole('button', { name: 'Tutte', exact: true }).first().click();
  await expect(stored).toContainText('Doccia di prova');
  await expect(stored).toContainText('1500');
  if (process.env.SHOTS) await stored.screenshot({ path: `${process.env.SHOTS}/analisi-registrate.png` });
  await stored.getByRole('button', { name: 'Togli dalla pratica' }).click();
  await expect(stored).toContainText('Doccia di prova');
  await stored.getByRole('button', { name: 'Togli le analisi' }).click();
  await expect(stored).toHaveCount(0);
});

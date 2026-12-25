import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`stato dei referti: tre risposte con la nota in relazione su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    const card = page.locator('#field-structure-campionamenti');
    const note = card.locator('#sampling-history-note');
    await expect(note).toHaveCount(0);
    await card.getByLabel('Campionamenti e analisi da eseguire').check();
    await expect(note).toHaveValue(/Non risultano campionamenti precedenti/);
    await card.getByLabel('Referti esistenti ma non disponibili').check();
    await expect(note).toHaveValue(/I referti non sono stati esibiti/);
    if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/campionamenti-${device}.png` });
    await note.fill('Nota del tecnico di prova.');
    await note.blur();
    await card.getByLabel('Campionamenti e analisi da eseguire').check();
    await card.getByLabel('Referti esistenti ma non disponibili').check();
    await expect(note).toHaveValue('Nota del tecnico di prova.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.locator('#survey-report').getByRole('button', { name: 'Anteprima', exact: true }).click();
    await expect(page.locator('app-word-preview-modal').getByText(/Nota del tecnico di prova\./)).toHaveCount(1);
  });
}

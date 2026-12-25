import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`risultati nei referti allegati su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    // Pratica nuova: nessun campo per i risultati, solo l'esito facoltativo.
    await page.getByRole('button', { name: 'Tutte', exact: true }).first().click();
    const samples = page.locator('#sec-8-legionella');
    const outcome = page.locator('#lab-reports-outcome');
    await expect(outcome).toBeVisible();
    await expect(samples.locator('[id^="cross-risultato-"]')).toHaveCount(0);
    await expect(page.locator('#analytical-evaluation-panel')).toHaveCount(0);
    await outcome.selectOption('nessuno');
    if (process.env.SHOTS) await samples.screenshot({ path: `${process.env.SHOTS}/referti-${device}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // La trascrizione resta una scelta, e tornare ai referti chiede conferma se ci sono valori.
    await page.getByRole('button', { name: 'Trascrivi i risultati nell’app' }).click();
    await samples.locator('[id^="cross-punto-"]').first().fill('Doccia di prova');
    const value = samples.locator('[id^="cross-risultato-"]').first();
    await value.fill('1500');
    await value.fill('');
    await expect(value).toBeVisible();
    await value.fill('1500');
    await page.getByRole('button', { name: 'Usa solo i referti allegati' }).click();
    await page.getByRole('button', { name: 'Togli i risultati' }).click();
    await expect(value).toHaveCount(0);
    await expect(samples.locator('[id^="cross-punto-"]').first()).toHaveValue('Doccia di prova');
    await expect(outcome).toHaveValue('nessuno');

    await page.locator('#survey-report').getByRole('button', { name: 'Anteprima', exact: true }).click();
    await expect(page.locator('app-word-preview-modal').getByText(/I referti non riportano superamenti/)).toHaveCount(1);
  });
}

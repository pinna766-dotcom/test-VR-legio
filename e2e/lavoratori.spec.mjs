import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`scheda dei lavoratori esposti: dai dati inseriti al § 8.5 su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    const card = page.locator('#field-lavoratori');
    await card.locator('summary').click();
    await card.getByLabel('RSPP', { exact: true }).fill('RSPP di prova');
    await card.getByLabel('Il DVR valuta il rischio Legionella?').selectOption('NO');
    await card.getByRole('button', { name: 'Aggiungi mansione' }).click();
    await card.getByLabel('Mansione', { exact: true }).pressSequentially('Manutentore');
    await card.getByLabel('Numero di addetti').fill('3');
    if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/lavoratori-${device}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.locator('#survey-report').getByRole('button', { name: 'Anteprima', exact: true }).click();
    const preview = page.locator('app-word-preview-modal');
    await expect(preview.getByText('RSPP di prova')).toHaveCount(1);
    await expect(preview.getByText('Manutentore', { exact: true })).toHaveCount(1);
    await expect(preview.getByText(/non risulta valutato nel DVR/)).toHaveCount(1);
  });
}

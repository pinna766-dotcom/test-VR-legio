import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`serbatoi AFS assenti: il contrasto si spiega e si risolve sotto la domanda su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
    await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
    const field = page.locator('#field-cw-serbatoi');
    const box = field.locator('[data-conflict]');
    const alert = page.locator('main app-missing-data-alert section');
    await expect(alert).toHaveCount(0);
    if (!(await field.isVisible())) await page.getByRole('button', { name: /Impianti/ }).filter({ visible: true }).first().click();
    await field.locator('input[name="serbatoiRaccolta"][value="NO"]').click();
    await expect(box).toContainText('FR.AF.1 = Sì');
    await field.locator('input[name="serbatoiRaccolta"][value="NA"]').click();
    await expect(box).toContainText('A9 = Sì');
    await expect(alert).toContainText('Relazione in bozza');
    await box.scrollIntoViewIfNeeded();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/contrasto-${device}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await field.locator('input[name="serbatoiRaccolta"][value="NO"]').click();
    await box.getByRole('button', { name: /porta a N\.A\./ }).click();
    await expect(box).toHaveCount(0);
    await expect(alert).toHaveCount(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/risolto-${device}.png` });
  });
}

import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`matrice ISTISAN non compilata: motivata oppure omessa su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    const all = page.getByRole('button', { name: 'Tutte', exact: true });
    await all.first().click();
    const card = page.locator('#field-matrice-istisan');
    await card.getByLabel('Motiva la scelta di non applicarla').check();
    await expect(card.getByText('Senza motivazione la relazione resta in bozza.')).toBeVisible();
    await card.locator('#matrix-reason').fill('Motivazione di prova.');
    await card.locator('#matrix-reason').blur();
    await expect(card.getByText('Senza motivazione la relazione resta in bozza.')).toHaveCount(0);
    if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/matrice-${device}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const preview = page.locator('#survey-report').getByRole('button', { name: 'Anteprima', exact: true });
    await preview.click();
    await expect(page.locator('app-word-preview-modal').getByText('Motivazione di prova.')).toHaveCount(1);
  });
}

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`accumulo senza misura: la situazione compila risposte e note su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    await page.getByRole('button', { name: 'Tutte', exact: true }).first().click();
    const fr = page.locator('[id="fr-FR.AC.7"]').filter({ visible: true }).first();
    const b5 = page.locator('[id="sez7-B5"]').filter({ visible: true }).first();
    const missing = fr.getByRole('button', { name: 'Manca un punto di misura al fondo' });
    await missing.click();
    await expect(missing).toHaveAttribute('aria-pressed', 'true');
    await expect(b5.getByRole('button', { name: 'Manca un punto di misura al fondo' })).toHaveAttribute('aria-pressed', 'true');
    await expect(fr.getByText(/Azione proposta: AC-ACS-05/)).toBeVisible();
    await expect(page.locator('[id="azione-AC-ACS-05"]')).toHaveCount(1);
    if (process.env.SHOTS) await fr.screenshot({ path: `${process.env.SHOTS}/accumulo-${device}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

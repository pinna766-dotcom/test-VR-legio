import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`dati mancanti: dall'anteprima alla domanda e scomparsa della bozza su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    const alert = page.locator('main app-missing-data-alert section');
    await expect(alert).toContainText('Relazione in bozza');

    // Pratica completa: nessun avviso e nessuna dicitura, a schermo e in stampa.
    await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
    await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
    await expect(alert).toHaveCount(0);
    const preview = page.locator('app-word-preview-modal');
    const openPreview = () => page.locator('#survey-report').getByRole('button', { name: 'Anteprima', exact: true }).click();
    await openPreview();
    await expect(preview.locator('#doc-cover')).toContainText('RELAZIONE TECNICA');
    await page.emulateMedia({ media: 'print' });
    await expect(preview.getByText(/bozza/i).filter({ visible: true })).toHaveCount(0);
    await page.emulateMedia({ media: 'screen' });
    await preview.getByRole('button', { name: 'Chiudi', exact: true }).click();

    // Si toglie un dato: l'anteprima dice quale manca e porta al campo.
    await page.getByLabel('Denominazione struttura').fill('');
    await expect(alert).toContainText('1 punto da completare');
    await openPreview();
    await expect(preview.locator('#doc-cover')).toContainText('BOZZA / DATI DA VERIFICARE');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/anteprima-${device}.png` });
    await preview.getByRole('button', { name: /Indicare la denominazione/ }).click();
    await expect(preview).toHaveCount(0);
    await expect(page.locator('#field-general-denominazione')).toHaveClass(/cross-check-target/);
    await expect(page.locator('#field-general-denominazione')).toBeInViewport();
    if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.SHOTS}/campo-${device}.png` }); }
    await page.getByLabel('Denominazione struttura').fill('Struttura di prova');
    await expect(alert).toHaveCount(0);
  });

  test(`dati mancanti: risposta in un'altra sezione e azione correttiva su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    const alert = page.locator('main app-missing-data-alert');
    await alert.getByRole('button', { name: 'Mostra elenco' }).click();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/avviso-${device}.png` });
    await alert.getByRole('button', { name: /^FR\.AC\.6:/ }).click();
    const question = page.locator('[id="fr-FR.AC.6"]');
    await expect(question).toHaveClass(/cross-check-target/);
    await expect(question).toBeInViewport();

    // Un'azione incompleta si apre nella verifica finale, sul primo campo vuoto.
    await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
    await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
    const check = page.locator('app-final-report-check');
    await page.locator('#survey-report [data-review]').click();
    const deadline = check.locator('[data-action]').first().getByLabel('Termine');
    await check.locator('[data-action] summary').first().click();
    await deadline.fill('');
    await deadline.press('Tab');
    await check.locator('header button').click();
    await alert.getByRole('button', { name: /^Vai al/ }).click();
    await expect(deadline).toBeFocused();
    await deadline.fill('2027-01-31');
    await deadline.press('Tab');
    await check.locator('header button').click();
    await expect(alert.locator('section')).toHaveCount(0);
  });
}

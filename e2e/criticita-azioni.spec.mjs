import { expect, test } from '@playwright/test';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`una criticità senza azione tiene la relazione in bozza su ${device}`, async ({ page }) => {
    const shot = async (name, target = page) => { if (process.env.SHOTS) await target.screenshot({ path: `${process.env.SHOTS}/${name}-${device}.png` }); };
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
    await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
    const alert = page.locator('main app-missing-data-alert');
    await expect(alert.locator('section')).toHaveCount(0);

    // Referti: senza risposta è bozza, e l'avviso porta alla domanda.
    await page.getByRole('button', { name: 'Tutte', exact: true }).first().click();
    const card = page.locator('#field-structure-campionamenti');
    await card.getByLabel('Referti esistenti ma non disponibili').check();
    await expect(page.locator('#field-structure-superamenti')).toHaveCount(0);
    await card.getByLabel('Referti esistenti e disponibili').check();
    await expect(alert).toContainText('1 punto da completare');
    await alert.getByRole('button', { name: /^Vai al/ }).click();
    const question = page.locator('#field-structure-superamenti');
    await expect(question).toBeInViewport();
    await question.getByLabel('No', { exact: true }).check();
    await expect(alert.locator('section')).toHaveCount(0);

    // Con Sì serve un'azione: l'avviso porta alla criticità.
    await question.getByLabel('Sì', { exact: true }).check();
    await question.getByLabel(/Valore e punto/).fill('1.200 UFC/L, doccia 12');
    await question.getByLabel(/Valore e punto/).press('Tab');
    await shot('superamenti', card);
    await expect(alert).toContainText('1 punto da completare');
    await alert.getByRole('button', { name: /^Vai al/ }).click();
    const panel = page.locator('#sec-azioni #criticita-scoperte');
    const finding = panel.locator('[data-finding="2:superamento-referti"]');
    await expect(finding).toBeInViewport();
    await expect(finding).toContainText('1.200 UFC/L, doccia 12');
    await page.waitForTimeout(600);
    await shot('criticita');

    // Le misure mitiganti si approvano una per una e da sole non chiudono la criticità.
    const measures = page.locator('#sec-azioni app-mitigation-proposals');
    const filters = measures.locator('[data-mitigation="AC-TERM-03"]');
    await expect(measures).toContainText('0 di');
    await filters.getByRole('button', { name: 'Approva per la relazione' }).click();
    await expect(filters).toContainText('Approvata: compare nella relazione');
    await expect(finding).toContainText('Hai approvato solo una misura mitigante');
    await filters.scrollIntoViewIfNeeded();
    await shot('mitiganti');
    await filters.getByRole('button', { name: 'Togli dalla relazione' }).click();
    await expect(measures).toContainText('0 di');

    // Un'azione personalizzata collegata chiude la criticità; scollegata, la criticità torna.
    await page.getByRole('button', { name: 'Aggiungi Azione Personalizzata' }).click();
    await page.getByLabel('Titolo intervento *').fill('Chiusura della doccia 12');
    await page.getByRole('group', { name: 'Criticità che questa azione risolve' }).getByRole('checkbox').check();
    await shot('personalizzata');
    await page.getByRole('button', { name: "Inserisci nell'elenco" }).click();
    await expect(panel).toHaveCount(0);
    await expect(alert.locator('section')).toHaveCount(0);
    const links = page.locator('#sec-azioni app-uncovered-findings details');
    await links.locator('summary').click();
    await links.locator('p', { hasText: 'doccia 12' }).getByRole('button', { name: 'Scollega' }).click();
    await expect(finding).toBeVisible();

    // Stesso elenco nella verifica finale, da cui si prescrive l'azione del catalogo.
    await page.locator('#survey-report [data-review]').click();
    const check = page.locator('app-final-report-check');
    await expect(check).toContainText('Bozza');
    const listed = check.locator('[data-finding="2:superamento-referti"]');
    await listed.scrollIntoViewIfNeeded();
    await shot('verifica');
    await expect(check).toContainText(/Misure mitiganti proposte e non approvate · \d/);
    await listed.getByRole('button', { name: /^Prescrivi AC-DIS-04/ }).click();
    await expect(listed).toHaveCount(0);
    await check.locator('header button').click();
    await expect(alert.locator('section')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

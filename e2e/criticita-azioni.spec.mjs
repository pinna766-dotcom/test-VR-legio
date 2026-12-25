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
    const panel = page.locator('#sec-azioni app-criticality-cards');
    const card2 = panel.locator('[data-card]').filter({ has: page.locator('[data-finding="2:superamento-referti"]') });
    const finding = card2.locator('[data-finding]');
    await expect(finding).toBeInViewport();
    await expect(finding).toContainText('1.200 UFC/L, doccia 12');
    await page.waitForTimeout(600);
    await shot('criticita');

    // Le misure mitiganti si approvano una per una e da sole non chiudono la criticità.
    const filters = card2.locator('[data-mitigation="AC-TERM-03"]');
    await card2.getByText(/^Proposte da approvare/).click();
    await filters.getByRole('button', { name: 'Approva per questa scheda' }).click();
    await expect(filters).toContainText('Approvata: compare nella relazione');
    await expect(card2).toContainText('Hai approvato solo una misura mitigante');
    await filters.scrollIntoViewIfNeeded();
    await shot('mitiganti');
    await filters.getByRole('button', { name: 'Togli dalla relazione' }).click();
    await expect(filters).not.toContainText('Approvata');

    // Un superamento è sempre grave: la gravità non si può cambiare.
    await expect(finding).toContainText('Gravità alta');
    await expect(finding.getByText('Cambia la gravità')).toHaveCount(0);
    await expect(card2).not.toHaveAttribute('data-managed');

    // Un'azione personalizzata collegata chiude la criticità; scollegata, la criticità torna.
    await page.getByRole('button', { name: 'Aggiungi Azione Personalizzata' }).click();
    await page.getByLabel('Titolo intervento *').fill('Chiusura della doccia 12');
    await page.getByRole('group', { name: 'Criticità che questa azione risolve' }).getByRole('checkbox').check();
    await shot('personalizzata');
    await page.getByRole('button', { name: "Inserisci nell'elenco" }).click();
    await expect(card2).toHaveAttribute('data-managed', '');
    await expect(alert.locator('section')).toHaveCount(0);
    if (!(await card2.evaluate((el) => el.open))) await card2.locator('summary').first().click();
    await card2.getByRole('button', { name: 'Scollega' }).click();
    await expect(card2).not.toHaveAttribute('data-managed');

    // Stesso elenco nella verifica finale, da cui si prescrive l'azione del catalogo.
    await page.locator('#survey-report [data-review]').click();
    const check = page.locator('app-final-report-check');
    await expect(check).toContainText('Bozza');
    const listed = check.locator('app-criticality-cards [data-card]').filter({ has: page.locator('[data-finding="2:superamento-referti"]') });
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

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }]]) {
  test(`la gravità decide se basta la misura mitigante su ${device}`, async ({ page }) => {
    const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${device}.png` }); };
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    await page.getByTitle('Menu Strumenti, Esportazioni e Utility').click();
    await page.getByRole('button', { name: /Carica Dati Demo/ }).click();
    await page.getByRole('button', { name: 'Tutte', exact: true }).first().click();
    const answer = page.locator('[id="fr-FR.AC.4"]');
    await answer.scrollIntoViewIfNeeded();
    await answer.getByRole('button', { name: 'No (+1)' }).click();
    await answer.getByPlaceholder('Motivazione tecnica...').fill('Bagno usato di rado');
    await answer.getByPlaceholder('Motivazione tecnica...').press('Tab');

    const panel = page.locator('#sec-azioni app-criticality-cards');
    const finding = panel.locator('[data-card]').filter({ has: page.locator('[data-finding="fr:FR.AC.4"]') });
    await finding.scrollIntoViewIfNeeded();
    await expect(finding).toContainText('Gravità bassa');
    await expect(page.getByRole('button', { name: 'Seleziona Consigliate (0)' })).toBeVisible();
    await shot('gravita-bassa');

    // Portata a media con un motivo, la mitigante non è più proposta come sufficiente.
    await finding.getByText('Cambia la gravità').click();
    await finding.locator('app-finding-severity select').selectOption('media');
    await expect(finding.getByRole('button', { name: 'Salva la gravità' })).toBeDisabled();
    await finding.getByLabel(/^Motivo/).fill('Reparto con ospiti fragili');
    await shot('gravita-modifica');
    await finding.getByRole('button', { name: 'Salva la gravità' }).click();
    await expect(finding).toContainText('Valutata dal tecnico: Reparto con ospiti fragili');
    await expect(finding.locator('[data-enough]')).toHaveCount(0);
    await finding.getByText('Cambia la gravità').click();
    await finding.getByRole('button', { name: 'Torna al criterio' }).click();

    await finding.locator('[data-enough="AC-TERM-02"]').click();
    await expect(finding).toHaveAttribute('data-managed', '');
    await expect(finding).toContainText('basta la misura mitigante approvata');
    await shot('gravita-gestite');

    // Bollitori: media; l'alternativa alla disinfezione basta solo con due motivi scritti.
    const boiler = page.locator('[id="fr-FR.AC.2"]');
    await boiler.scrollIntoViewIfNeeded();
    await boiler.getByRole('button', { name: 'No (+1)' }).click();
    await boiler.getByPlaceholder('Motivazione tecnica...').fill('Disinfezione semestrale non eseguita');
    await boiler.getByPlaceholder('Motivazione tecnica...').press('Tab');
    const tank = panel.locator('[data-card]').filter({ has: page.locator('[data-finding="fr:FR.AC.2"]') });
    await tank.scrollIntoViewIfNeeded();
    await expect(tank).toContainText('Gravità media');
    await expect(tank.locator('[data-enough]')).toHaveCount(0);
    await tank.getByText('Cambia la gravità').click();
    await tank.locator('app-finding-severity select').selectOption('bassa');
    await tank.getByLabel(/^Perché pulizia/).fill('Bollitore non svuotabile');
    await expect(tank.getByRole('button', { name: 'Salva la gravità' })).toBeDisabled();
    await tank.getByLabel(/^Perché l’effetto/).fill('Residuo controllato ogni giorno');
    await shot('gravita-bollitore');
    await tank.getByRole('button', { name: 'Salva la gravità' }).click();
    await expect(tank).toContainText('Residuo controllato ogni giorno');
    await tank.locator('[data-enough="AC-DIS-05"]').click();
    await expect(tank).toHaveAttribute('data-managed', '');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

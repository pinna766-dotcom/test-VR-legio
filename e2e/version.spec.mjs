import { expect, test } from '@playwright/test';
import { appVersion } from '../scripts/app-version.mjs';

for (const [device, viewport] of [['PC', { width: 1280, height: 900 }], ['smartphone', { width: 390, height: 844 }], ['smartphone stretto', { width: 360, height: 740 }]]) {
  test(`versione visibile accanto al nome su ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByLabel('Denominazione struttura').waitFor();
    const version = page.locator('#app-version');
    // Il «+» dipende dai file presenti al momento della build, quindi non si confronta.
    await expect(version).toContainText(appVersion().label.replace(/\+$/, ''));
    await expect(version).toBeInViewport({ ratio: 1 });
    const name = page.getByRole('heading', { name: 'LegionellaDVR Pro' });
    expect(await name.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    if (process.env.SHOTS) await page.locator('header.app-toolbar').screenshot({ path: `${process.env.SHOTS}/versione-${viewport.width}.png` });
  });
}

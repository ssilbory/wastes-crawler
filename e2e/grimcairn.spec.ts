import { expect, test } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit } from './barrow.ts';

test.use({ hasTouch: true, reducedMotion: 'reduce' });

for (const graphics of ['pixel', 'vector']) {
  test('Grimcairn above the town services in ' + graphics, async ({ page }, info) => {
    if (graphics === 'vector') {
      await page.addInitScript(
        (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
        { ...defaults.settings, graphics, textSize: 'large' },
      );
    }
    await page.goto('/');
    await page.getByRole('button', { name: /^New journey with the starter party/ }).click();
    await page.getByRole('button', { name: 'Begin the journey' }).click();
    await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
    await edit(page, "save.position = {col:17, row:4}; save.visited.push('17,4');");
    await page.getByRole('button', { name: 'Visit Grimcairn' }).tap();
    const heading = page.getByRole('heading', { level: 1, name: 'Grimcairn' });
    const inn = page.getByRole('tab', { name: 'Inn and healer' });
    await expect(heading).toBeVisible();
    const scene = heading.locator('svg[aria-hidden="true"]');
    await expect(scene).toHaveAttribute('viewBox', '0 0 320 72');
    expect(await scene.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    if (graphics === 'pixel') await expect(heading).toHaveScreenshot('grimcairn-desktop.png');
    if (graphics === 'vector') {
      await page.evaluate(() => {
        document.body.style.zoom = '1.25';
      });
      await expect(heading).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: info.outputPath('zoom.png') });
      await page.evaluate(() => {
        document.body.style.zoom = '';
      });
    }
    for (const [width, height] of [
      [320, 568],
      [667, 375],
      [568, 320],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(inn).toBeInViewport({ ratio: 1 });
      if (width === 320 && graphics === 'pixel')
        await expect(heading).toHaveScreenshot('grimcairn-phone.png');
      await page.screenshot({ path: info.outputPath('town-' + width + '.png') });
    }
    await inn.tap();
    const stay = page.getByRole('button', { name: /^Stay the night/ });
    // Place the button below the sticky party strip with room under its bottom edge.
    await stay.evaluate((el) => {
      el.scrollIntoView({ block: 'end' });
      el.closest('.town')?.scrollBy(0, 16);
    });
    await expect(stay).toBeInViewport({ ratio: 1 });
    await stay.tap({ trial: true });
    await page.screenshot({ path: info.outputPath('inn.png') });
    await inn.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Shop', exact: true })).toBeFocused();
  });
}

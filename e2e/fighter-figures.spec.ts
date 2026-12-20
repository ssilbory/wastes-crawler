import { expect, test, type Locator } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { pack } from './fight-harness.ts';

let built: Promise<string> | undefined;

async function checkCards(field: Locator) {
  const clipped = await field.locator('.slot:not(.empty)').evaluateAll((cards) =>
    cards
      .filter((c) => {
        const name = c.querySelector('.slot-name');
        const width = (selector: string) =>
          c.querySelector(selector)?.getBoundingClientRect().width ?? 0;
        return (
          !name ||
          name.scrollWidth > name.clientWidth + 1 ||
          c.scrollWidth > c.clientWidth + 1 ||
          width('.fighter-name') < 44 ||
          width('.hp-bar') < 30
        );
      })
      .map((c) => c.getAttribute('data-slot')),
  );
  expect(clipped).toEqual([]);
}

test.use({ hasTouch: true });
for (const graphics of ['pixel', 'vector']) {
  test('reads a crowded formation in ' + graphics, async ({ page }, testInfo) => {
    const body = await (built ??= pack('e2e/harness/formation.tsx'));
    await page.addInitScript(
      (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
      { ...defaults.settings, graphics },
    );
    await page.route('**/formation', (route) => route.fulfill({ contentType: 'text/html', body }));
    await page.goto('/formation');
    const field = page.locator('.battlefield');
    const actor = field.locator('[aria-current="step"]');
    await expect(actor.locator('.slot-name')).toHaveText('Lirael');
    await expect(
      actor.locator(graphics === 'pixel' ? 'canvas.figure' : 'svg.figure'),
    ).toBeVisible();
    await expect(field.locator('.far .reach-ranged')).toHaveCount(8);
    await expect(field.locator('.ally-flag')).toHaveCount(2);
    await expect(field.locator('.gone .conditions')).toHaveText('dead');
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [1280, 900],
      [1024, 576],
      [320, 568],
      [568, 320],
      [667, 375],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(actor.getByRole('img', { name: 'Current turn' })).toBeVisible();
      await checkCards(field);
      if (width === 1280) await field.screenshot({ path: testInfo.outputPath(graphics + '.png') });
      if (width === 320) {
        await field
          .locator('.near')
          .screenshot({ path: testInfo.outputPath(graphics + '-phone.png') });
        await page.getByRole('button', { name: /^Target Bristle/ }).tap();
        await expect(page.locator('output')).toHaveText('mount-0');
        await page.getByRole('button', { name: 'Target Snag' }).press('Enter');
        await expect(page.locator('output')).toHaveText('pc-0');
      }
    }
    await page.evaluate(() => {
      document.documentElement.dataset.textSize = 'large';
    });
    await page.setViewportSize({ width: 320, height: 568 });
    await checkCards(field);
    await field.locator('.near').screenshot({ path: testInfo.outputPath(graphics + '-large.png') });
  });
}

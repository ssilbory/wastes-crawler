import { expect, test } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit, startAtBarrow, WORLD_KEY } from './barrow.ts';

test.use({ hasTouch: true, reducedMotion: 'reduce' });
for (const graphics of ['pixel', 'vector']) {
  test(
    'inspects overlapping marks on a phone and walks only on request in ' + graphics,
    async ({ page }) => {
      await page.addInitScript(
        (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
        { ...defaults.settings, graphics, textSize: 'large' },
      );
      await startAtBarrow(page);
      await page.getByRole('button', { name: 'Enter The Old Barrow' }).tap();
      await edit(
        page,
        `const d=save.dungeon;
    d.seen[d.level]=Array.from({length:100},(_,i)=>(i%10)+','+Math.floor(i/10));
    d.traps[d.level]={'4,6':'noticed'};
    d.sensed[d.level]=['4,6','8,1','1,7'];`,
      );
      const preview = page.getByRole('button', { name: 'Expand dungeon map' });
      await expect(preview.locator('.furniture')).toHaveCount(0);
      await expect(preview.locator('[data-place="4,6"] .more-marks')).toHaveCount(1);
      const saved = () => page.evaluate((key) => localStorage.getItem(key), WORLD_KEY);
      const before = await saved();
      await page.setViewportSize({ width: 320, height: 568 });
      await preview.tap();
      const region = page.getByRole('region', { name: 'Automap' });
      const map = region.locator('svg.automap');
      const info = region.locator('.map-info');
      const action = region.getByRole('button', { name: 'Walk here' });
      const key = region.getByRole('button', { name: 'Key', exact: true });
      const trap = map.locator('[data-place="4,6"]');
      await expect(trap.locator('.trap')).toBeVisible();
      await trap.tap();
      await expect(info).toContainText('Trap');
      await expect(info).toContainText('A working of magic');
      await expect(action).toHaveCount(0);
      await expect(map.locator('[data-place="4,6"] .map-selection')).toBeVisible();
      await key.tap();
      await expect(region.getByRole('button', { name: /Trap/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await region.getByRole('button', { name: /Altar.*square.*north and 7 east/ }).tap();
      await expect(info).toContainText('Altar');
      await expect(info).toContainText('A working of magic');
      await expect(map.locator('[data-place="8,1"] .map-selection')).toBeVisible();
      if (graphics === 'pixel') await expect(region).toHaveScreenshot('inspected.png');
      for (const [width, height] of [
        [568, 320],
        [667, 375],
        [1024, 576],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(action).toBeInViewport({ ratio: 1 });
        await expect(region.getByRole('button', { name: 'Close map' })).toBeInViewport({
          ratio: 1,
        });
        await expect(map.locator('[data-place="8,1"]')).toBeInViewport({ ratio: 1 });
      }
      await region
        .getByRole('button', { name: /A working of magic.*1 square north/ })
        .press('Enter');
      await expect(map.locator('[data-place="1,7"] .map-selection')).toBeVisible();
      await page.keyboard.press('w');
      expect(await saved()).toEqual(before);
      await action.tap();
      await expect(region).toHaveCount(0);
      await expect
        .poll(async () => JSON.parse((await saved()) as string).dungeon.at)
        .toEqual({ x: 1, y: 7 });
    },
  );
}

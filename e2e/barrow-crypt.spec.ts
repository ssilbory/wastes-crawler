import { expect, test } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit, startAtBarrow } from './barrow.ts';

test.use({ viewport: { width: 1024, height: 576 }, hasTouch: true, reducedMotion: 'reduce' });

for (const graphics of ['pixel', 'vector']) {
  test(
    'keeps the Barrow fixed through turns and reloads in ' + graphics,
    async ({ page }, info) => {
      await page.addInitScript(
        (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
        { ...defaults.settings, graphics, flicker: 'off', textSize: 'large' },
      );
      await startAtBarrow(page);
      await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
      const view = page.getByRole('img', { name: 'Dungeon view' });
      const turn = page.getByRole('button', { name: 'Turn left', exact: true });
      await expect(view).toBeInViewport({ ratio: 1 });
      const entrance = await view.screenshot({
        animations: 'disabled',
        path: info.outputPath('entry.png'),
      });
      await turn.tap();
      await page.keyboard.press('d');
      await expect(view).toHaveScreenshot('entry-' + graphics + '.png');
      expect(await view.screenshot({ animations: 'disabled' })).toEqual(entrance);
      for (const key of 'wwwwwwa') await page.keyboard.press(key);
      await expect(page.locator('.world-bar')).toContainText('facing west');
      await expect(view).toHaveScreenshot('first-turn-' + graphics + '.png');
      await page.reload();
      await page.getByRole('button', { name: 'Continue journey' }).click();
      await expect(view).toHaveScreenshot('first-turn-' + graphics + '.png');
      for (const [width, height] of [
        [1920, 1080],
        [768, 1024],
        [320, 568],
        [568, 320],
        [667, 375],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(view).toBeInViewport({ ratio: 1 });
        await expect(turn).toBeInViewport({ ratio: 1 });
        const map = await page.getByRole('button', { name: 'Expand dungeon map' }).boundingBox();
        const scene = await view.boundingBox();
        const bar = await page.locator('.world-bar').boundingBox();
        if (!map || !scene || !bar) throw new Error('Dungeon scene did not render');
        const gap = map.y - (bar.y + bar.height);
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThanOrEqual(10);
        expect(map.x + map.width).toBeCloseTo(bar.x + bar.width, 0);
        expect(map.x).toBeGreaterThan(scene.x + scene.width * 0.65);
        expect(map.width).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: info.outputPath('turn-' + width + '.png') });
      }
      await edit(page, 'Object.assign(save.light,{lit:null,torch:0,kitTorches:0});');
      await expect(view).toContainText('Pitch dark');
      await expect(view.locator('.furniture, .panel-wall, .scene canvas')).toHaveCount(0);
    },
  );
}

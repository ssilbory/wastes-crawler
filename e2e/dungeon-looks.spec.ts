import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { checkAtmosphere } from './atmosphere.ts';
import { expect, test } from '@playwright/test';
import { edit, startAtBarrow } from './barrow.ts';

// The six dungeon looks (docs/presentation-plan.md, Dungeon looks), each at a dungeon's entrance.
test.use({ viewport: { width: 1440, height: 900 } });

const LOOKS = [
  ['crypt', 'wardens-sepulchre', 'sepulchre-wards', 0, 0, 'e'],
  ['keep', 'ashgate-keep', 'ashgate-ward', 4, 9, 'n'],
  ['waterworks', 'mire-vats', 'vats-pens', 0, 7, 'n'],
  ['mine', 'karsh-mines', 'karsh-mines-1', 1, 6, 'e'],
  ['library', 'night-archive', 'archive-stacks', 0, 0, 's'],
  ['shrine', 'ember-shrine', 'shrine-nave', 0, 0, 'e'],
] as const;

for (const [style, dungeon, level, x, y, facing] of LOOKS) {
  test(`draws the ${style} look at the entrance of ${dungeon}`, async ({ page }) => {
    await startAtBarrow(page);
    await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
    await edit(
      page,
      `Object.assign(save.dungeon, {
         dungeon: '${dungeon}', level: '${level}', at: { x: ${x}, y: ${y} }, facing: '${facing}',
       });`,
    );
    const view = page.getByRole('img', { name: 'Dungeon view' });
    await expect(view).toBeVisible();
    await expect(view).toHaveScreenshot(`look-${style}.png`);
    if (style === 'waterworks') await checkAtmosphere(page, view, style);
  });
}

test.describe('returning to a dungeon entrance', () => {
  test.use({ hasTouch: true, reducedMotion: 'reduce' });
  for (const graphics of ['pixel', 'vector']) {
    for (const [style, dungeon, level, x, y, facing] of LOOKS.slice(1)) {
      test(`${style} survives turns and a reload in ${graphics}`, async ({ page }, info) => {
        await page.addInitScript(
          (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
          { ...defaults.settings, graphics, flicker: 'off', textSize: 'large' },
        );
        await startAtBarrow(page);
        await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
        await edit(
          page,
          `Object.assign(save.dungeon, ${JSON.stringify({ dungeon, level, at: { x, y }, facing })});`,
        );
        const view = page.getByRole('img', { name: 'Dungeon view' });
        const turn = page.getByRole('button', { name: 'Turn left', exact: true });
        const entry = await view.screenshot({ path: info.outputPath('entry.png') });
        await turn.tap();
        for (const key of 'aaddd') await page.keyboard.press(key);
        expect(await view.screenshot()).toEqual(entry);
        await page.reload();
        await page.getByRole('button', { name: 'Continue journey' }).click();
        expect(await view.screenshot()).toEqual(entry);
        if (graphics === 'vector')
          await expect(view).toHaveScreenshot('look-' + style + '-vector.png');
        for (const [width, height] of [
          [1024, 576],
          [320, 568],
          [568, 320],
          [667, 375],
        ] as const) {
          await page.setViewportSize({ width, height });
          await expect(view).toBeInViewport({ ratio: 1 });
          await expect(turn).toBeInViewport({ ratio: 1 });
          const scene = await view.boundingBox();
          const map = await page.getByRole('button', { name: 'Expand dungeon map' }).boundingBox();
          const controls = await page.locator('.dungeon-controls').boundingBox();
          if (!scene || !map || !controls) throw new Error('Missing dungeon controls');
          expect(scene.height).toBeGreaterThanOrEqual(44);
          expect(map.y + map.height).toBeLessThanOrEqual(controls.y);
          await page.screenshot({ path: info.outputPath(String(width) + '.png') });
        }
      });
    }
  }
});

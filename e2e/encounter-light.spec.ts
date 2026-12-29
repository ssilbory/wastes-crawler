import { expect, test, type Locator } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit, startAtBarrow } from './barrow.ts';

test.use({
  viewport: { width: 1280, height: 850 },
  reducedMotion: 'no-preference',
  hasTouch: true,
});

const scenes = {
  barrow: {},
  channel: { dungeon: 'mire-vats', level: 'vats-pens', at: { x: 0, y: 7 }, facing: 'n' },
  shrine: { dungeon: 'ember-shrine', level: 'shrine-nave', at: { x: 0, y: 0 }, facing: 'e' },
};

async function pose(view: Locator, time: number) {
  return view.evaluate((el, ms) => {
    for (const animation of el.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = ms;
    }
    // The artwork ends at its local origin even when the PNG has transparent padding.
    const art = el.querySelector<SVGImageElement>('.encounter-art');
    const matrix = art?.getScreenCTM();
    if (!matrix) throw new Error('Missing trooper');
    return { foot: matrix.f, height: matrix.d };
  }, time);
}

for (const graphics of ['pixel', 'vector']) {
  for (const [name, location] of Object.entries(scenes)) {
    test(`keeps a breathing foe planted in the ${name} in ${graphics}`, async ({ page }) => {
      await page.addInitScript(
        (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
        { ...defaults.settings, graphics, flicker: 'normal' },
      );
      await startAtBarrow(page);
      await page.getByRole('button', { name: 'Enter The Old Barrow' }).tap();
      await edit(
        page,
        `
        Object.assign(save.dungeon, ${JSON.stringify(location)});
        save.encounter = {
          enemies: [['beastman-trooper']], nature: 'hostile', reaction: 'expected',
          parleyed: false, captive: null, offer: null, quest: null, hostile: true, spotted: false,
          text: 'A trooper blocks the way.',
        };`,
      );
      const view = page.getByRole('img', { name: 'Dungeon view' });
      const art = view.locator('.encounter-art');
      await expect(art).toHaveCSS('animation-name', 'foe-breathe');
      await expect(page.locator('.threat')).not.toContainText('Weighing');
      const pixel = graphics === 'pixel';
      const flicker = view.locator(pixel ? '.frame-1' : '.glow');
      await expect(flicker).toHaveCSS('animation-name', pixel ? 'px-flicker-1' : 'torch-flicker');
      await expect(view.locator('.foe > ellipse')).toHaveCount(pixel ? 0 : 2);
      const first = await pose(view, 100);
      const next = await pose(view, 1250);
      expect(next.foot).toBeCloseTo(first.foot);
      expect(next.height).toBeLessThan(first.height);
      if (pixel && name !== 'barrow') {
        await expect(view).toHaveScreenshot(name + '-light.png', { animations: 'allow' });
      }

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(art).toHaveCSS('animation-name', 'none');
      await expect(flicker).toHaveCSS('animation-name', 'none');
      await expect(view.locator('.atmosphere canvas:visible')).toHaveCount(0);
      await page.setViewportSize({ width: 568, height: 320 });
      const still = name + '-' + graphics + '-still.png';
      await expect(view).toHaveScreenshot(still, { threshold: 0.05 });
      await page.reload();
      await page.getByRole('button', { name: 'Continue journey' }).tap();
      await expect(art).toBeVisible();
      await expect(page.locator('.threat')).not.toContainText('Weighing');
      await expect(view).toHaveScreenshot(still, { threshold: 0.05 });
    });
  }
}

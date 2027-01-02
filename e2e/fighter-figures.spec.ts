import { expect, test, type Locator } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { pack } from './fight-harness.ts';

let built: Promise<string> | undefined;

async function checkCards(field: Locator) {
  const clipped = () =>
    field.locator('.slot:not(.empty)').evaluateAll((cards) =>
      cards
        .filter((c) => {
          const name = c.querySelector('.slot-name');
          // The least of a card with a picture beside two letters and a place.
          const small = c.closest('[data-cards="token"]') !== null;
          const width = (selector: string) =>
            c.querySelector(selector)?.getBoundingClientRect().width ?? 0;
          return (
            !name ||
            name.scrollWidth > name.clientWidth + 1 ||
            c.scrollWidth > c.clientWidth + 1 ||
            width('.fighter-name') < (small ? 24 : 44) ||
            width('.hp-bar') < (small ? 24 : 30)
          );
        })
        .map((c) => c.getAttribute('data-slot')),
    );
  // The cards are sized within a frame of the window.
  await expect.poll(clipped).toEqual([]);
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
    await expect(field.locator('.gone .figure')).toHaveCSS('animation-name', 'none');
    await expect(actor.locator('.figure')).toHaveCSS('animation-name', 'idle-shift');
    const wolf = field.locator('[data-slot="foe-0-1"] .figure');
    const flyer = field.locator('[data-slot="foe-0-7"] .figure');
    await expect(wolf).toHaveCSS('animation-name', 'idle-breathe');
    await expect(flyer).toHaveCSS('animation-name', 'idle-hover');
    await expect(flyer).toHaveCSS(
      'animation-timing-function',
      graphics === 'pixel' ? 'steps(3)' : 'ease-in-out',
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    const labelBoxes = () =>
      field
        .locator('.slot-name,.hp-bar')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
    const boxes = await labelBoxes();
    // Hold each pose at its peak, accounting for its staggered start.
    await field.evaluate((el) => {
      for (const a of el.getAnimations({ subtree: true })) {
        if (!(a instanceof CSSAnimation) || !a.effect) continue;
        const timing = a.effect.getComputedTiming();
        const peak =
          a.animationName === 'idle-hover' ? 0.5 : a.animationName === 'idle-shift' ? 0.54 : 0.36;
        a.pause();
        a.currentTime = (timing.delay ?? 0) + Number(timing.duration) * (1 + peak);
      }
    });
    const top = () => flyer.evaluate((node) => node.getBoundingClientRect().top);
    const raised = await top();
    await expect(wolf).not.toHaveCSS('transform', 'none');
    await expect(actor.locator('.figure')).not.toHaveCSS('transform', 'none');
    await field.screenshot({ path: testInfo.outputPath(graphics + '-moving.png') });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(flyer).toHaveCSS('animation-name', 'none');
    expect((await top()) - raised).toBeCloseTo(3);
    expect(await labelBoxes()).toEqual(boxes);
    await field.screenshot({ path: testInfo.outputPath(graphics + '-still.png') });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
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

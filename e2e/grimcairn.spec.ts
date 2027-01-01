import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit, WORLD_KEY } from './barrow.ts';
import { goTo, openTown } from './town-tabs.ts';

test.use({ hasTouch: true, reducedMotion: 'reduce' });

async function visitGrimcairn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^New journey with the starter party/ }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  await edit(page, "save.position = {col:17, row:4}; save.visited.push('17,4');");
  await page.getByRole('button', { name: 'Visit Grimcairn' }).tap();
  return page.getByRole('heading', { level: 1, name: 'Grimcairn' });
}

for (const graphics of ['pixel', 'vector']) {
  test('Grimcairn above the town services in ' + graphics, async ({ page }, info) => {
    if (graphics === 'vector') {
      await page.addInitScript(
        (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
        { ...defaults.settings, graphics, textSize: 'large' },
      );
    }
    const heading = await visitGrimcairn(page);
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
      await expect(openTown(page)).toBeInViewport({ ratio: 1 });
      await goTo(page, 'Town');
      if (width === 320 && graphics === 'pixel')
        await expect(page.locator('.town-panorama')).toHaveScreenshot('grimcairn-phone.png');
      await page.screenshot({ path: info.outputPath('town-' + width + '.png') });
    }
    await goTo(page, 'Inn and healer', 'Inn');
    const stay = page.getByRole('button', { name: /^Stay the night/ });
    await expect(stay).toBeInViewport({ ratio: 1 });
    await stay.tap({ trial: true });
    await page.screenshot({ path: info.outputPath('inn.png') });
    await page.setViewportSize({ width: 1280, height: 720 });
    const inn = page.getByRole('tab', { name: 'Inn and healer' });
    await inn.tap();
    await inn.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Shop', exact: true })).toBeFocused();
  });
}

test('the pilgrim climbs through drifting mist and returns with a different party', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const heading = await visitGrimcairn(page);
  const scene = page.locator('.town-panorama');
  const pilgrim = scene.locator('.cairn-pilgrim');
  const mist = scene.locator('.pass-mist');
  const save = () => page.evaluate((key) => localStorage.getItem(key), WORLD_KEY);
  const frame = async (time: number) => {
    await scene.evaluate((el, ms) => {
      for (const animation of el.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = ms;
      }
    }, time);
    await heading.screenshot({
      path: info.outputPath('frame-' + time + '.png'),
      animations: 'allow',
    });
    return {
      feet: await pilgrim.evaluate((el) => el.getBoundingClientRect().bottom),
      mist: await mist.evaluate((el) => getComputedStyle(el).transform),
    };
  };
  await expect(pilgrim).toHaveCSS('animation-name', 'climb');
  const before = await save();
  expect(before).toBeTruthy();
  const low = await frame(0);
  const high = await frame(1920);
  expect(high.feet).toBeLessThan(low.feet);
  expect(high.mist).not.toBe(low.mist);
  await expect(pilgrim).toHaveCSS('opacity', '1');
  await frame(6400);
  await expect(pilgrim).toHaveCSS('opacity', '0');
  // At the loop boundary the hood should enter from below the frame.
  await frame(14080);
  const bottom = await scene.evaluate((el) => el.getBoundingClientRect().bottom);
  expect(await pilgrim.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(
    bottom,
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(heading).toHaveScreenshot('grimcairn-desktop.png');
  expect(await save()).toBe(before);

  const party = page.getByRole('region', { name: 'Party', exact: true }).getByRole('listitem');
  await expect(party).toHaveCount(6);
  await page.getByRole('tab', { name: 'Tavern' }).click();
  await page.getByRole('button', { name: 'Leave at the tavern' }).first().click();
  await page.getByRole('button', { name: 'Back to the map' }).click();
  await page.getByRole('button', { name: 'Visit Grimcairn' }).tap();
  await expect(party).toHaveCount(5);
  await expect(heading).toHaveScreenshot('grimcairn-desktop.png');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await frame(0)).toEqual(low);
  await page.setViewportSize({ width: 320, height: 568 });
  await goTo(page, 'Town');
  await frame(960);
  await expect(pilgrim).toBeInViewport({ ratio: 1 });
  const name = await heading.locator('span').evaluate((el) => el.getBoundingClientRect().right);
  expect(await pilgrim.evaluate((el) => el.getBoundingClientRect().left)).toBeGreaterThan(name);
});

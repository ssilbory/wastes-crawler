import { expect, test, type Page } from '@playwright/test';
import { WORLD_KEY } from './barrow.ts';
import { at, hike, press, ready, saved, settled, traveler, zoomIn } from './trips.ts';

// Presentation F6c: lit windows after dark, and the Borderlands' mist at night and in the morning.
const visited: string[] = [];
for (let col = 2; col < 9; col++) for (let row = 7; row < 11; row++) visited.push(`${col},${row}`);
const party = { position: at(5, 9), visited };

/** Changes the save and opens it again; the save as it stands after. */
async function reopen(page: Page, change: object) {
  await page.evaluate(
    ([key, edits]) => {
      const save = JSON.parse(localStorage.getItem(key) as string);
      localStorage.setItem(key, JSON.stringify(Object.assign(save, edits)));
    },
    [WORLD_KEY, change] as const,
  );
  await page.reload();
  await press(page, 'Continue journey');
  await expect(page.locator('.hex .party')).toHaveCount(1);
  return saved(page);
}

/** The same close view of the town, the road and the fog whatever the readouts' height. */
async function closeIn(page: Page) {
  const fit = page.getByRole('button', { name: 'Fit', exact: true });
  if (await fit.isEnabled()) await fit.click();
  await zoomIn(page);
  await zoomIn(page);
  await page.mouse.move(0, 0);
}

/** How many towns are lit, whether mist hangs, and how many animations run on the map. */
const sky = (page: Page) =>
  page.evaluate(() => ({
    halos: document.querySelectorAll('.town-halo').length,
    mist: document.querySelectorAll('.overland-sky .mist').length,
    moving: document.getAnimations().map((a) => (a as CSSAnimation).animationName),
  }));
const map = (page: Page) => page.locator('.map-wrap');
const DARK = { halos: 0, mist: 0, moving: [] };

test('lights and mists the same view by the quarter, in the Borderlands alone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await ready(page, party);
  const shown = [
    ['morning', { halos: 0, mist: 1, moving: ['mist-drift'] }],
    ['day', DARK],
    ['evening', { ...DARK, halos: 1 }],
    ['night', { halos: 1, mist: 1, moving: ['mist-drift'] }],
  ] as const;
  for (const [quarter, [name, look]] of shown.entries()) {
    const before = await reopen(page, { quarter });
    expect(await sky(page)).toEqual(look);
    await expect(page.locator('.overland-sky, .pixel-fog')).toHaveCount(name === 'day' ? 0 : 2);
    await closeIn(page);
    await expect(map(page)).toHaveScreenshot(`sky-${name}.png`);
    expect(await saved(page)).toBe(before);
  }
  // Known land in a region with no weather, and no town among it.
  await reopen(page, { region: 'dark-lands', quarter: 3 });
  expect(await sky(page)).toEqual(DARK);
});

test('keeps the smooth chart and the west-up phone lit, and still for reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await ready(page, { ...party, quarter: 3 }, 'vector');
  expect(await sky(page)).toEqual({ halos: 1, mist: 1, moving: ['mist-drift'] });
  await expect(page.locator('.town-lights')).toHaveCount(1);
  await closeIn(page);
  await expect(map(page)).toHaveScreenshot('sky-night-smooth.png');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await sky(page)).toEqual({ halos: 1, mist: 1, moving: [] });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('.hex-map')).toHaveAttribute('data-west-up', 'true');
  expect(await sky(page)).toEqual({ halos: 1, mist: 1, moving: ['mist-drift-west-up'] });
  await closeIn(page);
  await page.locator('[data-hex="4,8"]').evaluate((hex) => hex.scrollIntoView({ block: 'center' }));
  await expect(map(page)).toHaveScreenshot('sky-night-west-up.png');
});

test('pools the light under the town’s icon west-up, with the party in town', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await ready(page, { position: at(3, 8), visited, quarter: 3 }, 'vector');
  await expect(page.locator('.hex-map')).toHaveAttribute('data-west-up', 'true');
  await expect(page.locator('[data-hex="3,8"] .party')).toHaveCount(1);
  const middle = async (part: string) => {
    const box = await page.locator(part).boundingBox();
    if (!box) throw new Error(`${part} isn't drawn`);
    return { ...box, cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  };
  const icon = await middle('.place-icon.site');
  const halo = await middle('.town-halo');
  // Pixel snapping moves the halo by up to half a map pixel.
  expect(Math.abs(halo.cx - icon.cx)).toBeLessThan(icon.width / 8);
  expect(halo.cy).toBeGreaterThan(icon.cy);
  expect(halo.cy).toBeLessThan(icon.y + icon.height);
});

test('shows the hour a trip ends at from its first step, and after a reload', async ({ page }) => {
  await ready(page, { destination: at(9, 11), quarter: 2 });
  expect(await sky(page)).toEqual({ ...DARK, halos: 1 });
  // The plan at this hour is to camp.
  await page.keyboard.press('h');
  await hike(page);
  const after = await saved(page);
  expect(JSON.parse(after)).toMatchObject({ quarter: 3, position: at(5, 9) });
  await expect(traveler(page)).toHaveCount(1);
  await expect(page.locator('.hex-map .party')).toHaveCount(1);
  const night = { halos: 1, mist: 1, moving: ['mist-drift'] };
  expect(await sky(page)).toEqual(night);
  // One marker, drawn after the mist, the fog and the trail.
  expect(
    await page.locator('.hex-map').evaluate((el) => {
      const order = [...el.querySelectorAll('.mist, .pixel-fog, .travel-trail, .pixel-party')];
      return order.map((part) => part.classList[0]);
    }),
  ).toEqual(['mist', 'pixel-fog', 'travel-trail', 'pixel-party']);
  await page.clock.runFor(1500);
  await settled(page, '5,9');
  expect(await saved(page)).toBe(after);
  await page.reload();
  await press(page, 'Continue journey');
  expect(await sky(page)).toEqual(night);

  // On past the night and the next day, to its evening.
  await press(page, 'Travel on');
  expect(JSON.parse(await saved(page))).toMatchObject({ day: 1, quarter: 2 });
  await expect(traveler(page)).toHaveCount(1);
  expect(await sky(page)).toEqual({ ...DARK, halos: 1 });
});

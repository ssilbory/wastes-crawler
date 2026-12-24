import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { createRng } from '../src/rules/rng.ts';
import { startAtBarrow, WORLD_KEY } from './barrow.ts';

const at = (col: number, row: number) => ({ col, row });
const known: string[] = [];
for (let col = 0; col < 14; col++) for (let row = 6; row < 13; row++) known.push(`${col},${row}`);

/** Snag and Grukk back in Rubblegate over known land, with the clock stopped before they set off. */
async function ready(page: Page, change: object, graphics = 'pixel') {
  await page.addInitScript(
    (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
    { ...defaults.settings, graphics },
  );
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await startAtBarrow(page);
  await page.evaluate(
    ([key, visited, edits]) => {
      const save = JSON.parse(localStorage.getItem(key) as string);
      Object.assign(save, { position: { col: 3, row: 8 }, visited }, edits);
      localStorage.setItem(key, JSON.stringify(save));
    },
    [WORLD_KEY, known, { rng: createRng('t1').state(), ...change }] as const,
  );
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await expect(page.locator('.hex .party')).toHaveCount(1);
  // A fixed time keeps the frames, and so the step bob, the same on every run.
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
}

const saved = (page: Page) => page.evaluate((k) => localStorage.getItem(k) as string, WORLD_KEY);
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const hike = (page: Page) => press(page, 'Hike for the quarter');
const zoomIn = (page: Page) => press(page, 'Zoom in');
const traveler = (page: Page) => page.locator('.traveler');

/** The one marker stands settled on a hex, with nothing playing. */
async function settled(page: Page, key: string) {
  await expect(page.locator('.traveler, .travel-trail, .arrival-pulse')).toHaveCount(0);
  await expect(page.locator('.hex-map .party')).toHaveCount(1);
  await expect(page.locator(`[data-hex="${key}"] .party`)).toHaveCount(1);
}

test('plays back a partial hike and leaves the route ahead on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, { destination: at(7, 9) });
  await zoomIn(page);
  await zoomIn(page);
  await hike(page);
  await page.mouse.move(0, 0);
  const after = await saved(page);
  expect(JSON.parse(after).position).toEqual(at(5, 8));
  await expect(traveler(page)).toHaveAttribute('data-stop', '5,8');
  await expect(traveler(page)).toHaveAttribute('data-form', 'foot');
  await expect(page.locator('.hex-map .party')).toHaveCount(1);
  await expect(page.locator('.hex.route')).toHaveCount(2);
  await expect(page.locator('.hex.destination')).toHaveAttribute('data-hex', '7,9');
  const start = await traveler(page).boundingBox();
  await page.clock.runFor(260);
  const middle = await traveler(page).boundingBox();
  await expect(page.locator('.map-wrap')).toHaveScreenshot('hike-phone.png');
  expect(await saved(page)).toBe(after);
  await page.clock.runFor(300);
  const stop = await traveler(page).boundingBox();
  if (!start || !middle || !stop) throw new Error('Missing traveler');
  expect(start.x).toBeLessThan(middle.x);
  expect(middle.x).toBeLessThan(stop.x);
  // The trail outlasts the walk, fading.
  const fade = Number(await page.locator('.travel-trail').getAttribute('opacity'));
  expect(fade).toBeGreaterThan(0);
  expect(fade).toBeLessThan(1);
  await page.clock.runFor(600);
  await settled(page, '5,8');
  const rest = await page.locator('.pixel-party').boundingBox();
  expect(rest?.x).toBeCloseTo(stop.x, 1);
  expect(rest?.y).toBeCloseTo(stop.y, 1);
  await expect(page.locator('.hex.route')).toHaveCount(2);
  expect(await saved(page)).toBe(after);
});

test('fits days of travel into 1500 ms and says at once why they ended', async ({ page }) => {
  await ready(page, { destination: at(10, 11) });
  await page.keyboard.press('g');
  await expect(page.locator('.exploration-feedback')).toHaveText('The party arrives.');
  await expect(traveler(page)).toHaveAttribute('data-stop', '10,11');
  const after = await saved(page);
  expect(JSON.parse(after)).toMatchObject({ day: 1, position: at(10, 11) });
  await page.clock.runFor(900);
  await expect(traveler(page)).toHaveCount(1);
  await page.clock.runFor(600);
  await settled(page, '10,11');
  expect(await saved(page)).toBe(after);
  await expect(page.locator('.exploration-feedback')).toHaveText('The party arrives.');
});

test('stops for any new input and follows only the latest order', async ({ page }) => {
  await ready(page, { destination: at(10, 11) });
  await hike(page);
  await page.clock.runFor(200);
  await expect(traveler(page)).toHaveAttribute('data-stop', '5,8');
  await page.keyboard.press('q');
  await expect(traveler(page)).toHaveCount(1);
  await expect(traveler(page)).toHaveAttribute('data-stop', '7,9');
  // A held key's repeats belong to the order already given.
  await page.evaluate(() =>
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'q', repeat: true, bubbles: true }),
    ),
  );
  await expect(traveler(page)).toHaveCount(1);
  await page.keyboard.press('Shift');
  await settled(page, '7,9');

  await page.evaluate(
    (k) => localStorage.setItem('kept', localStorage.getItem(k) as string),
    WORLD_KEY,
  );
  const again = async () => {
    await page.reload();
    await press(page, 'Continue journey');
    await page.clock.runFor(200);
  };
  for (const [stop, target] of [
    ['pointerdown', '[data-hex="3,8"]'],
    ['click', '.zoom-controls button:enabled'],
    ['click', '[data-hex="3,8"]'],
  ] as const) {
    await page.evaluate(
      (k) => localStorage.setItem(k, localStorage.getItem('kept') as string),
      WORLD_KEY,
    );
    await again();
    await press(page, 'Travel on');
    await expect(traveler(page)).toHaveCount(1);
    await page.clock.runFor(100);
    // Assistive technology may send a click with no press before it.
    await page.locator(target).first().dispatchEvent(stop);
    await expect(traveler(page)).toHaveCount(0);
  }
  await expect(page.locator('.hex.destination')).toHaveAttribute('data-hex', '3,8');
});

test('ends when the map turns west-up and never plays again', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, { destination: at(7, 9) });
  await hike(page);
  await page.clock.runFor(150);
  await expect(traveler(page)).toHaveCount(1);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('.hex-map')).toHaveAttribute('data-west-up', 'true');
  await settled(page, '5,8');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.locator('.hex-map')).not.toHaveAttribute('data-west-up', 'true');
  await page.clock.runFor(100);
  await settled(page, '5,8');
});

test('keeps a rider upright and under the names on the west-up chart', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const boar = (n: number) => ({
    id: 'mount-' + n,
    type: 'war-boar',
    name: 'Boar ' + n,
    hp: 9,
    maxHp: 9,
    rider: 'm-' + n,
    inventory: [],
  });
  await ready(page, {
    position: at(5, 9),
    destination: at(1, 7),
    mounts: [boar(0), boar(1)],
    rumors: ['old-barrow'],
  });
  await zoomIn(page);
  await zoomIn(page);
  await hike(page);
  await page.mouse.move(0, 0);
  await expect(traveler(page)).toHaveAttribute('data-form', 'rider');
  await expect(traveler(page)).toHaveAttribute('data-stop', '3,8');
  await page.clock.runFor(260);
  await expect(traveler(page)).toHaveAttribute('transform', /rotate\(-90\)$/);
  expect(
    await page.locator('.hex-map').evaluate((map) => {
      const [marker, name] = [map.querySelector('.traveler'), map.querySelector('.site-name')];
      return Boolean(
        marker && name && marker.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }),
  ).toBe(true);
  await expect(page.locator('.map-wrap')).toHaveScreenshot('rider-west-up.png');
  await page.clock.runFor(1300);
  await settled(page, '3,8');
  await expect(page.locator('.hex .party')).toHaveAttribute('href', '#hi-rider');
});

test('shows no playback with reduced motion, and ends one if it is asked for', async ({ page }) => {
  await ready(page, { destination: at(10, 11) });
  await hike(page);
  await expect(traveler(page)).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settled(page, '5,8');
  await hike(page);
  await settled(page, '7,9');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.runFor(100);
  await settled(page, '7,9');
});

test('hands over to an encounter with no playback before or after', async ({ page }) => {
  await ready(page, { destination: at(10, 11), rng: createRng('t0').state() });
  await press(page, 'Travel on');
  const meeting = page.getByRole('dialog', { name: 'Encounter' });
  await expect(meeting).toBeVisible();
  await settled(page, '7,9');
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    Object.assign(save.encounter, { hostile: false });
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await press(page, 'Continue journey');
  await meeting.getByRole('button', { name: 'Let them pass' }).click();
  await expect(meeting).toHaveCount(0);
  await page.clock.runFor(100);
  await settled(page, '7,9');
});

for (const graphics of ['pixel', 'vector'])
  test('rolls a coach into town, where the party gets down, in ' + graphics, async ({ page }) => {
    const path = [17, 18, 19, 20].map((col) => at(col, 8));
    const coach = { route: 'west-road', to: 'eastmarch', path, checkedDay: 0 };
    await ready(page, { position: at(16, 8), visited: [...known, '16,8'], coach }, graphics);
    await expect(page.locator('.hex .party')).toHaveAttribute('href', '#hi-coach');
    await press(page, 'Ride on');
    await expect(traveler(page)).toHaveAttribute('data-form', 'coach');
    await expect(traveler(page)).toHaveAttribute('data-stop', '20,8');
    await expect(page.locator('.hex-map .party')).toHaveCount(1);
    await page.clock.runFor(1500);
    await settled(page, '20,8');
    await expect(page.locator('.hex .party')).toHaveAttribute('href', '#hi-party');
  });

test('forgets the trip on leaving the map or reloading', async ({ page }) => {
  await ready(page, { position: at(5, 8), destination: at(1, 7) });
  await hike(page);
  await expect(traveler(page)).toHaveAttribute('data-stop', '3,8');
  await press(page, 'Visit Rubblegate');
  await expect(page.locator('.hex-map')).toHaveCount(0);
  await press(page, 'Back to the map');
  await page.clock.runFor(100);
  await settled(page, '3,8');
  await hike(page);
  await expect(traveler(page)).toHaveAttribute('data-stop', '1,7');
  const after = await saved(page);
  await page.reload();
  await press(page, 'Continue journey');
  await page.clock.runFor(100);
  await settled(page, '1,7');
  expect(await saved(page)).toBe(after);
});

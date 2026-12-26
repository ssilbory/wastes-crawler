import { expect, test, type Page } from '@playwright/test';
import { seedRoster, TWELVE } from './chrome-fighters.ts';
import { ANA, button, LONG, pass, round, stopClock, wait } from './chrome-turns.ts';
import { openFight } from './fight-harness.ts';

// A Chrome fight with vehicles on a phone: the range bands while they are still to come, and what
// it says once everyone has acted.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const field = (page: Page) => page.locator('.battle-field');
const ends = async (page: Page, turns: number) => {
  for (let n = 0; n < turns; n++) await button(page, 'End turn').tap();
};

for (const [width, height] of [
  [844, 390],
  [667, 375],
] as const)
  test(`shows names, not tags, in a crowded fight at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openFight(page, 'wheels', TWELVE);
    await ends(page, 2);
    const last = page.getByRole('region', { name: 'Foes' }).getByRole('button').last();
    await expect(last).toContainText('Gang Member');
    await expect(last.getByText('Gang Member')).toBeVisible();
    await expect(field(page).locator('.bf-token').first()).toBeHidden();
  });

test('plays a compact volley in sequence and keeps the last result with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openFight(page, 'wheels', TWELVE);
  await ends(page, 1);
  const volley = page.locator('.bf-chip .fx:has(.float + .float)').first();
  const first = volley.locator('.float').first();
  await expect(first).toHaveCSS('animation-name', 'compact-result');
  await expect(first).toHaveCSS('display', 'block');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(first).toBeHidden();
  await expect(volley.locator('.float:visible')).toHaveCount(1);
  await expect(volley.locator('.float').last()).toBeInViewport({ ratio: 1 });
});

test('dips the lamps underground', async ({ page }) => {
  await openFight(page, 'wheels', TWELVE.slice(3, 5));
  const lamp = page.locator('.bf[data-lamps="normal"] .bf-side h2').first();
  await expect(lamp).toBeVisible();
  await ends(page, 1);
  await expect(page.locator('.bf-enemy .attack-mark').first()).toBeAttached();
  expect(await lamp.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe(
    'lamp-dip',
  );
});

test('fights by range bands until a vehicle joins, then on the road', async ({ page }) => {
  await openFight(page, 'wheels', TWELVE);
  const road = page.getByRole('group', { name: 'The road' });
  await expect(field(page).getByRole('heading', { name: 'Close' }).first()).toBeVisible();
  // A press on a foe there aims at them.
  const foe = page.getByRole('region', { name: 'Foes' }).getByRole('button', { name: /Member 3/ });
  await foe.tap();
  await expect(foe).toHaveAttribute('aria-pressed', 'true');
  await ends(page, 2);
  await round(page, 3);
  await expect(road).toHaveCount(0);
  await ends(page, 1);
  await round(page, 4);
  await expect(road).toBeVisible();
  await expect(road.getByRole('button', { name: /^Motorcycle/ })).toBeVisible();
  await expect(page.locator('.bf')).toHaveCount(0);
});

test('says to press End turn once Wait has stopped it, and only once', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await seedRoster(page, [ANA]);
  await page.goto('/#/chrome/skirmish/seed/road-2');
  await button(page, 'On the road').tap();
  await page.getByRole('checkbox', { name: 'Ana' }).check();
  await page.getByRole('combobox', { name: 'Opening' }).selectOption('fight');
  await button(page, 'Roll out').tap();
  await round(page, 1);
  await stopClock(page);
  const says = page.locator('.battle-note');
  const live = page.locator('[aria-live="polite"]:not([role="log"])');
  const heard = async () => (await live.allTextContents()).filter((text) => text !== '');
  expect(await heard()).toEqual([]);

  await button(page, 'Done').tap();
  await pass(page);
  await expect(says).toHaveText('Everyone has acted. The turn is ending.');
  expect(await heard()).toEqual(['Everyone has acted. The turn is about to end. Wait stops it.']);
  await wait(page).tap();
  await pass(page);
  await expect(says).toHaveText('Everyone has acted. End turn when ready.');
  // The line on the screen is for the eye alone.
  await expect(says).toHaveAttribute('aria-hidden', 'true');
  expect(await heard()).toEqual(['Everyone has acted. End turn when ready.']);
  await pass(page, LONG);
  await round(page, 1);
  await button(page, 'End turn').tap();
  await pass(page);
  await round(page, 2);
  expect(await heard()).toEqual([]);
});

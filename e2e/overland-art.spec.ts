import { expect, test, type Page } from '@playwright/test';
import { inWindow } from './windows.ts';

// Presentation V2: the overland map as an inked chart, with fog over the unknown and the light of
// the hour. The screenshots pin the art; the map's rules are covered by unit tests.
const starters = ['snag', 'grukk'].map((n) => `tools/sim/parties/starter/${n}.json`);
const WORLD_KEY = 'wastes-crawler.world';

test.use({ viewport: { width: 1440, height: 900 } });

async function startWorld(page: Page) {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(
    starters.length,
  );
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Overland' }).click();
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page.getByRole('combobox', { name: 'Front row, slot 2' }).selectOption({ label: 'Grukk' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('overland-art');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
}

/** Shows the whole map: it opens closed in on what the party knows. */
async function fit(page: Page) {
  const button = page.getByRole('group', { name: 'Zoom' }).getByRole('button', { name: 'Fit' });
  if (await button.isEnabled()) await button.click();
  await expect(page.locator('.map-wrap.zoom-scroll')).toHaveClass(/fit/);
}

/** Marks a band of hexes visited and sets the quarter, through the autosave. */
async function explore(page: Page, quarter: number) {
  await page.evaluate(
    ([key, q]) => {
      const save = JSON.parse(localStorage.getItem(key as string) as string);
      const band: string[] = [];
      for (let col = 0; col < 14; col++)
        for (let row = 6; row < 13; row++) band.push(`${col},${row}`);
      save.visited = [...new Set([...save.visited, ...band])];
      save.quarter = q;
      localStorage.setItem(key as string, JSON.stringify(save));
    },
    [WORLD_KEY, quarter] as const,
  );
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
}

test('draws the overland map as a chart, fogged beyond what the party knows', async ({ page }) => {
  await startWorld(page);
  const map = page.getByRole('group', { name: 'Overland map' });
  await fit(page);
  await expect(map).toHaveScreenshot('overland-start.png');
  await explore(page, 1);
  await fit(page);
  await expect(map).toHaveScreenshot('overland-day.png');
  await explore(page, 3);
  await fit(page);
  await expect(map).toHaveScreenshot('overland-night.png');
});

/** Whether the party's banner lies inside the map's frame, left to right. */
async function partyInView(page: Page) {
  const party = await page.locator('.hex .party').boundingBox();
  const box = await page.locator('.map-wrap.zoom-scroll').boundingBox();
  expect(party && box).toBeTruthy();
  if (party && box) {
    expect(party.x).toBeGreaterThan(box.x);
    expect(party.x + party.width).toBeLessThan(box.x + box.width);
  }
}

test('opens closed in on the hexes the party knows', async ({ page }) => {
  await startWorld(page);
  const zoom = page.getByRole('group', { name: 'Zoom' });
  await expect(page.locator('.map-wrap.zoom-scroll')).toHaveClass(/zoomed/);
  await expect(zoom.getByRole('button', { name: 'Zoom out' })).toBeEnabled();
  await partyInView(page);
});

// Every hex is a button with one Tab stop among them: the arrow keys, then Enter.
test('picks a destination with the keyboard', async ({ page }) => {
  await startWorld(page);
  const map = page.getByRole('group', { name: 'Overland map' });
  const party = map.getByRole('button', { name: /the party is here/ });
  // Only the party's hex takes Tab before anything else is picked.
  await expect(map.locator('[tabindex="0"]')).toHaveCount(1);
  await expect(party).toHaveAttribute('tabindex', '0');
  const [col, row] = ((await party.getAttribute('data-hex')) ?? '').split(',').map(Number);
  await party.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const target = map.locator(`[data-hex="${(col ?? 0) + 2},${row}"]`);
  await expect(target).toBeFocused();
  await expect(target).toHaveAttribute('tabindex', '0');
  // H waits for a destination; C plans a camp whenever.
  const plan = page.getByRole('region', { name: 'Quarter plan' });
  const openPlan = () => page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.keyboard.press('h');
  await openPlan();
  await expect(plan.getByRole('radio', { name: 'Hike' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await target.focus();
  await page.keyboard.press('Enter');
  await expect(target).toHaveClass(/\bdestination\b/);
  await page.keyboard.press('c');
  await openPlan();
  await expect(plan.getByRole('radio', { name: 'Camp' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('h');
  await openPlan();
  await expect(plan.getByRole('radio', { name: 'Hike' })).toHaveAttribute('aria-checked', 'true');
  await expect(target).toHaveAccessibleName(/destination$/);
  await expect(
    page.getByRole('region', { name: 'Quarter plan' }).getByRole('radio', { name: 'Hike' }),
  ).toBeEnabled();
});

test('keeps the party in view at every step in, until the map is moved', async ({ page }) => {
  await startWorld(page);
  const zoomed = page.locator('.map-wrap.zoom-scroll');
  const closer = page.getByRole('button', { name: 'Zoom in' });
  for (const from of ['opening', 'Fit']) {
    if (from === 'Fit') await fit(page);
    while (await closer.isEnabled()) {
      await closer.click();
      await partyInView(page);
    }
  }
  await fit(page);
  await closer.click();
  await closer.click();
  await zoomed.evaluate((el) => el.scrollTo(el.scrollWidth, el.scrollHeight));
  await closer.click();
  await expect(page.locator('.hex .party')).not.toBeInViewport();
});

// Sam's ask: zoom in and out on the overland map.
test('zooms in on the party, scrolls, and fits the whole map again', async ({ page }, testInfo) => {
  await startWorld(page);
  const zoom = page.getByRole('group', { name: 'Zoom' });
  const frame = page.locator('.map-wrap.zoom-scroll');
  await fit(page);
  await expect(zoom.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoom).toContainText('1.2×');
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoom).toContainText('2×');
  await expect(frame).toHaveClass(/zoomed/);
  // The map is now wider than its frame, and the party is still in view.
  const wider = await frame.evaluate((el) => el.scrollWidth > el.clientWidth * 1.5);
  expect(wider).toBe(true);
  await partyInView(page);
  await page.screenshot({ path: testInfo.outputPath('overland-zoomed.png') });
  // Clicking a hex still picks it as the destination.
  await page.locator('.hex .party').click({ force: true });
  // Dragging the zoomed map scrolls it and picks no hex.
  const box = await frame.boundingBox();
  if (!box) throw new Error('no map frame');
  const before = await frame.evaluate((el) => [el.scrollLeft, el.scrollTop]);
  const destinations = await page.locator('.hex.destination').count();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  const after = await frame.evaluate((el) => [el.scrollLeft, el.scrollTop]);
  expect(after).not.toEqual(before);
  await expect(page.locator('.hex.destination')).toHaveCount(destinations);
  await zoom.getByRole('button', { name: 'Fit' }).click();
  await expect(frame).toHaveClass(/fit/);
  await expect(zoom.getByRole('button', { name: 'Fit' })).toBeDisabled();
});

test('stretches the overland map on its world axes and offers intermediate zoom steps', async ({
  page,
}) => {
  await page.goto('/#/settings');
  const display = page.getByRole('tab', { name: 'Display' });
  await display.click();
  const wide = page.getByRole('checkbox', { name: 'Wide overland maps' });
  const fine = page.getByRole('checkbox', { name: 'Finer map zoom steps' });
  await expect(wide).not.toBeChecked();
  await expect(fine).not.toBeChecked();
  await wide.check();
  await fine.check();
  await page.reload();
  await display.click();
  await expect(wide).toBeChecked();
  await expect(fine).toBeChecked();

  await startWorld(page);
  const map = page.getByRole('group', { name: 'Overland map' });
  const art = map.locator(':scope > g[transform]').first();
  await expect(art).toHaveAttribute('transform', 'scale(1.2 0.85)');
  await fit(page);
  const zoom = page.getByRole('group', { name: 'Zoom' });
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoom).toContainText('1.2×');
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoom).toContainText('1.5×');
  await zoom.getByRole('button', { name: 'Zoom out' }).click();
  await expect(zoom).toContainText('1.2×');

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(map).toHaveAttribute('data-west-up', 'true');
  await expect(art).toHaveAttribute('transform', /rotate\(90\) scale\(1.2 0.85\)$/);
  await fit(page);
  const target = map.locator('[data-hex="3,7"]');
  await target.locator('.hit').click();
  await expect(target).toHaveClass(/destination/);
});

// On demand, quests and the quarter plan use the play area without resizing it.
test('keeps quests and the plan in windows without shrinking the map', async ({ page }) => {
  await startWorld(page);
  const map = page.getByRole('group', { name: 'Overland map' });
  const plan = page.getByRole('region', { name: 'Quarter plan' });
  const openPlan = () => page.getByRole('button', { name: 'Plan', exact: true }).click();
  await openPlan();
  await expect(plan).toContainText('No quests under way.');
  await page.keyboard.press('Escape');
  await fit(page);
  const before = await map.boundingBox();
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    save.quests = { 'bandit-camp': { status: 'active', step: 0, acceptedDay: 0 } };
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await inWindow(page, 'Quests', (quests) => expect(quests).toContainText('The Raider Camp'));
  await openPlan();
  await expect(plan).not.toContainText('No quests under way.');
  await page.keyboard.press('Escape');
  await fit(page);
  expect((await map.boundingBox())?.width).toBe(before?.width);
});

// Sam's ask: until the browser agrees to keep saves, the quarter's plan links to how.
test('links from the quarter plan to keeping saves while the browser may clear them', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.storage, 'persisted', { value: () => Promise.resolve(false) });
  });
  await startWorld(page);
  const plan = page.getByRole('region', { name: 'Quarter plan' });
  const openPlan = () => page.getByRole('button', { name: 'Plan', exact: true }).click();
  await openPlan();
  const link = plan.getByRole('link', { name: 'Keep your saves' });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/#\/about\/saves$/);
  await expect(page.getByRole('region', { name: 'Your saves' })).toBeInViewport();
});

test('shows no saves reminder once the browser keeps them', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.storage, 'persisted', { value: () => Promise.resolve(true) });
  });
  await startWorld(page);
  const plan = page.getByRole('region', { name: 'Quarter plan' });
  const openPlan = () => page.getByRole('button', { name: 'Plan', exact: true }).click();
  await openPlan();
  await expect(plan.getByRole('radio', { name: 'Hike' })).toBeVisible();
  await expect(plan.getByRole('link', { name: 'Keep your saves' })).toHaveCount(0);
});

// Sam's asks: hovering a hex names what is there, a long press does the same on a phone without
// picking the hex, and a quick tap still picks it.
test('names a hex on hover, and on a long press without picking it', async ({ page }) => {
  await startWorld(page);
  const map = page.getByRole('group', { name: 'Overland map' });
  const tip = page.locator('.map-tip');
  await map.locator('.hex:has(.site)').first().hover();
  await expect(tip.locator('strong')).toHaveText('Rubblegate');
  await expect(tip).toContainText('The party is here');
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);

  const hex = map.locator('.hex[class*="t-"]:not(:has(.party))').first();
  const touch = { pointerType: 'touch', isPrimary: true, pointerId: 7 };
  await hex.dispatchEvent('pointerdown', touch);
  await page.waitForTimeout(650);
  await hex.dispatchEvent('pointerup', touch);
  await hex.dispatchEvent('click');
  await expect(tip.locator('strong')).not.toHaveText('');
  await expect(map.locator('.hex.destination')).toHaveCount(0);
  // The next touch puts the tooltip away; a quick tap picks the hex.
  await hex.dispatchEvent('pointerdown', touch);
  await expect(tip).toHaveCount(0);
  await hex.dispatchEvent('pointerup', touch);
  await hex.dispatchEvent('click');
  await expect(map.locator('.hex.destination')).toHaveCount(1);
});

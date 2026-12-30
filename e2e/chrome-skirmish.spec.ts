import { expect, test, type Page } from '@playwright/test';
import { untold } from './settings.ts';

// Chrome Wastes phase 6a: a practice fight on the CWN combat engine, in range bands.
const ROSTER =
  '{"kind":"chrome-wastes-roster","operators":[{"version":4,"id":"rook","name":"Rook","goal":"Get a car","level":1,"xp":0,"scores":{"str":14,"dex":12,"con":11,"int":10,"wis":9,"cha":7},"modifierBonuses":{},"underdog":false,"background":"soldier","skills":{"shoot":0,"exert":0,"notice":1,"stab":0,"drive":0},"edges":["hard-to-kill","on-target"],"prodigy":null,"foci":[{"id":"alert","level":1}],"cyber":[],"syndromes":[],"alienation":0,"maxHp":8,"hp":8,"worn":"street-leathers","inventory":[{"kind":"armor","id":"street-leathers","quantity":1},{"kind":"weapon","id":"knife","quantity":2},{"kind":"weapon","id":"rifle","quantity":1}],"cash":210,"drones":[],"vehicles":[]}]}';

test('fights a skirmish: orders, an end turn, then auto-resolve', async ({ page }, testInfo) => {
  await untold(page);
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome');
  await expect(page.getByRole('button', { name: 'Skirmish' })).toBeVisible();
  // A fixed seed: the party wins initiative.
  await page.goto('/#/chrome/skirmish/seed/e2e-2');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('combobox', { name: 'Foes 1' }).selectOption('veteran-gang-gunman');
  await page.getByRole('combobox', { name: 'How many (1)' }).selectOption('2');
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('far');
  await page.getByRole('button', { name: 'Fight' }).click();

  await expect(page.getByRole('heading', { name: /Skirmish, round/ })).toBeVisible();
  const crew = page.getByRole('region', { name: 'Your crew' });
  // Each fighter spells everything out in a tooltip.
  await expect(crew.getByTitle('Rook · far · HP 8/8')).toBeVisible();
  const orders = page.getByRole('region', { name: "Rook's orders" });
  // The rifle reaches 50 meters; the gunmen's combat rifles do too. Its order tells the odds.
  const rifle = orders.getByRole('button', {
    name: /^Shoot: Rifle, uses Main, \d+% to hit, 1d10\+2 damage, 3 to 12$/,
  });
  await expect(rifle).toBeEnabled();
  // Key 1 is always Shoot.
  await page.keyboard.press('1');
  // Rook, all the crew there is, has a Move left: Wait keeps the turn from ending without it.
  await page.keyboard.press('w');
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    /Rook (hits|misses) Veteran Gang Gunman/,
  );
  // The shot crosses the scene, and its number rises off whoever it was at.
  await expect(page.locator('.foot-lines')).toHaveCSS('animation-name', 'foot-fade');
  await expect(page.locator('.foot-enemy .float')).toHaveCSS('animation-delay', '0.09s');
  await expect(rifle).toHaveCount(0);
  const spent = orders.getByRole('button', { name: /^Shoot: Rifle/ });
  await expect(spent).toBeDisabled();
  await expect(spent).toHaveAttribute('title', /The Main action is spent\.$/);
  await page.screenshot({ path: testInfo.outputPath('skirmish.png'), fullPage: true });
  const open = page.getByRole('button', { name: /More…$/ });
  await open.click();
  const more = page.getByRole('dialog', { name: 'More orders' });
  const preset = more.getByRole('combobox', { name: 'Default order' });
  await preset.selectOption('cover');
  await more.getByRole('button', { name: /^Use default · Take cover: / }).click();
  await expect(more).toHaveCount(0);
  await open.click();
  await expect(more.getByRole('button', { name: /Use default/ })).toBeDisabled();
  await more.getByRole('button', { name: 'Close' }).click();
  await expect(crew.getByTitle(/heavy cover: /)).toBeVisible();
  // With this seed, a gunman's burst brings Rook down once the foes act.
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.getByRole('status')).toHaveText('Defeat.');
  await expect(crew).toContainText('dying');
  await expect(crew.getByTitle(/mortally wounded/)).toBeVisible();

  await page.getByRole('button', { name: 'New skirmish' }).click();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Fight' }).click();
  await open.click();
  await expect(preset).toHaveValue('cover');
  await more.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
});

// A road skirmish (Sam's calls, 2026-11-29): a rig of the crew's design against foe vehicles.
test('runs a road skirmish: a car, a gang, a chase, then the fight', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/skirmish/seed/road-1');
  await page.getByRole('button', { name: 'On the road' }).click();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  const rig = page.getByRole('group', { name: 'Your rig' });
  await rig.getByRole('combobox', { name: 'Chassis' }).selectOption('car');
  await expect(rig).toContainText('with no budget to keep to');
  const foes = page.getByRole('group', { name: 'Foe vehicles 1' });
  await expect(foes.getByRole('combobox', { name: 'Who rides (1)' })).toHaveValue(
    'npc:gang-member',
  );
  await page.getByRole('button', { name: 'Add foe vehicles' }).click();
  const more = page.getByRole('group', { name: 'Foe vehicles 2' });
  await more
    .getByRole('combobox', { name: 'Road gang (2)' })
    .selectOption({ label: 'Gang Member in a Car with guns' });
  await expect(
    more.getByRole('group', { name: 'Their vehicle (2)' }).getByRole('combobox', {
      name: 'Gun mount 1',
    }),
  ).toHaveValue('rifle');
  await page.screenshot({ path: testInfo.outputPath('road-setup.png'), fullPage: true });
  await page.getByRole('button', { name: 'Roll out' }).click();
  const chase = page.getByRole('region', { name: 'Chase' });
  await expect(chase).toContainText('They are at close range.');
  await expect(chase.getByRole('img')).toHaveAccessibleName(/close range/);
  await chase.getByRole('button', { name: 'Run' }).click();
  await expect(chase).toContainText(/Rook floors it: a pace of \d+\./);
  await expect(chase).toContainText(/Motorcycle 2 rolls \d+/);
  await expect(chase).toContainText(/Car 1 rolls \d+/);
  await page.screenshot({ path: testInfo.outputPath('road-chase.png'), fullPage: true });
  const fight = chase.getByRole('button', { name: 'Fight' });
  if ((await fight.count()) === 0) {
    await expect(chase.getByRole('status')).toHaveText('The rig gets away.');
    return;
  }
  await fight.click();
  await expect(page.getByRole('heading', { name: /Skirmish, round/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'The road' })).toContainText('The Rig');
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
});

async function startRoadFight(page: Page) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/skirmish/seed/road-2');
  await page.getByRole('button', { name: 'On the road' }).click();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('combobox', { name: 'Opening' }).selectOption('fight');
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('far');
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('heading', { name: /Skirmish, round/ })).toBeVisible();
}

test('goes straight to a road fight', async ({ page }) => {
  await startRoadFight(page);
  const road = page.getByRole('group', { name: 'The road' });
  await expect(road).toContainText('Motorcycle 2');
  await expect(road.locator('.idle-bike').first()).toHaveCSS('animation-name', 'suspension');
  await expect(road.locator('.road-dust-far').first()).toHaveCSS('animation-name', 'rolling-dust');
  await expect(road).toHaveScreenshot('road-fight.png', { threshold: 0.05 });
  // Driving for range: the rig's driver pulls back, on an opposed check.
  await page.getByRole('group', { name: 'Acting' }).getByRole('button', { name: /^Rook/ }).click();
  await page.getByRole('button', { name: 'Pull back from Motorcycle 1' }).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    /Rook (pulls The Rig back from Motorcycle 1: extreme range|can’t shake Motorcycle 1)\./,
  );
});

// The road floats each blow and flashes what it lands on, as the field does (fight-fx.css).
test('floats the blows of a road fight off the road', async ({ page }, testInfo) => {
  await startRoadFight(page);
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  const road = page.getByRole('group', { name: 'The road' });
  await expect(road.locator('.rs-unit .fx .float').first()).toBeAttached();
  await expect(road.locator('.attack-mark').first()).toBeAttached();
  await page.screenshot({ path: testInfo.outputPath('road-floats.png'), fullPage: true });
});

test('closes on the target with the driver’s default order', async ({ page }) => {
  await startRoadFight(page);
  await page.getByRole('group', { name: 'Acting' }).getByRole('button', { name: /^Rook/ }).click();
  await page.getByLabel('Default order').selectOption({ label: 'Drive toward target' });
  await page.getByRole('button', { name: /Use default.*Close in on Motorcycle 1/ }).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    /Rook (closes in on Motorcycle 1: close range|can’t catch Motorcycle 1)\./,
  );
});

async function wreckLastMotorcycle(page: Page) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/skirmish/seed/exit-4');
  await page.getByRole('button', { name: 'On the road' }).click();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByLabel('Who rides (1)').selectOption('npc:legendary-hired-killer');
  await page.getByLabel('Vehicles (1)').selectOption('1');
  await page.getByLabel('Opening').selectOption('fight');
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
}

test('pauses auto-resolve when the last wreck leaves a foe on foot', async ({ page }) => {
  await wreckLastMotorcycle(page);
  const decision = page.getByRole('region', { name: 'Leave the fight' });
  await expect(decision).toBeVisible();
  await expect(page.getByRole('button', { name: 'Auto-resolve' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    'Legendary Hired Killer 1 crawls out of the wreck.',
  );
  await decision.getByRole('button', { name: 'Fight on' }).click();
  await expect(decision).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Run over Legendary Hired Killer 1' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Drive to extreme range' }).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    'Rook drives to extreme range from Legendary Hired Killer 1.',
  );
});

test('drives away directly from the last wreck', async ({ page }) => {
  await wreckLastMotorcycle(page);
  const decision = page.getByRole('region', { name: 'Leave the fight' });
  await decision.getByRole('button', { name: 'Drive away' }).click();
  await expect(page.getByRole('status')).toHaveText('The crew gets away.');
  await expect(page.getByRole('button', { name: 'New skirmish' })).toBeVisible();
});

test('keeps targets and range labels readable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await startRoadFight(page);
  const road = page.getByRole('group', { name: 'The road' });
  const field = page.locator('.battle-field');
  expect(await field.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  // Too long for both sides at far range, it starts with the nearest foe in view, and drags.
  await expect(road.locator('.rs-name', { hasText: 'Motorcycle 1' })).toBeInViewport({ ratio: 1 });
  const box = await field.boundingBox();
  if (!box) throw new Error('no road');
  const before = await field.evaluate((el) => el.scrollLeft);
  await page.mouse.move(box.x + 40, box.y + box.height - 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 240, box.y + box.height - 30, { steps: 4 });
  await page.mouse.up();
  expect(await field.evaluate((el) => el.scrollLeft)).toBeLessThan(before - 150);
  const aim = page.getByRole('combobox', { name: 'Target' });
  await aim.selectOption({ label: 'Motorcycle 1 (far)' });
  await field.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  await aim.selectOption({ label: 'Motorcycle 2 (far)' });
  const target = road.getByRole('button', { name: /^Motorcycle 2 · far/ });
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await expect(target.locator('.rs-brackets')).toBeInViewport();
  await target.click();
  await expect(target.locator('.vehicle-bike .vehicle-glass')).toBeVisible();
  const band = await road.getByText('‹ Far', { exact: true }).boundingBox();
  expect(band?.height).toBeGreaterThanOrEqual(10);
  await expect(field).toHaveScreenshot('road-fight-phone.png', { threshold: 0.05 });
});

test('keeps to where the player dragged the road as the window changes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await startRoadFight(page);
  const road = page.getByRole('group', { name: 'The road' });
  const box = await page.locator('.battle-field').boundingBox();
  if (!box) throw new Error('no road');
  for (const to of [80, 85]) {
    await page.mouse.move(box.x + 40, box.y + box.height - 30);
    await page.mouse.down();
    await page.mouse.move(box.x + to, box.y + box.height - 30, { steps: 4 });
    await page.mouse.up();
  }
  const bike = road.locator('.rs-name', { hasText: 'Motorcycle 1' });
  await expect(bike).toBeInViewport({ ratio: 1 });
  const place = (await bike.boundingBox())?.x ?? NaN;
  for (const size of [
    { width: 390, height: 600 },
    { width: 360, height: 600 },
    { width: 390, height: 760 },
  ]) {
    await page.setViewportSize(size);
    await expect(bike).toBeInViewport({ ratio: 1 });
  }
  expect(Math.abs(((await bike.boundingBox())?.x ?? NaN) - place)).toBeLessThan(10);
});

test('keeps a still attacker mark and result on a phone with reduced motion', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 760 });
  await startRoadFight(page);
  const road = page.getByRole('group', { name: 'The road' });
  await expect(road.locator('.idle-bike').first()).toHaveCSS('animation-name', 'none');
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  const mark = road.locator('.attack-mark').first();
  await expect(mark).toHaveCSS('animation-name', 'none');
  await expect(mark).toHaveCSS('opacity', '1');
  await expect(road.locator('.float').first()).toHaveCSS('animation-name', 'none');
  expect(await road.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  await page.screenshot({ path: info.outputPath('road-still.png') });
});

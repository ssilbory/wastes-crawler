import { expect, test, type Page } from '@playwright/test';
import { openTab } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { expectRoadLog, hereAction, makeCamp, ROSTER } from './chrome-wastes-world.ts';

// Chrome Wastes on the road: driving, road maps, encounters, and chases.
// Chrome Wastes phase 6b: rolling out of the city into the wastes in the rig.
test('rolls out of Gate Nine, drives the highway, and camps', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome');
  await page.getByRole('link', { name: 'Overland' }).click();
  await expect(page.getByRole('region', { name: 'Slot 1' })).toBeVisible();
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();

  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  const rig = page.getByRole('region', { name: 'Status' });
  await expect(rig).toContainText('8/8 of the day left');
  await expect(rig).toContainText('Fuel 30.0/30 + 30.0');
  await page.screenshot({ path: testInfo.outputPath('wastes.png'), fullPage: true });
  // Four hexes east along the highway: half a day, and half a day's fuel.
  await page.locator('[data-hex="6,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await expect(rig).toContainText('4/8 of the day left');
  await expect(rig).toContainText('Fuel 25.0/30');
  await makeCamp(page);
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  await expectRoadLog(page, 'Day 2. The crew wakes in the rig.');
  // The game is saved: a reload picks it up.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
});

test('buys less than a full tank at the map popup and in town', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  for (const hex of ['3,12', '2,12']) {
    await page.locator(`[data-hex="${hex}"]`).click();
    await page.getByRole('button', { name: 'Travel there' }).click();
  }
  const status = page.getByRole('region', { name: 'Status' });
  await expect(status).toContainText('Fuel 27.5/30 + 30.0');
  await page.getByRole('button', { name: 'Here', exact: true }).click();
  const popup = page.getByRole('dialog', { name: 'Here' });
  await popup.getByRole('combobox', { name: 'Pay in' }).selectOption('credits');
  await popup.getByRole('spinbutton', { name: 'Fuel units' }).fill('0.5');
  await popup.getByRole('button', { name: 'Buy fuel for $5 credits' }).click();
  await expect(status).toContainText('Fuel 28.0/30 + 30.0');
  await hereAction(page, 'Visit Gate Nine');
  const fuel = page.getByRole('group', { name: 'Fuel', exact: true });
  await page.setViewportSize({ width: 390, height: 680 });
  await fuel.getByRole('combobox', { name: 'Pay in' }).selectOption('credits');
  await fuel.getByRole('spinbutton', { name: 'Fuel units' }).fill('1');
  await fuel.getByRole('button', { name: 'Buy fuel for $10 credits' }).click();
  await expect(status).toContainText('Fuel 29.0/30 + 30.0');
  await expect(status).toContainText('$195');
});

async function stopOvernight(page: Page, fuel: number) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.evaluate((units) => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    w.steps = 7;
    w.rig.fuel = units;
    w.rig.spare = 0;
    localStorage.setItem(key, JSON.stringify(w));
  }, fuel);
  await page.reload();
  await page.locator('[data-hex="6,12"]').click();
  await page.getByRole('button', { name: 'Travel there' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
}

test('updates low fuel advice when the destination is cleared', async ({ page }) => {
  await stopOvernight(page, 2.5);
  await expect(page.getByText(/Use Drive today only/)).toBeVisible();
  await page.locator('[data-hex="3,12"]').click();
  await expect(page.getByText(/Pick a nearby destination/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Drive today only' })).toHaveCount(0);
});

test('offers fuel scavenging after auto-travel empties the tank and camps', async ({ page }) => {
  await stopOvernight(page, 1.25);
  await expect(page.getByText(/Stranded\. Scavenge fuel/)).toBeVisible();
  await page.getByRole('button', { name: 'Scavenge fuel' }).click();
  await expect(page.getByRole('button', { name: 'Drive today only' })).toBeVisible();
});

test('offers a highway exit when the next route step is too expensive', async ({ page }) => {
  await stopOvernight(page, 1.25);
  await page.getByRole('button', { name: 'Scavenge fuel' }).click();
  await page.locator('[data-hex="3,11"]').click();
  await expect(page.getByText(/Too little fuel for this route/)).toBeVisible();
  await page.getByRole('button', { name: 'Select reachable hex 4,12' }).click();
  await expect(page.getByRole('button', { name: 'Drive today only' })).toBeVisible();
});

test('scavenges one hex of fuel when stranded and drives out', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    w.rig.fuel = w.rig.spare = 0;
    localStorage.setItem(key, JSON.stringify(w));
  });
  await page.reload();
  const scavenge = page.getByRole('button', { name: 'Scavenge fuel' });
  await scavenge.click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('Fuel 1.2/30 + 0.0');
  await page.locator('[data-hex="3,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await expect(page.getByRole('region', { name: 'Hex' })).toContainText('The rig is here.');
  await expect(scavenge).toBeVisible();
});

test('buys a road map at Gate Nine and saves the route to Rustwater', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  const destination = page.locator('[data-hex="14,12"]');
  await expect(destination).toHaveAttribute('aria-label', /Unexplored/);

  const tabs = page.getByRole('navigation', { name: 'Screens' });
  await tabs.getByRole('button', { name: 'Gate Nine' }).click();
  const shop = page.getByRole('group', { name: 'Road map' });
  await expect(shop).toContainText('Road map to Rustwater');
  await expect(shop.getByRole('button', { name: 'Buy for 10 bullets' })).toBeVisible();
  await expect(shop.getByRole('button', { name: 'Buy for 1 scrap' })).toBeVisible();
  await shop.getByRole('button', { name: 'Buy for $10 credits', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('$200');
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'The crew buys a road map to Rustwater.',
  );
  await expect(shop).toContainText('Road map to ');
  await expect(shop).not.toContainText('Rustwater');

  await tabs.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(destination).toHaveAttribute('aria-label', /Rustwater/);
  await expect(page.locator('[data-hex="10,12"]')).toHaveAttribute('aria-label', /Desert/);
  await page.reload();
  await expect(destination).toHaveAttribute('aria-label', /Rustwater/);
});

test('meets street thugs on the highway and fights them on foot', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: three street thugs wait at 9,12.
  await page.goto('/#/chrome/wastes/seed/road-254');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText('3 × Unaffiliated Street Thug come at the rig on foot.');
  // Before choosing, the fight on foot and from the rig are each weighed by trial fights.
  await expect(encounter).toContainText(
    /On foot, (looks easy|risky|looks hard|deadly): the crew wins \d+% of trial fights, and someone goes down in \d+%\./,
  );
  await expect(encounter).toContainText(
    /From the rig, [a-z ]+: the crew wins \d+% of trial fights/,
  );
  await expect(encounter.getByRole('button', { name: 'Drive on' })).toHaveCount(0);
  await expect(encounter.getByRole('button', { name: 'Drive off' })).toBeVisible();
  await encounter.getByRole('button', { name: 'Fight on foot' }).click();
  await expect(page.getByRole('heading', { name: /Fight, round/ })).toBeVisible();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
  await page.getByRole('button', { name: 'Back to the road' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  await expectRoadLog(page, /The crew wins|The crew is lost in the wastes\./);
  // The thugs go on the Known foes list; their numbers show once the crew has beaten one.
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button', { name: 'Known foes' })
    .click();
  const foes = page.getByRole('dialog', { name: 'Known foes' });
  await expect(foes.getByRole('option')).toHaveCount(1);
  await expect(await pickRow(page, /^Unaffiliated Street Thug/, foes)).toContainText(
    /Met 1 time, beaten 0\s*Beat one to learn its numbers\.|Met 1 time, beaten 1\s*HP 5, AC 10, Trauma Target 6, Heavy Pistol \+1 for 1d8, Knife \+1 for 1d4, Morale 7/,
  );
  await foes.getByRole('button', { name: 'Close', exact: true }).click();
});

test('gives foes on foot initiative when the crew fights from the rig', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-2');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter.getByRole('button', { name: 'Drive off' })).toBeVisible();
  await encounter.getByRole('button', { name: 'Fight from the rig' }).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    'The side on foot wins initiative.',
  );
  await expect(page.getByRole('group', { name: 'The road' })).toContainText('The Rig');
});

// Chrome Wastes phase 6b2: foes in vehicles, chases, and fights from the rig.
test('outruns bikers on the highway', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: a gang member on a motorcycle waits on the way to 10,12, and the rig outruns it.
  await page.goto('/#/chrome/wastes/seed/rig-2053');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  const chase = page.getByRole('region', { name: 'Chase' });
  await expect(chase).toContainText('1 × Gang Member come at the rig in their vehicles.');
  await expect(chase).toContainText('They are at close range.');
  await encounter.getByRole('button', { name: 'Run' }).click();
  await expectRoadLog(page, 'Rook floors it, and the rig leaves them behind.');
  // The chase screen keeps the dice on the road strip until the crew drives on (phase 9d).
  await expect(chase).toContainText(/Rook floors it: a pace of \d+\./);
  await expect(chase).toContainText(/Motorcycle 1 rolls \d+: lost\./);
  await encounter.getByRole('button', { name: 'Drive on' }).click();
  await expect(chase).toHaveCount(0);
  await page.getByRole('button', { name: 'Legend' }).click();
  const legend = page.getByRole('dialog', { name: 'Legend' });
  await expect(legend.locator('use[href="#wc-M"]')).toBeVisible();
  await legend.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('[data-hex="10,12"]')).toBeVisible();
});

test('is caught by bikers and fights from the rig', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: three gang members on motorcycles wait at 10,12, and all three catch the rig.
  await page.goto('/#/chrome/wastes/seed/rig-1294');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  const chase = page.getByRole('region', { name: 'Chase' });
  await expect(chase).toContainText('3 × Gang Member come at the rig in their vehicles.');
  await expect(chase).toContainText(/(Looks easy|Risky|Looks hard|Deadly): the crew wins \d+%/);
  await encounter.getByRole('button', { name: 'Run' }).click();
  await expect(chase).toContainText('3 × Gang Member have the rig.');
  await expect(encounter.getByRole('button', { name: 'Run' })).toHaveCount(0);
  for (const n of [1, 2, 3]) {
    await expect(chase).toContainText(new RegExp(`Motorcycle ${n} rolls \\d+: caught up\\.`));
  }
  await encounter.getByRole('button', { name: 'Fight' }).click();
  // A road fight is drawn on the chase road.
  const road = page.getByRole('group', { name: 'The road' });
  await expect(road).toContainText('The Rig');
  await expect(road.getByRole('button', { name: /in The Rig, driving/ })).toBeVisible();
  await expect(road).toContainText('Motorcycle 1');
  await expect(page.getByRole('button', { name: 'Bail out of The Rig' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Close in on Motorcycle/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Rook: Main spent/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('road-fight.png'), fullPage: true });
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
  await page.getByRole('button', { name: 'Back to the road' }).click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText(/Rig \d+\/35/);
});

// Chrome Wastes phase 9b: one-button travel, the hex panel, and a town of its own.
test('travels to Rustwater in one go, camping on the way, and visits it', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: a quiet road east to Rustwater, more than a day's drive.
  await page.goto('/#/chrome/wastes/seed/town-3');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  const hex = page.getByRole('region', { name: 'Hex' });
  await expect(hex).toContainText('Gate Nine');
  await expect(hex).toContainText('The rig is here.');
  await page.locator('[data-hex="14,12"]').click();
  await expect(hex).toContainText(/12 hexes away: 12 eighths of driving \(1\.5 days\)/);
  await expect(page.getByRole('region', { name: 'Status' })).toContainText(/ · 12 hexes/);
  await page.getByRole('button', { name: 'Travel there' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  await expectRoadLog(page, 'Day 2. The crew wakes in the rig.');
  await expectRoadLog(page, 'The rig reaches Rustwater.');
  await expect(hex).toContainText('Trade post');
  await page.getByRole('button', { name: 'Here', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Here' })
    .getByRole('button', { name: 'Visit Rustwater' })
    .click();
  await openTab(page, 'Trade');
  const trade = page.getByRole('region', { name: 'Trade post' });
  await trade.getByRole('button', { name: 'Characters', exact: true }).click();
  const characters = page.getByRole('dialog', { name: 'Characters' });
  await expect(characters.getByRole('region', { name: 'Inventory' })).toBeVisible();
  await characters.getByRole('button', { name: 'Close', exact: true }).click();
  await openTab(page, 'Doc');
  await expect(page.getByRole('region', { name: 'Street doc' })).toContainText('Doc Okafor');
  await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('button', { name: 'Map' })
    .click();
  await expect(hex).toBeVisible();
});

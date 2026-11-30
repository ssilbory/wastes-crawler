import { expect, test } from '@playwright/test';

// Chrome Wastes phase 6b: rolling out of the city into the wastes in the rig.
const ROSTER =
  '{"kind":"chrome-wastes-roster","operators":[{"version":4,"id":"rook","name":"Rook","goal":"Get a car","level":1,"xp":0,"scores":{"str":14,"dex":12,"con":11,"int":10,"wis":9,"cha":7},"modifierBonuses":{},"underdog":false,"background":"soldier","skills":{"shoot":0,"exert":0,"notice":1,"stab":0,"drive":0},"edges":["hard-to-kill","on-target"],"prodigy":null,"foci":[{"id":"alert","level":1}],"cyber":[],"syndromes":[],"alienation":0,"maxHp":8,"hp":8,"worn":"street-leathers","inventory":[{"kind":"armor","id":"street-leathers","quantity":1},{"kind":"weapon","id":"knife","quantity":2},{"kind":"weapon","id":"rifle","quantity":1}],"cash":210,"drones":[],"vehicles":[]}]}';

test('rolls out of Gate Nine, drives the highway, and camps', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome');
  await page.getByRole('button', { name: 'Into the wastes' }).click();
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();

  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  const rig = page.getByRole('region', { name: 'Status' });
  await expect(rig).toContainText('8/8 of the day left');
  await expect(rig).toContainText('Fuel 10.0/10 + 30.0');
  await page.screenshot({ path: testInfo.outputPath('wastes.png'), fullPage: true });
  // Four hexes east along the highway: half a day, and half a tank.
  await page.locator('[data-hex="6,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await expect(rig).toContainText('4/8 of the day left');
  await expect(rig).toContainText('Fuel 5.0/10');
  await page.getByRole('button', { name: 'Make camp' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'Day 2. The crew wakes in the rig.',
  );
  // The game is saved: a reload picks it up.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
});

test('meets a gang on the highway and fights it out', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: three feral roaches wait at 8,12.
  await page.goto('/#/chrome/wastes/seed/road-2');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText('3 × Feral Roach come at the rig on foot.');
  await expect(encounter.getByRole('button', { name: 'Drive on' })).toHaveCount(0);
  await expect(encounter.getByRole('button', { name: 'Drive off' })).toBeVisible();
  await encounter.getByRole('button', { name: 'Fight' }).click();
  await expect(page.getByRole('heading', { name: /Fight, round/ })).toBeVisible();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
  await page.getByRole('button', { name: 'Back to the road' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    /The crew wins|The crew is lost in the wastes\./,
  );
});

// Chrome Wastes phase 6b2: foes in vehicles, chases, and fights from the rig.
test('outruns bikers on the highway', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: a gang member on a motorcycle waits on the way to 10,12, and the rig outruns it.
  await page.goto('/#/chrome/wastes/seed/rig-286');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText('1 × Gang Member come at the rig in their vehicles.');
  const chase = page.getByRole('region', { name: 'Chase' });
  await expect(chase).toContainText('They are at close range.');
  await encounter.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'Rook floors it, and the rig leaves them behind.',
  );
  await expect(encounter).toHaveCount(0);
  // The chase screen keeps the dice on the road strip until the crew drives on (phase 9d).
  await expect(chase).toContainText(/Rook floors it: a pace of \d+\./);
  await expect(chase).toContainText(/Motorcycle 1 rolls \d+: lost\./);
  await chase.getByRole('button', { name: 'Drive on' }).click();
  await expect(chase).toHaveCount(0);
  await expect(page.locator('[data-hex="10,12"]')).toBeVisible();
});

test('is caught by bikers and fights from the rig', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: three gang members on motorcycles wait at 10,12, and all three catch the rig.
  await page.goto('/#/chrome/wastes/seed/rig-63');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText('3 × Gang Member come at the rig in their vehicles.');
  await encounter.getByRole('button', { name: 'Run' }).click();
  await expect(encounter).toContainText('3 × Gang Member have the rig.');
  await expect(encounter.getByRole('button', { name: 'Run' })).toHaveCount(0);
  const chase = page.getByRole('region', { name: 'Chase' });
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

// The rig's mods: built at the Gate Nine garage, kept up by a tech, and stripped off again.
test('builds a mod onto the rig at the Gate Nine garage', async ({ page }) => {
  const tech = ROSTER.replace('"drive":0}', '"drive":1,"fix":1}').replace(
    '"cash":210',
    '"cash":5000',
  );
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, tech);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const mods = page.getByRole('region', { name: 'Rig mods' });
  await expect(mods).toContainText('No mods yet.');
  await expect(mods).toContainText('Chassis I · Fix-1/Drive-1 · 1 components');
  await expect(mods).toContainText('needs 1 special components');
  await mods.getByRole('combobox', { name: 'Pay the garage in' }).selectOption('credits');
  const seating = mods.getByRole('listitem').filter({ hasText: 'Extra Seating' });
  await expect(seating).toContainText('4 days · $2,750');
  await seating.getByRole('button', { name: 'Build' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 5' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'Day 5. Extra Seating is done.',
  );
  await mods.getByRole('button', { name: 'Strip it' }).click();
  await expect(mods).toContainText('No mods yet.');
  await expect(page.getByRole('heading', { name: 'The City Edge: day 6' })).toBeVisible();
});

// Chrome Wastes phase 6c: a settlement's trade post and street doc.
test('trades and sees the doc at Rustwater', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: a quiet road east to Rustwater over two days.
  await page.goto('/#/chrome/wastes/seed/town-3');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await page.getByRole('button', { name: 'Make camp' }).click();
  await page.locator('[data-hex="14,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'The rig reaches Rustwater.',
  );
  await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('button', { name: 'Rustwater' })
    .click();
  const trade = page.getByRole('region', { name: 'Trade post' });
  await expect(trade.getByRole('button', { name: /^Buy / }).first()).toBeVisible();
  await trade.getByRole('button', { name: "Sell Rook's Rifle" }).click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('50 scrap');
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'Rook sells rifle at Rustwater for 50 scrap.',
  );
  const doc = page.getByRole('region', { name: 'Street doc' });
  await expect(doc).toContainText('Doc Okafor, street doc');
  await page.screenshot({ path: testInfo.outputPath('rustwater.png'), fullPage: true });
  await doc
    .getByRole('button', { name: /^Install / })
    .first()
    .click();
  await expect(page.getByRole('alert')).toContainText(
    /scrap, and the rig holds 50|System Strain|Alienation|needs another system/,
  );
  await expect(page.getByRole('combobox', { name: 'Pay in' }).locator('option')).toHaveText([
    'bullets',
    'scrap',
  ]);
});

// Chrome Wastes phase 6d: crawl sites, walked in first person.
test('goes into the Old Transit Hub and back out to the rig', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: three quiet days' drive to the ruin at 12,7.
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="12,7"]').click();
  for (let day = 0; day < 2; day++) {
    await page.getByRole('button', { name: 'Drive today only' }).click();
    await page.getByRole('button', { name: 'Make camp' }).click();
  }
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await page.getByRole('button', { name: 'Go into Old Transit Hub' }).click();
  await expect(
    page.getByRole('heading', { name: 'Old Transit Hub: Old Transit Hub, level 1' }),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: 'Crawl map' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Crawl map panel' })).toContainText(
    'The way out to the rig.',
  );
  await expect(
    page.getByText('An abandoned ticket terminal and an inactive sentry stand ahead.'),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: 'Old Transit Hub view' })).toHaveScreenshot(
    'old-transit-hub.png',
    {
      animations: 'disabled',
    },
  );
  await page.screenshot({ path: testInfo.outputPath('crawl.png'), fullPage: true });
  await page.getByRole('button', { name: 'Turn left' }).click();
  await page.getByRole('button', { name: 'Back to the rig' }).click();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'The crew comes back out of Old Transit Hub after 0 minutes.',
  );
  await expect(page.getByRole('heading', { name: 'The City Edge: day 3' })).toBeVisible();
});

// Chrome Wastes phase 6e: the boss ladder, the ending, and levelling up.
test('follows the leads up the ladder to the ending, and levels up', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  const leads = page.getByRole('region', { name: 'Leads' });
  await expect(leads).toContainText('Razor Kane, at The Chop Shop (The City Edge)');
  // Skip the climb: every rung beaten, and a level's skill points to spend.
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    w.ladder.beaten = ['razor', 'dogfather', 'halvorsen', 'rattlesnake', 'warden'];
    w.crew[0].skillPoints = 3;
    localStorage.setItem(key, JSON.stringify(w));
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The Warden falls' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep roaming' }).click();
  await expect(leads).toContainText('The Warden is dead.');
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const levels = page.getByRole('group', { name: 'Rook levels up' });
  await expect(levels).toContainText('Rook, level 1: 3 skill points');
  await levels.getByRole('combobox', { name: 'Skill' }).selectOption('fix');
  await levels.getByRole('button', { name: 'Raise skill' }).click();
  await expect(levels).toContainText('Rook, level 1: 2 skill points');
});

// Chrome Wastes phase 7a: a deck, programs, and writing them at the rig.
test('loads programs into a deck and writes a new one', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    const rook = w.crew[0];
    rook.inventory.push({ kind: 'deck', id: 'scrap-deck', quantity: 1 });
    rook.deck = 'scrap-deck';
    rook.skills.program = 1;
    rook.programs = [
      { id: 'stun', kind: 'verb', from: 'bought' },
      { id: 'avatar', kind: 'subject', from: 'bought' },
    ];
    rook.loaded = ['stun'];
    localStorage.setItem(key, JSON.stringify(w));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const deck = page.getByRole('group', { name: "Rook's deck" });
  await expect(deck).toContainText('Scrap Deck (Memory 8, CPU 2, Shielding 5)');
  await expect(deck.getByRole('checkbox', { name: 'Stun (verb, bought)' })).toBeChecked();
  await deck.getByRole('checkbox', { name: 'Avatar (subject, bought)' }).check();
  await expect(deck.getByRole('checkbox', { name: 'Avatar (subject, bought)' })).toBeChecked();
  await deck.getByRole('combobox', { name: 'Program' }).selectOption('camera');
  await deck.getByRole('button', { name: 'Write it (6 days)' }).click();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'Day 7. Rook finishes Camera.',
  );
  await expect(deck).toContainText('Camera (subject, written)');
});

// Chrome Wastes phase 7b: jacking into a crawl site's network and running a program.
test('jacks into the Old Transit Hub’s network at a safe and runs a program', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="12,7"]').click();
  for (let day = 0; day < 2; day++) {
    await page.getByRole('button', { name: 'Drive today only' }).click();
    await page.getByRole('button', { name: 'Make camp' }).click();
  }
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await page.getByRole('button', { name: 'Go into Old Transit Hub' }).click();
  // Give Rook a hacker's kit, and stand the crew on the level's safe (2,6 for this seed).
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    const rook = w.crew[0];
    rook.inventory.push({ kind: 'deck', id: 'scrap-deck', quantity: 1 });
    rook.deck = 'scrap-deck';
    rook.skills.program = 2;
    rook.cyber.push({ id: 'cranial-jack', complication: null });
    rook.programs = [
      { id: 'unlock', kind: 'verb', from: 'bought' },
      { id: 'door', kind: 'subject', from: 'bought' },
    ];
    rook.loaded = ['unlock', 'door'];
    w.access = { [rook.id]: 4 };
    w.crawl.at = { x: 2, y: 6 };
    localStorage.setItem(key, JSON.stringify(w));
  });
  await page.reload();
  const network = page.getByRole('region', { name: 'Network' });
  await network.getByRole('button', { name: 'Jack in here' }).click();
  await network.getByRole('button', { name: 'To cyberspace' }).click();
  await expect(
    page.getByRole('heading', { name: 'Old Transit Hub: the network, round 1' }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Network nodes' })).toContainText('▶ Safe at 2,6');
  await page.getByRole('combobox', { name: 'Target' }).selectOption({ label: 'Safe at 2,6' });
  await page.getByRole('button', { name: 'Run (Main)' }).click();
  await expect(page.getByRole('region', { name: 'Net log' })).toContainText(
    /The safe at 2,6 is unlocked\.|Unlock Door fails against the network's security\./,
  );
  await page.getByRole('button', { name: 'End round' }).click();
  await expect(
    page.getByRole('heading', { name: 'Old Transit Hub: the network, round 2' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Jack out' }).click();
  await expect(
    page.getByRole('heading', { name: /Old Transit Hub: Old Transit Hub, level 1/ }),
  ).toBeVisible();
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
  await hex.getByRole('button', { name: 'Travel there' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  const log = page.getByRole('region', { name: 'Road log' });
  await expect(log).toContainText('Day 2. The crew wakes in the rig.');
  await expect(log).toContainText('The rig reaches Rustwater.');
  await expect(hex).toContainText('Trade post');
  await page
    .getByRole('region', { name: 'Here' })
    .getByRole('button', { name: 'Visit Rustwater' })
    .click();
  await expect(page.getByRole('region', { name: 'Trade post' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Street doc' })).toContainText('Doc Okafor');
  await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('button', { name: 'Map' })
    .click();
  await expect(hex).toBeVisible();
});

// Chrome Wastes phase 9c: building the rig at the start, and its sheet.
test('builds a rig, the crew chipping in, and reads its sheet', async ({ page }) => {
  const rich = ROSTER.replace('"cash":210', '"cash":9000');
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, rich);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  const rig = page.getByRole('group', { name: 'The rig' });
  await expect(rig).toContainText('$29,000 of the $30,000 budget');
  await rig.getByRole('combobox', { name: 'Chassis' }).selectOption('car');
  await rig.getByText(/^Fittings: none/).click();
  await rig.getByRole('button', { name: 'Add Armor Plating' }).click();
  await rig.getByRole('button', { name: 'Add Advanced Sensors' }).click();
  await rig.getByRole('button', { name: 'Add Afterburners' }).click();
  await expect(rig).toContainText('$23,000 of the $30,000 budget');
  await rig
    .getByRole('combobox', { name: 'Gun mount 1' })
    .selectOption({ label: 'Hvy Machine Gun ($10,000)' });
  await expect(rig).toContainText(/and \$3,000 from the crew's own cash/);
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const sheet = page.getByRole('region', { name: 'The rig' });
  await expect(sheet).toContainText('The Rig: Car');
  await expect(sheet).toContainText('Afterburners');
  await expect(sheet).toContainText('Hvy Machine Gun');
  await expect(sheet).toContainText('Guns (1 of 1 mounts)');
  await expect(page.getByRole('region', { name: 'Status' })).not.toContainText('$9,000');
});

test('won’t roll out in a rig the crew can’t afford', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('combobox', { name: 'Chassis' }).selectOption('apc');
  await expect(page.getByRole('alert')).toContainText('that costs $60000; the crew has $30210');
  await expect(page.getByRole('button', { name: 'Roll out' })).toBeDisabled();
});

import { expect, test, type Page } from '@playwright/test';
import { openTab } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { expectRoadLog, hereAction, ROSTER } from './chrome-wastes-world.ts';
import { more } from './chrome-turns.ts';
import { inWindow, openWindow } from './windows.ts';

// Chrome Wastes jobs (docs/rules-adaptation.md, Chrome Wastes: Jobs): givers' boards, the Contracts
// journal, and each kind of job from taking it to its pay.

/** Starts a game in the wastes, or the magical world, with Rook alone. */
async function rollOut(page: Page, seed: string, magicWorld = false) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto(`/#/chrome/wastes/seed/${seed}`);
  if (magicWorld) await page.getByRole('radio', { name: /The magical world/ }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('button', { name: 'Here', exact: true })).toBeVisible();
}

/** Changes the saved game, then reloads it. */
async function editWorld(page: Page, patch: string) {
  await page.evaluate((code) => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    new Function('w', code)(w);
    localStorage.setItem(key, JSON.stringify(w));
  }, patch);
  await page.reload();
}

const done = (...ids: string[]) =>
  ids.map((id) => `w.quests['${id}'] = { status: 'done', step: 1, acceptedDay: 1 };`).join('');
const job = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const accept = (page: Page, name: string) =>
  job(page, name).getByRole('button', { name: 'Accept contract' });

/** Expects the page no wider than the screen. */
async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
}

test('a boss job pays in the field and opens the next', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await rollOut(page, 'job-boss');
  await editWorld(
    page,
    `${done('transit-records')} w.position = { col: 14, row: 12 };
     Object.assign(w.crew[0], { hp: 500, maxHp: 500 }); w.stash.bullets = 200;`,
  );
  await hereAction(page, 'Visit Rustwater');
  await openTab(page, 'Jobs');
  await expect(job(page, 'Water Filters East')).toContainText(
    'Locked until Razor Kane is done. See Dez Marchetti at Rustwater, The City Edge.',
  );
  await expect(job(page, 'Razor Kane')).toContainText('400 bullets, 60 scrap');
  await accept(page, 'Razor Kane').click();
  await expect(job(page, 'Razor Kane')).toContainText('The Chop Shop · The City Edge (10,20)');
  await expectNoOverflow(page);

  await editWorld(page, 'w.position = { col: 10, row: 20 };');
  await hereAction(page, 'Go into The Chop Shop');
  await editWorld(
    page,
    `w.crawl.fight = { key: null, sentry: null, rung: 'razor', count: 1, foes:
      { kind: 'npc', id: 'gang-member', count: 1, weight: 1, bullets: null, scrap: null, fuel: null } };`,
  );
  await page.getByRole('button', { name: 'Fight', exact: true }).click();
  await more(page);
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await page.getByRole('button', { name: 'Back to the crawl' }).click();
  await expectRoadLog(page, 'Dez Marchetti pays for Razor Kane: 400 bullets, 60 scrap.');
  await inWindow(page, 'Contracts', async (journal) => {
    const razor = await pickRow(page, /^Razor Kane/, journal);
    await expect(razor).toContainText('Completed');
    await expect(razor.getByRole('button', { name: /course|Abandon/ })).toHaveCount(0);
  });

  await editWorld(page, "w.crawl = null; w.map = 'dead-suburbs'; w.position = { col: 8, row: 7 };");
  const levelUp = page.getByRole('dialog', { name: /^Level up/ });
  await levelUp.getByRole('button', { name: 'Close', exact: true }).click();
  await hereAction(page, 'Visit Cul-de-Sac Seven');
  await openTab(page, 'Jobs');
  await accept(page, 'The Dogfather').click();
  await expect(job(page, 'The Dogfather')).toContainText('The Kennel · The Dead Suburbs (26,18)');
  await expectNoOverflow(page);
});

test('the first job done, the next is named, listed in Leads, and marked', async ({ page }) => {
  await rollOut(page, 'job-next');
  await hereAction(page, 'Visit Gate Nine');
  await accept(page, 'Transit records').click();
  await editWorld(page, "w.stash.paydata = [{ site: 'transit-hub', value: 500 }];");
  const rustwater = page.locator('[data-hex="14,12"]');
  await expect(rustwater).toHaveAccessibleName('Unexplored (14,12)');
  await hereAction(page, 'Visit Gate Nine');
  await job(page, 'Transit records')
    .getByRole('button', { name: /^Deliver datafile/ })
    .click();
  const next = 'Next: see Dez Marchetti at Rustwater, The City Edge (14,12), about Razor Kane.';
  await expect(job(page, 'Transit records')).toContainText(next);
  await expectRoadLog(page, next);

  // The way on is there from the save alone.
  await page.reload();
  await expect(rustwater).toHaveAccessibleName('Rustwater (14,12), New work: Razor Kane');
  await expect(rustwater).toHaveClass(/\bfog\b.*\bwork\b/);
  await expect(page.locator('[data-mark="14,12"] .chart-name')).toHaveText('Rustwater');
  await expect(page.locator('[data-mark="14,12"] .chart-name')).toBeInViewport();

  const course = { name: 'Set course for Razor Kane' };
  await page.getByRole('button', { name: 'Leads', exact: true }).click();
  const leads = page.getByRole('dialog', { name: 'Leads' });
  await pickRow(page, /^Razor Kane · Not taken yet/, leads);
  await expect(leads).toContainText('See Dez Marchetti about it.');
  await expect(leads).toContainText('Rustwater · The City Edge (14,12)');
  await leads.getByRole('button', course).click();
  await expect(leads).toHaveCount(0);
  await expect(page.locator('.hex.destination')).toHaveAttribute('data-hex', '14,12');
  await expect(page.getByRole('region', { name: 'Hex', exact: true })).toContainText(
    'New work: Razor Kane',
  );

  // The menu's Leads sets the same course from another page.
  await page.locator('[data-hex="3,12"]').click();
  await hereAction(page, 'Visit Gate Nine');
  const again = await openWindow(page, 'Leads');
  await pickRow(page, /^Razor Kane · Not taken yet/, again);
  await again.getByRole('button', course).click();
  await expect(page.locator('.hex.destination')).toHaveAttribute('data-hex', '14,12');
});

test('a locked job shows its pitch and pay, and where to start', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await rollOut(page, 'job-locked');
  await editWorld(page, "w.map = 'dead-suburbs'; w.position = { col: 8, row: 7 };");
  await hereAction(page, 'Visit Cul-de-Sac Seven');
  await openTab(page, 'Jobs');
  const board = page.getByRole('region', { name: 'Jobs from June Abara' });
  await expect(board.getByRole('heading', { level: 3 })).toHaveText([
    'Quiet at Saint Agnes',
    'The Dogfather',
    "The Dogfather's Bookkeeper",
  ]);
  await expect(accept(page, 'Quiet at Saint Agnes')).toBeEnabled();
  await expect(job(page, 'The Dogfather')).toContainText('Pay: ');
  await expect(accept(page, 'The Dogfather')).toBeDisabled();
  await expect(accept(page, 'The Dogfather')).toHaveAccessibleDescription(
    'Locked until Razor Kane is done. Start with Transit records: see Sergeant Imani Cole at Gate Nine, The City Edge.',
  );
  await expectNoOverflow(page);
});

test('a cargo run crosses to the next map and pays on arrival', async ({ page }) => {
  await rollOut(page, 'job-cargo');
  await editWorld(
    page,
    `${done('transit-records', 'job-razor')} w.ladder.beaten = ['razor'];
     w.position = { col: 14, row: 12 };`,
  );
  await hereAction(page, 'Visit Rustwater');
  await accept(page, 'Water Filters East').click();
  await editWorld(page, 'w.position = { col: 31, row: 12 };');
  await hereAction(page, 'Take the highway east to the Dead Suburbs');
  await expect(page.locator('[data-hex="8,7"]')).toHaveAccessibleName(
    /Cul-de-Sac Seven.*Water Filters East/,
  );
  // Skip the drive to the next hex over, with that hex scouted empty.
  await editWorld(page, "w.position = { col: 8, row: 6 }; w.scouted = { '8,7': -1 };");
  await page.locator('[data-hex="8,7"]').click();
  await page.getByRole('button', { name: 'Travel there' }).click();
  await expectRoadLog(page, 'Return to June Abara in Cul-de-Sac Seven for the reward.');
  // Back where the job was offered, the board says who pays and where.
  await editWorld(page, "w.map = 'city-edge'; w.position = { col: 14, row: 12 };");
  await hereAction(page, 'Visit Rustwater');
  const offered = job(page, 'Water Filters East');
  await expect(offered).toContainText('June Abara has the pay.');
  await expect(offered).toContainText('Cul-de-Sac Seven · The Dead Suburbs (8,7)');
  await expect(offered.getByRole('button')).toHaveCount(0);
  await editWorld(page, "w.map = 'dead-suburbs'; w.position = { col: 8, row: 7 };");
  await hereAction(page, 'Visit Cul-de-Sac Seven');
  await job(page, 'Water Filters East').getByRole('button', { name: 'Collect the pay' }).click();
  await expect(job(page, 'Water Filters East')).toHaveCount(0);
  await expectRoadLog(page, 'June Abara pays for Water Filters East: 200 bullets, 40 scrap.');
});

test('an item turns up in the first cache, and goes back to its giver', async ({ page }) => {
  await rollOut(page, 'job-item');
  await editWorld(page, 'w.position = { col: 20, row: 4 };');
  await hereAction(page, 'Visit Sawtooth Market');
  await accept(page, 'The Pump Regulator').click();
  await editWorld(page, 'w.position = { col: 25, row: 18 }; w.stockSeed = 1;');
  await hereAction(page, 'Go into The Heap');
  // With this stock there is a cache at 1,4.
  await editWorld(page, 'w.crawl.at = { x: 1, y: 4 };');
  await page.getByRole('button', { name: 'Loot', exact: true }).click();
  await expectRoadLog(page, 'The crew finds a pump regulator.');
  await editWorld(page, 'w.crawl = null; w.position = { col: 20, row: 4 };');
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal).toContainText('Ready to deliver');
    await expect(journal).toContainText('Sawtooth Market · The City Edge (20,4)');
  });
  await hereAction(page, 'Visit Sawtooth Market');
  await job(page, 'The Pump Regulator').getByRole('button', { name: 'Hand it over' }).click();
  await expect(job(page, 'A Midwife for the Cul-de-Sac')).toBeVisible();
  await expect(job(page, 'The Pump Regulator')).toHaveCount(0);
  await expectRoadLog(page, 'Old Pilar pays for The Pump Regulator: 100 bullets, 20 scrap.');
});

test('an abandoned job can be taken again', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await rollOut(page, 'job-abandon');
  await hereAction(page, 'Visit Gate Nine');
  await openTab(page, 'Jobs');
  await accept(page, 'Transit records').click();
  await expect(accept(page, 'Transit records')).toHaveCount(0);
  await inWindow(page, 'Contracts', async (journal) => {
    await pickRow(page, /^Transit records/, journal);
    await journal.getByRole('button', { name: 'Abandon Transit records' }).click();
    await journal.getByRole('button', { name: 'Abandon this job' }).click();
    await expect(journal).toContainText('No contracts accepted.');
  });
  await page.reload();
  await hereAction(page, 'Visit Gate Nine');
  await openTab(page, 'Jobs');
  await accept(page, 'Transit records').click();
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal).toContainText('In progress');
  });
});

test('an older save keeps its active contract', async ({ page }) => {
  await rollOut(page, 'job-old-save');
  await editWorld(
    page,
    `w.version = 2; w.contract = 'active'; delete w.quests; delete w.stash.cargo;`,
  );
  const source = page.locator('[data-hex="12,7"]');
  await expect(source).toHaveAccessibleName(/Old Transit Hub.*Transit records/);
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal.getByRole('heading', { name: 'Transit records' })).toBeVisible();
    await expect(journal).toContainText('In progress');
  });
});

test('a save loads without a job or mod work the game no longer has', async ({ page }) => {
  await rollOut(page, 'job-lost');
  await editWorld(
    page,
    `w.quests = { gone: { status: 'active', step: 0, acceptedDay: 1 },
                  'transit-records': { status: 'active', step: 0, acceptedDay: 1 } };
     w.explored = {};
     w.modProjects = [{ serial: 'rifle-1', mod: 'gone', left: 4, paid: 0 }];`,
  );
  const source = page.locator('[data-hex="12,7"]');
  await expect(source).toHaveAccessibleName(/Old Transit Hub.*Transit records/);
  await source.hover();
  await expect(page.getByText('Job: Transit records')).toBeVisible();
  await expectRoadLog(page, 'A job no one has work for any more is dropped.');
  await expectRoadLog(page, 'Mod work that can’t be finished is called off.');
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal.getByRole('option')).toHaveCount(1);
  });
});

test('abandoning a job ready to collect warns of its pay', async ({ page }) => {
  await rollOut(page, 'job-ready');
  await editWorld(
    page,
    "w.quests = { 'saint-agnes-clear': { status: 'ready', step: 1, acceptedDay: 1 } };",
  );
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal).toContainText('Done: collect the pay');
    await journal.getByRole('button', { name: /^Abandon/ }).click();
    await journal.getByRole('button', { name: 'Abandon it, and the pay it has earned' }).click();
    await expect(journal).toContainText('No contracts accepted.');
  });
});

/** Leaves the site the crew is in for a settlement, closing the level-up a boss brings. */
async function driveTo(page: Page, patch: string) {
  await editWorld(page, `w.crawl = null; ${patch}`);
  const levelUp = page.getByRole('dialog', { name: /^Level up/ });
  await levelUp.getByRole('button', { name: 'Close', exact: true }).click();
}

/** Steps onto a boss's square from beside it, and fights it to the end. */
async function fightBoss(page: Page, name: string) {
  await page.getByRole('button', { name: 'Forward' }).click();
  await expectRoadLog(page, `${name} is waiting.`);
  await page.getByRole('button', { name: 'Fight', exact: true }).click();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await page.getByRole('button', { name: 'Back to the crawl' }).click();
}

const HERO = `Object.assign(w.crew[0], { hp: 5000, maxHp: 5000, level: 10, xp: 93 });
  w.crew[0].skills.shoot = 4; w.stash.bullets = 1000; w.stockSeed = 1;`;

test('a magic game’s first job beats its boss, pays, and opens the next site', async ({ page }) => {
  await rollOut(page, 'job-magic', true);
  await inWindow(page, 'Leads', async (leads) => {
    await expect(await pickRow(page, 'The Doorman · at The Arcology Annex', leads)).toContainText(
      'At The Arcology Annex, The Blighted Edge.',
    );
  });
  await hereAction(page, 'Visit Last Haven');
  await expect(page.getByRole('region', { name: 'Jobs from Ines Calloway' })).toBeVisible();
  await accept(page, 'The Doorman').click();
  await expect(job(page, 'The Doorman')).toContainText(
    'The Arcology Annex · The Blighted Edge (10,18)',
  );
  // Seeing the mall's hex doesn't show the mall while its boss is still to be named.
  await editWorld(
    page,
    `${HERO} Object.assign(w.crew[0], { level: 1, xp: 0 });
     w.position = { col: 10, row: 18 }; w.explored['blight-edge'].push('24,4');`,
  );
  await expect(page.locator('[data-hex="24,4"]')).not.toHaveAccessibleName(/Charnel Mall/);
  await hereAction(page, 'Go into The Arcology Annex');
  // With this stock the boss is at 1,0 on the second level.
  await editWorld(page, "Object.assign(w.crawl, { level: 1, at: { x: 0, y: 0 }, facing: 'e' });");
  await fightBoss(page, 'The Doorman');
  await expectRoadLog(page, 'Ines Calloway pays for The Doorman: 400 bullets, 60 scrap.');

  await driveTo(page, 'w.position = { col: 16, row: 6 };');
  await inWindow(page, 'Leads', async (leads) => {
    await expect(await pickRow(page, 'Sister Marrow · at The Charnel Mall', leads)).toContainText(
      'At The Charnel Mall, The Blighted Edge.',
    );
  });
  await hereAction(page, 'Visit Mirefold');
  await accept(page, 'Sister Marrow').click();
  await expect(job(page, 'Sister Marrow')).toContainText(
    'The Charnel Mall · The Blighted Edge (24,4)',
  );
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.locator('[data-hex="24,4"]')).toHaveAccessibleName(
    /The Charnel Mall.*Sister Marrow/,
  );
});

test('the dragon’s death ends the magic game’s ladder', async ({ page }) => {
  await rollOut(page, 'job-dragon', true);
  await editWorld(
    page,
    `${HERO} w.map = 'dragon-wastes'; w.position = { col: 26, row: 6 };
     w.ladder.beaten = ['vr-drone', 'spirit-caller', 'orc-warboss', 'vr-overseer', 'troll-brute'];
     w.quests['job-dragon'] = { status: 'active', step: 0, acceptedDay: 1 };`,
  );
  await hereAction(page, 'Go into The Roost');
  // With this stock the boss is at 6,0 on the third level.
  await editWorld(page, "Object.assign(w.crawl, { level: 2, at: { x: 5, y: 0 }, facing: 'e' });");
  await fightBoss(page, 'Cinderjaw');
  await expect(page.getByRole('heading', { name: 'The dragon falls' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep roaming' }).click();
  await expectRoadLog(page, 'Keeper Ilse Dunmore pays for Cinderjaw: 2500 bullets, 400 scrap.');
  await editWorld(page, 'w.crawl = null;');
  await inWindow(page, 'Leads', async (leads) => {
    await expect(await pickRow(page, /^The hunt/, leads)).toContainText(
      'Cinderjaw is dead. The wastes are yours to roam.',
    );
  });
});

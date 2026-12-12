import { checkAtmosphere } from './atmosphere.ts';
import { devices, expect, test } from '@playwright/test';
import { swipeUp } from './touch.ts';
import { inWindow } from './windows.ts';
import { expectRoadLog, hereAction, ROSTER } from './chrome-wastes-world.ts';

// Chrome Wastes settlements, crawl sites, the boss ladder, and hacking from the crew page.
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
  await expectRoadLog(page, 'The rig reaches Rustwater.');
  await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('button', { name: 'Rustwater' })
    .click();
  await page.setViewportSize({ width: 390, height: 680 });
  await expect(page.getByRole('heading', { name: 'Rustwater', exact: true })).toHaveScreenshot(
    'rustwater-phone.png',
  );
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

  // The map's Here popup keeps the pay-in choice between visits.
  await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('button', { name: 'Map' })
    .click();
  const here = page.getByRole('dialog', { name: 'Here' });
  await page.getByRole('button', { name: 'Here', exact: true }).click();
  await here.getByRole('combobox', { name: 'Pay in' }).selectOption('scrap');
  await here.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Here', exact: true }).click();
  await expect(here.getByRole('combobox', { name: 'Pay in' })).toHaveValue('scrap');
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
  await hereAction(page, 'Go into Old Transit Hub');
  await expect(
    page.getByRole('heading', { name: 'Old Transit Hub: Old Transit Hub, level 1' }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Here' })).toContainText('The way out to the rig.');
  // The minimap stands beside the view where there's room, as the fantasy dungeon's does.
  const viewBox = await page.getByRole('img', { name: 'Old Transit Hub view' }).boundingBox();
  const minimap = await page.getByRole('button', { name: 'Expand crawl map' }).boundingBox();
  if (!viewBox || !minimap) throw new Error('Crawl scene did not render');
  expect(minimap.x).toBeGreaterThan(viewBox.x + viewBox.width);
  await page.getByRole('button', { name: 'Expand crawl map' }).click();
  const map = page.getByRole('dialog', { name: 'Crawl map' });
  await expect(map.getByRole('img', { name: 'Crawl map' })).toBeVisible();
  await expect(map).toContainText('The way out to the rig.');
  await expect(map.locator('.map-key')).toHaveText('⇧ way out to the rig');
  await expect(map.locator('.map-legend')).toContainText('meters');
  await expect(map.getByRole('img', { name: 'Crawl map' })).toHaveScreenshot(
    'old-transit-hub-map.png',
    { threshold: 0.05 },
  );
  await map.getByRole('button', { name: 'Close map' }).click();
  await expect(map).toHaveCount(0);
  await expect(
    page.getByText('An abandoned ticket terminal and an inactive sentry stand ahead.'),
  ).toBeVisible();
  const view = page.getByRole('img', { name: 'Old Transit Hub view' });
  const snapshot = { animations: 'disabled', threshold: 0.05 } as const;
  await expect(view).toHaveScreenshot('old-transit-hub.png', snapshot);
  await page.setViewportSize({ width: 390, height: 680 });
  await expect(view).toHaveScreenshot('old-transit-hub-phone.png', snapshot);
  await page.screenshot({ path: testInfo.outputPath('crawl.png'), fullPage: true });
  const toRig = page.getByRole('button', { name: 'Back to the rig' });
  await expect(toRig).toHaveClass('create');
  // The square ahead, tapped on the full map, walks the crew there (Sam's call).
  const crew = () =>
    page.evaluate(() => {
      const world = JSON.parse(localStorage.getItem('wastes-crawler.chrome.world') as string);
      return world.crawl as { at: { x: number; y: number }; facing: 'n' | 'e' | 's' | 'w' };
    });
  const start = await crew();
  const step = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[start.facing];
  const ahead = { x: start.at.x + (step?.[0] ?? 0), y: start.at.y + (step?.[1] ?? 0) };
  await page.getByRole('button', { name: 'Expand crawl map' }).click();
  const point = await map.getByRole('img', { name: 'Crawl map' }).evaluate((svg, at) => {
    const matrix = (svg as SVGSVGElement).getScreenCTM();
    if (!matrix) throw new Error('Crawl map is offscreen');
    const cell = Number((svg as SVGSVGElement).dataset.cellSize);
    const screen = new DOMPoint((at.x + 0.5) * cell, (at.y + 0.5) * cell).matrixTransform(matrix);
    return { x: screen.x, y: screen.y };
  }, ahead);
  await page.mouse.click(point.x, point.y);
  await expect(map).toHaveCount(0);
  await expect.poll(async () => (await crew()).at).toEqual(ahead);
  await expect(toRig).not.toHaveClass('create');
  await page.getByRole('button', { name: 'Turn right' }).click();
  await expect(view).toHaveScreenshot('old-transit-hub-side-corridor.png', snapshot);
  await page.getByRole('button', { name: 'Turn left' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(toRig).toHaveClass('create');
  await toRig.click();
  await expectRoadLog(page, 'The crew comes back out of Old Transit Hub after 2 minutes.');
  await expect(page.getByRole('heading', { name: 'The City Edge: day 3' })).toBeVisible();
});

for (const [name, map, col, row, entry, snapshot] of [
  ['The Chop Shop', 'city-edge', 10, 20, 'A stripped chassis hangs', 'chop-shop'],
  ['Halvorsen Relay Station', 'dead-suburbs', 12, 17, 'Red status lamps glow', 'relay-station'],
] as const) {
  test(`draws ${name}'s entrance on desktop and phone`, async ({ page }) => {
    await page.addInitScript((roster) => {
      localStorage.setItem('wastes-crawler.chrome.operators', roster);
    }, ROSTER);
    await page.goto('/#/chrome/wastes/seed/crawl-1');
    await page.getByRole('checkbox', { name: 'Rook' }).check();
    await page.getByRole('button', { name: 'Roll out' }).click();
    await expect(page.getByRole('region', { name: 'Status' })).toBeVisible();
    await page.evaluate(
      ({ map, col, row }) => {
        const key = 'wastes-crawler.chrome.world';
        const world = JSON.parse(localStorage.getItem(key) as string);
        world.map = map;
        world.position = { col, row };
        world.ladder.beaten = map === 'dead-suburbs' ? ['razor', 'dogfather'] : [];
        localStorage.setItem(key, JSON.stringify(world));
      },
      { map, col, row },
    );
    await page.reload();
    await hereAction(page, `Go into ${name}`);
    await expect(page.getByRole('region', { name: 'Here' })).toContainText(entry);
    const view = page.getByRole('img', { name: `${name} view` });
    const options = { animations: 'disabled', threshold: 0.05 } as const;
    await expect(view).toHaveScreenshot(`${snapshot}.png`, options);
    await page.setViewportSize({ width: 390, height: 680 });
    await expect(view).toHaveScreenshot(`${snapshot}-phone.png`, options);
    if (snapshot === 'relay-station') await checkAtmosphere(page, view, snapshot);
  });
}

// Chrome Wastes phase 6e: the boss ladder, the ending, and levelling up.
test('follows the leads up the ladder to the ending, and levels up', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  const readLeads = async (text: string) => {
    await page.getByRole('button', { name: 'Leads', exact: true }).click();
    const leads = page.getByRole('dialog', { name: 'Leads' });
    await expect(leads.getByRole('region', { name: 'Leads' })).toContainText(text);
    await leads.getByRole('button', { name: 'Close', exact: true }).click();
  };
  await readLeads('Razor Kane, at The Chop Shop (The City Edge)');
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
  await readLeads('The Warden is dead.');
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

test('scrolls the long Crew and rig page on desktop and mobile', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    const rook = world.crew[0];
    rook.edges = ['spellcaster', 'summoner'];
    rook.spells = ['arson', 'blast', 'blastwave', 'bless', 'cleanse-toxin', 'cloak', 'curse'];
    rook.designs = Array.from({ length: 12 }, (_, i) => ({
      id: `spirit-${i + 1}`,
      name: `Spirit ${i + 1}`,
      form: 'spirit-form-i',
      powers: [],
    }));
    rook.programs = [
      { id: 'stun', kind: 'verb', from: 'bought' },
      { id: 'avatar', kind: 'subject', from: 'bought' },
    ];
    localStorage.setItem(key, JSON.stringify(world));
  });

  for (const viewport of [
    { width: 1200, height: 600 },
    { width: 390, height: 700 },
  ]) {
    await page.setViewportSize(viewport);
    await page.reload();
    // A window 600 pixels tall counts as a landscape phone: the tabs wait in the ☰ menu.
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Windows' })
      .getByRole('button', { name: 'Crew and rig', exact: true })
      .click();
    const tab = page.getByRole('button', { name: 'Crew and rig' });
    const crew = page.getByRole('region', { name: 'Crew and rig' });
    const magic = crew.getByRole('region', { name: 'Magic' });
    await expect(magic.getByRole('group', { name: "Rook's spells" })).toBeVisible();
    await expect(magic.getByText(/Spirit 12/)).toBeAttached();
    await expect(crew.getByRole('checkbox', { name: 'Stun (verb, bought)' })).toBeAttached();

    await crew.focus();
    const top = await magic.evaluate((el) => el.getBoundingClientRect().top);
    await page.keyboard.press('PageDown');
    await expect.poll(() => crew.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect
      .poll(() => magic.evaluate((el) => el.getBoundingClientRect().top))
      .toBeLessThan(top);

    await page.keyboard.press('End');
    await expect(crew.getByRole('region', { name: 'Road log' })).toBeInViewport();
    await expect(tab).toBeInViewport();
  }
});

// Chrome Wastes phase 7b: jacking into a crawl site's network and running a program.
test.describe('Cyberspace on a phone', () => {
  const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
  test.use({
    viewport: { width: 320, height: 568 },
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  });

  test('jacks into the Old Transit Hub’s network at a safe and runs a program', async ({
    page,
  }) => {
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
    await hereAction(page, 'Go into Old Transit Hub');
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
    await page.getByRole('button', { name: 'Jack in', exact: true }).click();
    const network = page.getByRole('dialog', { name: 'Network' });
    await network.getByRole('button', { name: 'Jack in here' }).click();
    await network.getByRole('button', { name: 'To cyberspace' }).click();
    await expect(
      page.getByRole('heading', { name: 'Old Transit Hub: the network, round 1' }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Network nodes' })).toContainText(
      '▶ Safe at 2,6',
    );
    const jackOut = page.getByRole('button', { name: 'Jack out' });
    await expect(jackOut).not.toBeInViewport();
    await expect(async () => {
      await swipeUp(page, 150, 525);
      await expect(jackOut).toBeInViewport({ ratio: 1, timeout: 300 });
    }).toPass({ timeout: 5000 });
    await expect(page.getByRole('button', { name: 'Back to the crew' })).toBeInViewport({
      ratio: 1,
    });
    await page.getByRole('combobox', { name: 'Target' }).selectOption({ label: 'Safe at 2,6' });
    await page.getByRole('button', { name: 'Run (Main)' }).click();
    await expect(page.getByRole('region', { name: 'Net log' })).toContainText(
      /The safe at 2,6 is unlocked\.|Unlock Door fails against the network's security\./,
    );
    await page.getByRole('button', { name: 'End round' }).click();
    await expect(
      page.getByRole('heading', { name: 'Old Transit Hub: the network, round 2' }),
    ).toBeVisible();
    await jackOut.tap();
    await expect(
      page.getByRole('heading', { name: /Old Transit Hub: Old Transit Hub, level 1/ }),
    ).toBeVisible();
  });
});

test('delivering the transit records opens the Gate Nine codesmith on later visits', async ({
  page,
}) => {
  await page.addInitScript(
    (roster) => localStorage.setItem('wastes-crawler.chrome.operators', roster),
    ROSTER,
  );
  await page.goto('/#/chrome/wastes/seed/contract');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  const screens = page.getByRole('navigation', { name: 'Screens' });
  const gate = screens.getByRole('button', { name: 'Gate Nine', exact: true });
  const source = page.locator('[data-hex="12,7"]');
  await expect(source).toHaveAccessibleName(/Unexplored/);
  await gate.click();
  const contract = page.getByRole('region', { name: 'Contract' });
  const kit = contract.getByRole('button', { name: /Buy a remote link kit/ });
  await expect(kit).toHaveCount(0);
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal).toHaveText('No contracts accepted.');
  });
  await contract.getByRole('button', { name: 'Accept contract' }).click();
  await screens.getByRole('button', { name: 'Map', exact: true }).click();
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal.getByRole('heading', { name: 'Transit records' })).toBeVisible();
    await expect(journal).toContainText('In progress');
    await expect(journal).toContainText('Old Transit Hub');
    await expect(journal).toContainText('City Edge (12,7)');
  });
  await expect(source).toHaveClass(/quest/);
  await expect(source).toHaveAccessibleName(/Old Transit Hub.*Transit records/);
  // Resume an older active save (no charted target) with the copied file and enough credits for the purchase.
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    world.explored[world.map] = world.explored[world.map].filter((h: string) => h !== '12,7');
    world.stash.paydata.push({ site: 'transit-hub', holder: 'rook', value: 500 });
    world.crew[0].cash = 2000;
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  await expect(source).toHaveAccessibleName(/Old Transit Hub/);
  await expect(source).not.toHaveClass(/quest/);
  await expect(page.locator('[data-hex="2,12"]')).toHaveAccessibleName(
    /Gate Nine.*Transit records/,
  );
  await gate.click();
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal).toContainText('Ready to deliver');
    await expect(journal).toContainText('Return the transit datafile to Gate Nine.');
  });
  await contract.getByRole('button', { name: /Deliver datafile/ }).click();
  await expect(kit).toBeVisible();
  await page.reload();
  await gate.click();
  await inWindow(page, 'Contracts', async (journal) => {
    await expect(journal).toContainText('Completed');
    await expect(journal).toContainText('codesmith counter is open');
  });
  await kit.click();
  await screens.getByRole('button', { name: 'Crew and rig' }).click();
  await expect(page.getByRole('region', { name: 'Hacking' })).toContainText(
    '1 remote link kits in the rig',
  );
});

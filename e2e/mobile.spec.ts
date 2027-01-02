import { devices, expect, test, type Page, type Locator } from '@playwright/test';
import { swipeUp } from './touch.ts';
import { ROSTER } from './chrome-wastes-world.ts';
import { openSheetTab } from './party-sheets.ts';
import { importAndOpen } from './wizard.ts';
import { closeWindow, openWindow } from './windows.ts';

// Phones, installing, and offline play: the About page, the full-screen toggle, the web app
// manifest and service worker, and the world screens at phone width.
const starters = ['snag', 'grukk'].map((n) => `tools/sim/parties/starter/${n}.json`);
const WORLD_KEY = 'wastes-crawler.world';
// A phone's screen and touch, without the device's browser choice (a describe can't set that).
const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
const pixel = { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch };

/** No screen is wider than the phone: nothing scrolls sideways. */
async function fitsWidth(page: Page) {
  const over = await page.evaluate(() =>
    [...document.querySelectorAll('#app *')]
      // Drawing inside an SVG is clipped to it; the SVG itself is checked.
      .filter((el) => !el.parentElement?.closest('svg'))
      .filter((el) => !el.closest('.map-wrap'))
      // The bar's readouts scroll sideways in their own row; the row itself is checked.
      .filter((el) => !el.parentElement?.closest('.bar-status'))
      // Later pages of text wait off to the side, as does the unseen copy that measures tabs.
      .filter((el) => !el.parentElement?.closest('.pages-box, .tabs-copy'))
      .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
      .map((el) => `${el.tagName}.${el.getAttribute('class') ?? ''}`),
  );
  expect(over).toEqual([]);
}

/** The exploration screen fits the window: neither it nor the page scrolls. */
async function fitsScreen(page: Page) {
  const fits = await page.locator('.world.exploration').evaluate((screen) => {
    const doc = document.scrollingElement as Element;
    return (
      screen.scrollHeight <= screen.clientHeight + 1 &&
      screen.scrollWidth <= screen.clientWidth + 1 &&
      doc.scrollHeight <= doc.clientHeight + 1
    );
  });
  expect(fits).toBe(true);
}

test.describe('on a phone', () => {
  test.use(pixel);

  test('fits the setup and reference screens at 320 pixels', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const route of ['/world', '/arena', '/builder', '/settings', '/help', '/about']) {
      await page.goto(`/#${route}`);
      await fitsWidth(page);
    }
  });

  for (const route of ['/editor', '/maps']) {
    test(`swipes past the tools and map to the panels in ${route}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto(`/#${route}`);
      const problems = page.getByRole('heading', { name: 'Problems' });
      await expect(problems).not.toBeInViewport();
      await expect(async () => {
        await swipeUp(page, 160, 525);
        await expect(problems).toBeInViewport({ ratio: 1, timeout: 300 });
      }).toPass({ timeout: 5000 });
    });
  }

  test('opens About from the menu, with install steps and credits', async ({ page }) => {
    await page.goto('/#/builder/new');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('link', { name: 'About' }).click();
    await expect(page.getByRole('heading', { name: 'About', level: 1 })).toBeVisible();
    // Too many topics for a row of tabs on a phone.
    const topic = page.getByRole('combobox', { name: 'About topics' });
    await topic.selectOption('Phone or offline');
    await expect(page.getByRole('region', { name: 'Play anywhere' })).toContainText(
      'Add to Home Screen',
    );
    await topic.selectOption('Why this game');
    await expect(page.getByRole('region', { name: 'Why this game' })).toContainText(
      "The Bard's Tale",
    );
    await topic.selectOption('If you like it');
    await expect(page.getByRole('region', { name: 'If you like this game' })).toContainText(
      'Forbidden Lands',
    );
    await topic.selectOption('Credits');
    await expect(page.getByRole('region', { name: 'Credits' })).toContainText(
      'Worlds Without Number',
    );
    await topic.selectOption('Software');
    await expect(page.getByRole('region', { name: 'Software' })).toContainText('OFL-1.1');
    await fitsWidth(page);
  });

  test('opens Help from the menu, with the keys as set', async ({ page }) => {
    await page.goto('/#/builder/new');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('link', { name: 'Help' }).click();
    await expect(page.getByRole('heading', { name: 'Help', level: 1 })).toBeVisible();
    await expect(page.getByText('It is designed that way')).toBeVisible();
    const topic = page.getByRole('combobox', { name: 'Help topics' });
    await topic.selectOption('Dungeons');
    await expect(page.getByRole('row', { name: 'Forward W or ↑' })).toBeVisible();
    await topic.selectOption('Strain');
    await expect(page.getByRole('heading', { name: 'Strain (stress)' })).toBeVisible();
    await fitsWidth(page);
  });

  test('taps ⓘ to read a spell, with its in-game line', async ({ page }) => {
    await importAndOpen(page, 'tools/sim/parties/starter/fizzwick.json', 'Fizzwick');
    const sheet = page.getByTestId('character-sheet');
    await openSheetTab(page, 'Magic');
    await sheet.getByRole('button', { name: 'About The Coruscating Coffin' }).tap();
    const dialog = page.getByRole('dialog', { name: 'The Coruscating Coffin' });
    await expect(dialog).toContainText('In game: 1d8 per caster level to one enemy');
    // It takes focus, and Escape hands it back to the ⓘ that opened it.
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(sheet.getByRole('button', { name: 'About The Coruscating Coffin' })).toBeFocused();
    await sheet.getByRole('button', { name: 'About The Coruscating Coffin' }).tap();
    await dialog.getByRole('button', { name: 'Close' }).tap();
    await expect(dialog).toHaveCount(0);
  });

  test('holds a creation choice and a level-up skill to read their descriptions', async ({
    page,
  }) => {
    async function hold(control: Locator) {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      if (!box) throw new Error('Missing control');
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
      });
      const dialog = page.getByRole('dialog').filter({ hasNotText: /^Level up/ });
      await expect(dialog).toBeVisible();
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
      return dialog;
    }
    await page.addInitScript(
      (roster) => localStorage.setItem('wastes-crawler.chrome.operators', roster),
      ROSTER,
    );
    await page.goto('/#/chrome/wastes/seed/road-1');
    await page.getByRole('checkbox', { name: 'Rook' }).check();
    await page.getByRole('button', { name: 'Roll out' }).tap();
    await page.getByRole('button', { name: 'Character creation' }).tap();
    const roll = page.getByRole('button', { name: 'Roll 3d6 in order' });
    const help = await hold(roll);
    await expect(help).toContainText('replace one roll with 14');
    await help.getByRole('button', { name: 'Close' }).tap();
    await expect(page.getByText(/^Rolled:/)).toHaveCount(0);
    await roll.tap();
    await expect(page.getByText(/^Rolled:/)).toBeVisible();
    await page.getByRole('button', { name: /^Next: Background/ }).tap();
    await expect(page.getByRole('heading', { name: /2\. Background/ })).toBeInViewport();
    await page.getByRole('button', { name: 'Cancel', exact: true }).tap();

    await page.evaluate(() => {
      const key = 'wastes-crawler.chrome.world';
      const world = JSON.parse(localStorage.getItem(key) as string);
      world.crew[0].skillPoints = 3;
      localStorage.setItem(key, JSON.stringify(world));
    });
    await page.reload();
    await page.getByRole('button', { name: 'Crew and rig' }).tap();
    await page.getByRole('button', { name: 'Spend points and picks' }).tap();
    const dialog = page.getByRole('dialog', { name: 'Level up: Rook' });
    const skill = dialog.getByRole('combobox', { name: 'Skill', exact: true });
    await skill.selectOption('fix');
    const skillHelp = await hold(skill);
    await expect(skillHelp).toContainText('Create and repair devices');
    await skillHelp.getByRole('button', { name: 'Close' }).tap();
    await expect(dialog).toContainText('3 skill points');
  });

  test('scrolls Chrome Wastes setup and rolls out with the action in view', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 680 });
    await page.goto('/#/chrome/wastes');
    await page
      .getByRole('region', { name: 'Slot 1' })
      .getByRole('button', { name: 'New game' })
      .tap();
    const setup = page.getByRole('main');
    const rollOut = page.getByRole('button', { name: 'Roll out' });
    await expect(rollOut).toBeInViewport({ ratio: 1 });
    await expect(rollOut).toBeDisabled();

    await page.getByRole('button', { name: 'Use the starter crew' }).tap();
    await expect(rollOut).toBeEnabled();

    // Swipe the setup form itself, with the action bar still visible.
    const bounds = await setup.boundingBox();
    if (!bounds) throw new Error('Chrome setup has no scrollable area');
    expect(await setup.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    await swipeUp(page, bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.75);
    await expect.poll(() => setup.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(rollOut).toBeInViewport({ ratio: 1 });

    await rollOut.tap();
    await expect(page).toHaveURL(/#\/chrome\/wastes\/slot\/1$/);
    await expect(page.getByRole('button', { name: 'Crew and rig' })).toBeVisible();
  });

  test('opens Chrome campaign screens from the menu and returns to the same slot', async ({
    page,
  }) => {
    await page.goto('/#/chrome/wastes');
    const slot = page.getByRole('region', { name: 'Slot 2' });
    await slot.getByRole('button', { name: 'New game' }).tap();
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.tap();
    await expect(page.getByRole('navigation', { name: 'Sections' })).toContainText('Operators');
    await menu.tap();
    await page.getByRole('button', { name: 'Use the starter crew' }).tap();
    await page.getByRole('button', { name: 'Roll out' }).tap();
    const pick = async (name: string) => {
      await menu.tap();
      await page
        .getByRole('navigation', { name: 'Windows' })
        .getByRole('button', { name, exact: true })
        .tap();
    };
    await pick('Crew and rig');
    await expect(page.getByRole('region', { name: 'Crew and rig' })).toBeVisible();
    await pick('Gate Nine');
    const town = page.getByRole('region', { name: 'Town services' });
    await expect(town).toBeVisible();
    for (const name of ['Road log', 'Leads']) {
      await pick(name);
      const dialog = page.getByRole('dialog', { name });
      await expect(dialog.getByRole('region', { name })).toBeVisible();
      await dialog.getByRole('button', { name: 'Close' }).tap();
      await expect(town).toBeVisible();
    }
    await pick('Character creation');
    await page.getByRole('button', { name: 'Cancel', exact: true }).tap();
    await expect(town).toBeVisible();
    await expect(page).toHaveURL(/slot\/2$/);
    await pick('Return to campaign slots');
    await expect(slot.getByRole('link', { name: 'Continue' })).toBeVisible();
    await menu.tap();
    await expect(page.getByRole('navigation', { name: 'Sections' })).toContainText('Overland');
  });

  test('fits the Chrome map and crawl on one screen, upright and on its side', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(
      (roster) => localStorage.setItem('wastes-crawler.chrome.operators', roster),
      ROSTER,
    );
    await page.goto('/#/chrome/wastes/seed/crawl-1');
    await page.getByRole('checkbox', { name: 'Rook' }).check();
    await page.getByRole('button', { name: 'Roll out' }).tap();
    const crew = page.getByRole('region', { name: 'Crew', exact: true });
    const hexMap = page.getByRole('group', { name: 'The City Edge' });
    const sizes = [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ];
    for (const size of sizes) {
      await page.setViewportSize(size);
      // The City Edge is wider than tall, so it stays north-up with the phone on its side too.
      await expect(hexMap).not.toHaveAttribute('data-west-up', 'true');
      await page.locator('[data-hex="3,12"] .hit').tap();
      await expect(page.getByRole('region', { name: 'Status' })).toContainText('· 1 hex');
      for (const name of ['Travel there', 'Drive today only', 'Make camp', 'Road log']) {
        await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
      }
      await expect(page.locator('.map-wrap')).toBeInViewport({ ratio: 1 });
      expect((await page.locator('.map-wrap').boundingBox())?.height).toBeGreaterThan(150);
      await expect(crew).toBeInViewport({ ratio: 1 });
      await fitsScreen(page);
    }
    await page.getByRole('button', { name: 'Drive today only' }).tap();
    await expect(page.getByRole('region', { name: 'Status' })).toContainText('7/8 of the day left');

    // Into the Old Transit Hub at 12,7.
    await page.evaluate(() => {
      const key = 'wastes-crawler.chrome.world';
      const world = JSON.parse(localStorage.getItem(key) as string);
      world.position = { col: 12, row: 7 };
      localStorage.setItem(key, JSON.stringify(world));
    });
    await page.reload();
    await page.getByRole('button', { name: 'Here', exact: true }).tap();
    await page.getByRole('button', { name: 'Go into Old Transit Hub' }).tap();
    const view = page.getByRole('img', { name: 'Old Transit Hub view' });
    const pad = page.getByRole('group', { name: 'Move', exact: true });
    const explore = page.getByRole('group', { name: 'Explore' });
    for (const size of [...sizes].reverse()) {
      await page.setViewportSize(size);
      await expect(view).toBeInViewport({ ratio: 1 });
      expect((await view.boundingBox())?.height).toBeGreaterThan(140);
      await expect(page.getByRole('button', { name: 'Expand crawl map' })).toBeInViewport();
      for (const button of [
        ...(await pad.getByRole('button').all()),
        ...(await explore.getByRole('button').all()),
      ]) {
        await expect(button).toBeInViewport({ ratio: 1 });
      }
      await expect(crew).toBeInViewport({ ratio: 1 });
      await fitsScreen(page);
    }
    expect(await padRows(pad)).toEqual([
      ['Turn left', 'Forward', 'Turn right', 'Step left', 'Back', 'Step right'],
    ]);
    await pad.getByRole('button', { name: 'Turn right' }).tap();
    await expect(page.getByRole('region', { name: 'Status' })).toContainText('Facing east');
  });

  test('swipes to the last Chrome campaign slot and opens setup', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 480 });
    await page.goto('/#/chrome/wastes');
    const start = page
      .getByRole('region', { name: 'Slot 3' })
      .getByRole('button', { name: 'New game' });
    await expect(start).not.toBeInViewport();
    await expect(async () => {
      await swipeUp(page, 180, 440);
      await expect(start).toBeInViewport({ ratio: 1, timeout: 250 });
    }).toPass({ timeout: 5000 });
    await start.tap();
    await expect(page.getByRole('button', { name: 'Roll out' })).toBeInViewport();
  });

  test('has Chrome skirmish orders in view on a short phone screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 560 });
    await page.addInitScript(
      (roster) => localStorage.setItem('wastes-crawler.chrome.operators', roster),
      ROSTER,
    );
    await page.goto('/#/chrome/skirmish/seed/e2e-2');
    await page.getByRole('checkbox', { name: 'Rook' }).check();
    await page.getByRole('button', { name: 'Fight', exact: true }).tap();
    const orders = page.getByRole('region', { name: "Rook's orders" });
    const rifle = orders.getByRole('button', { name: /^Shoot: Rifle/ });
    await expect(rifle).toBeInViewport({ ratio: 1 });
    await rifle.tap();
    await expect(
      page.getByRole('region', { name: 'Your crew' }).getByTitle(/Rifle 5\/6/),
    ).toBeVisible();
  });

  test('plays the map, a town, and a dungeon in one column', async ({ page }) => {
    await page.goto('/#/arena');
    await page.getByLabel('Import character files').setInputFiles(starters);
    await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(2);
    await page.goto('/#/world');
    await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
    await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
    await page
      .getByRole('combobox', { name: 'Front row, slot 2' })
      .selectOption({ label: 'Grukk' });
    await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('mobile-e2e');
    await page.getByRole('button', { name: 'Start a new world' }).click();
    await page.getByRole('button', { name: 'Begin the journey' }).click();

    const map = page.locator('.map-wrap');
    const party = page.getByRole('region', { name: 'Party' });
    expect((await map.boundingBox())?.width).toBeGreaterThan(300);
    await expect(party).toBeInViewport({ ratio: 1 });
    await fitsWidth(page);

    // Rotating the phone turns the overland chart clockwise without losing hex input.
    const portrait = viewport;
    await page.setViewportSize({ width: portrait.height, height: portrait.width });
    const hexMap = page.getByRole('group', { name: 'Overland map' });
    await expect(hexMap).toHaveAttribute('data-west-up', 'true');
    const directions = hexMap.locator('.map-bearings text');
    const west = await directions.first().boundingBox();
    const east = await directions.last().boundingBox();
    if (!west || !east) throw new Error('Missing map bearings');
    expect(west.y).toBeLessThan(east.y);
    const targetHex = hexMap.locator('[data-hex="3,7"]');
    await targetHex.locator('.hit').tap();
    await expect(targetHex).toHaveClass(/destination/);
    await targetHex.locator('.hit').tap();
    await expect(party).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(portrait);
    await expect(hexMap).not.toHaveAttribute('data-west-up', 'true');
    await expect(page.getByRole('button', { name: 'Export save' })).toBeHidden();
    await openWindow(page, 'Save');
    await expect(page.getByRole('button', { name: 'Export save' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abandon world' })).toBeVisible();
    await closeWindow(page);
    await expect(page.getByRole('button', { name: 'Abandon world' })).toBeHidden();

    // Every control on the screen is big enough to tap.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#app button, #app select')]
        .filter((el) => el.getClientRects().length > 0)
        .filter((el) => el.getBoundingClientRect().height < 44)
        .map((el) => el.textContent || el.getAttribute('aria-label')),
    );
    expect(small).toEqual([]);

    await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
    await expect(page.getByRole('button', { name: 'Back to the map' })).toBeVisible();
    await fitsWidth(page);
    await page.getByRole('button', { name: 'Back to the map' }).click();

    await page.evaluate((key) => {
      const save = JSON.parse(localStorage.getItem(key) as string);
      save.position = { col: 5, row: 10 };
      save.visited.push('4,9', '5,10');
      localStorage.setItem(key, JSON.stringify(save));
    }, WORLD_KEY);
    await page.reload();
    await page.getByRole('button', { name: 'Continue journey' }).click();
    await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();

    await page.setViewportSize({ width: 320, height: 568 });

    expect(await padRows(page.getByRole('group', { name: 'Move', exact: true }))).toEqual([
      ['Turn left', 'Forward', 'Turn right'],
      ['Step left', 'Back', 'Step right'],
    ]);

    // The map is walls and found features until expanded. Movement and the PCs fit below the view.
    const preview = page.getByRole('button', { name: 'Expand dungeon map' });
    await expect(preview.locator('.wall-outline')).toHaveAttribute('d', /^M/);
    await expect(preview.locator('line:not(.door), .mapped-floor')).toHaveCount(0);
    const view = await page.getByRole('img', { name: 'Dungeon view' }).boundingBox();
    expect(view?.height).toBeGreaterThan(100);
    const mapButton = await preview.boundingBox();
    const stage = await page.locator('.dungeon-main').boundingBox();
    if (!view || !mapButton || !stage) throw new Error('Dungeon scene did not render');
    expect(view.width).toBeCloseTo(stage.width, 0);
    expect(mapButton.width).toBeGreaterThanOrEqual(90);
    expect(mapButton.x).toBeGreaterThan(view.x + view.width * 0.65);
    expect(mapButton.x).toBeLessThan(view.x + view.width);
    expect(mapButton.y).toBeCloseTo(stage.y, 0);
    expect(mapButton.y + mapButton.height).toBeLessThan(view.y + view.height);
    const forward = page.getByRole('button', { name: 'Forward' });
    const pad = await forward.boundingBox();
    if (!pad) throw new Error('Dungeon pad is offscreen');
    expect(pad.height).toBeGreaterThanOrEqual(44);
    expect(pad.y).toBeGreaterThanOrEqual(view.y + view.height);
    await forward.tap();
    await expect(page.locator('.world-bar')).toContainText('step 2 of 12');
    await expect(party).toBeInViewport({ ratio: 1 });
    await fitsWidth(page);

    await preview.tap();
    const expanded = page.getByRole('img', { name: 'Map of The Upper Barrow' });
    await expect(expanded.locator('.mapped-floor')).toHaveCSS('fill', 'rgba(166, 171, 178, 0.24)');
    await expect(party).toBeInViewport({ ratio: 1 });
    const at = await expanded.evaluate((svg: SVGSVGElement) => {
      const pawn = svg.querySelector('.party');
      const matrix = svg.getScreenCTM();
      if (!pawn || !matrix) throw new Error('Dungeon map content is missing');
      const marker = pawn.getBoundingClientRect();
      const square = 16 * matrix.d;
      return { x: marker.x + marker.width / 2, y: marker.y + marker.height / 2 - 2 * square };
    });
    await page.touchscreen.tap(at.x, at.y);
    await expect(page.locator('.world-bar')).not.toContainText('step 2 of 12');
    await expect(expanded).toHaveCount(0);

    // On a phone the dungeon's journal is behind Actions.
    await page.getByRole('button', { name: 'Actions', exact: true }).tap();
    await page.getByRole('button', { name: 'Journal', exact: true }).tap();
    await expect(page.getByRole('dialog', { name: 'Journey log' })).toBeVisible();
    expect(
      await page
        .locator('.world.exploration')
        .evaluate(
          (screen) =>
            screen.scrollHeight <= screen.clientHeight + 1 &&
            screen.scrollWidth <= screen.clientWidth + 1,
        ),
    ).toBe(true);
  });
});

test('keeps hover text, not ⓘ buttons, with a mouse', async ({ page }) => {
  await importAndOpen(page, 'tools/sim/parties/starter/fizzwick.json', 'Fizzwick');
  const sheet = page.getByTestId('character-sheet');
  await openSheetTab(page, 'Magic');
  await expect(sheet.getByText('The Coruscating Coffin')).toHaveAttribute('title', /In game:/);
  await expect(sheet.getByRole('button', { name: /^About / })).toHaveCount(0);
});

test('toggles full screen from the menu', async ({ page }) => {
  await page.goto('/#/builder/new');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Leave full screen' }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
});

test('links a web app manifest with installable icons', async ({ page, request }) => {
  await page.goto('/#/builder/new');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(href as string)).json();
  expect(manifest).toMatchObject({
    name: 'Wastes Crawler',
    display: 'fullscreen',
    start_url: './',
  });
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('keeps playing with no connection after one visit', async ({ page, context }) => {
    await page.goto('/#/builder/new');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // The first load isn't controlled by the worker; a reload is.
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Next: Attributes ▸' })).toBeVisible();
    await page.goto('/#/about');
    await expect(page.getByRole('heading', { name: 'About', level: 1 })).toBeVisible();
  });
});

/** The move pad's buttons by row, top to bottom, each left to right; the rows must fill the pad. */
async function padRows(pad: Locator): Promise<string[][]> {
  const box = await pad.boundingBox();
  const buttons = await Promise.all(
    (await pad.getByRole('button').all()).map(async (b) => ({
      name: (await b.getAttribute('aria-label')) ?? '',
      box: await b.boundingBox(),
    })),
  );
  const rows = new Map<number, { name: string; x: number; right: number }[]>();
  for (const { name, box: b } of buttons) {
    if (!b) throw new Error(`${name} is not drawn`);
    const y = Math.round(b.y);
    rows.set(y, [...(rows.get(y) ?? []), { name, x: b.x, right: b.x + b.width }]);
  }
  return [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, row]) => {
      const sorted = row.sort((a, b) => a.x - b.x);
      expect(sorted.at(-1)?.right ?? 0).toBeGreaterThan((box?.x ?? 0) + (box?.width ?? 0) - 8);
      return sorted.map((r) => r.name);
    });
}

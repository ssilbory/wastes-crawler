import { devices, expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { hereAction, makeCamp, ROSTER } from './chrome-wastes-world.ts';

async function start(page: Page) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
}
async function jackIn(
  page: Page,
  at: { x: number; y: number },
  { wireless, seed }: { wireless?: string; seed?: number } = {},
) {
  await page.evaluate(
    ({ at, rng }) => {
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
        { id: 'stun', kind: 'verb', from: 'bought' },
        { id: 'avatar', kind: 'subject', from: 'bought' },
        { id: 'barrier', kind: 'subject', from: 'bought' },
      ];
      rook.loaded = rook.programs.map((p: { id: string }) => p.id);
      if (rng) w.rng = rng;
      w.access = { [rook.id]: 4 };
      w.crawl.at = at;
      localStorage.setItem(key, JSON.stringify(w));
    },
    { at, rng: seed === undefined ? null : createRng(seed).state() },
  );
  await page.reload();
  await page.getByRole('button', { name: 'Jack in', exact: true }).click();
  const network = page.getByRole('dialog', { name: 'Network' });
  if (wireless) {
    await network.getByRole('combobox', { name: 'Wireless to' }).selectOption({ label: wireless });
    await network.getByRole('button', { name: /Jack in wireless/ }).click();
  } else await network.getByRole('button', { name: 'Jack in here' }).click();
  await network.getByRole('button', { name: 'To cyberspace' }).click();
}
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

  test('targets a watchdog by touch with a damaged Demon and a fragged one', async ({ page }) => {
    await enterRelay(page);
    await page.evaluate(() => {
      const key = 'wastes-crawler.chrome.world';
      const world = JSON.parse(localStorage.getItem(key) as string);
      const net = world.sites[world.crawl.site].net;
      net.fragged['demon-0'] = world.crawl.minutes + 60;
      net.damage['demon-1'] = 3;
      localStorage.setItem(key, JSON.stringify(world));
    });
    await jackIn(page, { x: 3, y: 0 });
    await page.getByRole('tab', { name: 'Defenders' }).tap();
    const panel = page.getByRole('region', { name: 'Defenders' });
    const dog = panel.getByRole('button', { name: /Veteran Tech/ });
    await expect(panel.getByRole('button')).toHaveCount(2);
    await expect(panel.getByRole('button', { name: /Siren/ })).toContainText('HP 5/8');
    await dog.tap();
    await expect(dog).toHaveAttribute('aria-pressed', 'true');
    await expect(panel).toHaveScreenshot('relay-defenders-phone.png', { scale: 'css' });
    await page.getByRole('tab', { name: 'Run', exact: true }).tap();
    await expect(page.getByRole('combobox', { name: 'Target' })).toHaveValue('watchdog');
    await page.getByRole('tab', { name: 'Map' }).tap();
    await expect(page.locator('.net-node[aria-current]')).toHaveAccessibleName(/Camera at 3,0/);
  });

  test('jacks into the Old Transit Hub’s network at a safe and runs a program', async ({
    page,
  }) => {
    await start(page);
    await page.locator('[data-hex="12,7"]').click();
    for (let day = 0; day < 2; day++) {
      await page.getByRole('button', { name: 'Drive today only' }).click();
      await makeCamp(page);
    }
    await page.getByRole('button', { name: 'Drive today only' }).click();
    await hereAction(page, 'Go into Old Transit Hub');
    // Give Rook a hacker's kit, and stand the crew on the level's safe (2,6 for this seed).
    await jackIn(page, { x: 2, y: 6 });
    await expect(
      page.getByRole('heading', { name: 'Old Transit Hub: the network, round 1' }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Network nodes' })).toContainText(
      '▶ Safe at 2,6',
    );
    const map = page.getByRole('region', { name: 'Network nodes' });
    await expect(map).toHaveScreenshot('transit-network-phone.png', { scale: 'css' });
    await map.getByRole('button', { name: 'Server', exact: true }).tap();
    await expect(map.locator('[aria-current]')).toHaveAccessibleName(/Safe at 2,6/);
    await page.getByRole('tab', { name: 'Run', exact: true }).tap();
    await expect(page.getByRole('combobox', { name: 'Target' })).toHaveValue('server');
    const jackOut = page.getByRole('button', { name: 'Jack out' });
    await expect(jackOut).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Back to the crew' })).toBeInViewport({
      ratio: 1,
    });
    await page.getByRole('combobox', { name: 'Target' }).selectOption({ label: 'Safe at 2,6' });
    await page.getByRole('button', { name: 'Run (Main)' }).tap();
    const outcome =
      /The safe at 2,6 is unlocked\.|Unlock Door fails against the network's security\./;
    await expect(page.getByRole('status', { name: 'Action result' })).toHaveText(outcome);
    await page.getByRole('button', { name: 'Log', exact: true }).tap();
    await expect(page.getByRole('region', { name: 'Net log' })).toContainText(outcome);
    await page.getByRole('button', { name: 'Close' }).tap();
    await expect(page.getByRole('status', { name: 'Action result' })).toBeInViewport({ ratio: 1 });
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

async function enterRelay(page: Page) {
  await start(page);
  await expect(page.getByRole('region', { name: 'Status' })).toBeVisible();
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    world.map = 'dead-suburbs';
    world.position = { col: 12, row: 17 };
    world.ladder.beaten = ['razor', 'dogfather'];
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  await hereAction(page, 'Go into Halvorsen Relay Station');
}

test('wireless sessions can target other nodes without a move control', async ({ page }) => {
  await enterRelay(page);
  await jackIn(page, { x: 3, y: 0 }, { wireless: 'Camera at 3,0' });
  const map = page.getByRole('region', { name: 'Network nodes' });
  await map.getByRole('button', { name: 'Server' }).click();
  await expect(map).toContainText('Wireless · no movement');
  await expect(map.getByRole('button', { name: 'Move here' })).toHaveCount(0);
  await expect(map.locator('[aria-current]')).toHaveAccessibleName(/Camera at 3,0/);
});

test('selects nodes and moves through the relay server without crossing a closed barrier', async ({
  page,
}) => {
  await enterRelay(page);
  await jackIn(page, { x: 3, y: 0 });
  const map = page.getByRole('region', { name: 'Network nodes' });
  const current = map.locator('[aria-current]');
  const server = map.getByRole('button', { name: /^Server/ });
  const move = map.getByRole('button', { name: 'Move here' });
  await expect(current).toHaveAccessibleName(/Camera at 3,0/);
  await expect(map.locator('.net-lock.closed')).toHaveCount(2);
  await expect(page).toHaveScreenshot('relay-network.png');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(map).toHaveScreenshot('relay-compact.png');
  await page.setViewportSize({ width: 1280, height: 720 });
  // The wide layout draws the map anew, which would drop the focus.
  await expect(page.locator('.net-screen.net-stacked')).toBeVisible();
  await server.focus();
  await page.keyboard.press('Enter');
  await expect(server).toHaveAttribute('aria-pressed', 'true');
  await expect(current).toHaveAccessibleName(/Camera at 3,0/);
  await move.press('Enter');
  await expect(server).toBeFocused();
  await expect(current).toHaveAccessibleName(/Server/);
  const target = page.getByRole('combobox', { name: 'Target' });
  const siren = page.getByRole('button', { name: /Siren/ });
  await siren.press('Enter');
  await expect(target).toHaveValue('demon-1');
  await expect(siren).toHaveAttribute('aria-pressed', 'true');
  await expect(current).toHaveAccessibleName(/Server/);
  await target.selectOption({ label: 'Cataphract' });
  await expect(siren).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: /Cataphract/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(map).toContainText('Cataphract');
  await expect(map.locator('.net-node[aria-pressed=true]')).toHaveCount(0);
  await expect(move).toHaveCount(0);
  await page.getByRole('button', { name: 'End round' }).click();
  await target.selectOption({ label: 'Safe at 7,0' });
  const safe = map.getByRole('button', { name: /Safe at 7,0, barrier closed/ });
  await expect(safe).toHaveAttribute('aria-pressed', 'true');
  await move.click();
  await expect(map.getByRole('alert')).toHaveText('a barrier blocks the way');
  await expect(current).toHaveAccessibleName(/Server/);
  await map.getByRole('button', { name: /^Node list/ }).click();
  const list = page.getByRole('dialog', { name: 'Nodes' });
  await list.getByRole('option', { name: /Camera at 3,0/ }).click();
  await expect(list).toHaveCount(0);
  await expect(target).toHaveValue('0:3,0:camera');
  await expect(map.getByRole('alert')).toHaveCount(0);
});

async function reachServer(page: Page, seed: number) {
  await enterRelay(page);
  await jackIn(page, { x: 3, y: 0 }, { seed });
  await page.getByRole('button', { name: /^Server/ }).click();
  await page.getByRole('button', { name: 'Move here' }).click();
}

test('shows a parting Stun at the server as the hacker reaches the camera', async ({ page }) => {
  await enterRelay(page);
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    w.sites[w.crawl.site].net.fragged = { 'demon-0': 60, 'demon-1': 60 };
    localStorage.setItem(key, JSON.stringify(w));
  });
  await jackIn(page, { x: 3, y: 0 }, { seed: 0 });
  const map = page.getByRole('region', { name: 'Network nodes' });
  await map.getByRole('button', { name: /^Server/ }).click();
  await map.getByRole('button', { name: 'Move here' }).click();
  await page.getByRole('button', { name: 'End round' }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  await map.getByRole('button', { name: /Camera at 3,0/ }).click();
  await expect(map.getByRole('status', { name: 'Move result' })).toBeEmpty();
  await map.getByRole('button', { name: 'Move here' }).click();
  await expect(map.locator('.net-node[aria-current]')).toHaveAccessibleName(/Camera at 3,0/);
  await expect(map.locator('.server .net-pulse.hit')).toHaveCount(1);
  await expect(map.getByRole('status')).toHaveText('Shielding −5 · HP −2');
  await expect(map.getByRole('status')).toBeInViewport({ ratio: 1 });
});

test('sends a packet to a breached barrier and clears it on a rejected action', async ({
  page,
}) => {
  await reachServer(page, 2);
  await page.getByRole('combobox', { name: 'Subject' }).selectOption('barrier');
  await page.getByRole('button', { name: /Safe at 7,0/ }).click();
  const run = page.getByRole('button', { name: 'Run (Main)' });
  await expect(page.getByRole('status', { name: 'Action result' })).toBeEmpty();
  await run.click();
  await expect(page.getByRole('status', { name: 'Action result' })).toHaveText(
    'The barrier is open.',
  );
  await expect(page.locator('.net-lock.open .net-shards')).toHaveCount(1);
  await expect(page.locator('.net-node.safe .net-pulse.breach')).toHaveCount(1);
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = 385;
    }
  });
  await expect(page.getByRole('region', { name: 'Network nodes' })).toHaveScreenshot(
    'relay-breach.png',
    { animations: 'allow' },
  );
  await run.click();
  await expect(page.getByRole('alert')).toContainText('Main action is spent');
  await expect(page.locator('.net-pulse, .net-packet, .net-shards')).toHaveCount(0);
  await expect(page.getByRole('status', { name: 'Action result' })).toBeEmpty();
});

test('shows hits on the selected defender and separates incoming shielding and HP damage', async ({
  page,
}) => {
  await reachServer(page, 2);
  await page.getByRole('combobox', { name: 'Verb' }).selectOption('stun');
  await page.getByRole('combobox', { name: 'Subject' }).selectOption('avatar');
  const target = page.getByRole('button', { name: /Cataphract/ });
  await target.click();
  await page.getByRole('button', { name: 'Run (Main)' }).click();
  await expect(target.locator('.net-loss')).toHaveText('−3');
  await expect(target).toContainText('HP 17/20');
  await expect(page.getByRole('status', { name: 'Action result' })).toContainText(
    'hits the Cataphract for 3',
  );
  await page.getByRole('button', { name: 'End round' }).click();
  await expect(page.getByRole('status', { name: 'Action result' })).toBeEmpty();
  await page.getByRole('button', { name: 'End round' }).click();
  await expect(page.locator('.net-stats')).toContainText('HP 0/8');
  await expect(page.locator('.net-stats')).toContainText('Shielding 0');
  await expect(page.getByRole('status', { name: 'Action result' })).toHaveText(
    'Shielding −5 · HP −8',
  );
  await expect(page.locator('.net-vital .net-loss')).toHaveCount(2);
  await expect(target.locator('.net-loss')).toHaveCount(0);
});

test('keeps failed program feedback without animation in reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await reachServer(page, 8);
  await page.getByRole('combobox', { name: 'Subject' }).selectOption('barrier');
  await page.getByRole('button', { name: /Safe at 7,0/ }).click();
  await page.getByRole('button', { name: 'Run (Main)' }).click();
  await expect(page.getByRole('status', { name: 'Action result' })).toContainText('fails against');
  await expect(page.locator('.net-lock.closed')).toHaveCount(2);
  await expect(page.locator('.net-node.safe .net-pulse.miss')).toHaveCount(1);
  await expect(page.locator('.net-node.safe .net-pulse.miss')).toBeHidden();
  expect(
    await page.locator('.net-screen').evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
});

import { devices, expect, test, type Page } from '@playwright/test';
import { swipeUp } from './touch.ts';
import { hereAction, ROSTER } from './chrome-wastes-world.ts';

async function start(page: Page) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
}
async function jackIn(page: Page, at: { x: number; y: number }, wireless?: string) {
  await page.evaluate((at) => {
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
    w.crawl.at = at;
    localStorage.setItem(key, JSON.stringify(w));
  }, at);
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
    const panel = page.getByRole('region', { name: 'Defenders' });
    const dog = panel.getByRole('button', { name: /Veteran Tech/ });
    await expect(panel.getByRole('button')).toHaveCount(2);
    await expect(panel.getByRole('button', { name: /Siren/ })).toContainText('HP 5/8');
    await dog.tap();
    await expect(dog).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('combobox', { name: 'Target' })).toHaveValue('watchdog');
    await expect(page.locator('.net-node[aria-current]')).toHaveAccessibleName(/Camera at 3,0/);
    await expect(panel).toHaveScreenshot('relay-defenders-phone.png', { scale: 'css' });
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test('jacks into the Old Transit Hub’s network at a safe and runs a program', async ({
    page,
  }) => {
    await start(page);
    await page.locator('[data-hex="12,7"]').click();
    for (let day = 0; day < 2; day++) {
      await page.getByRole('button', { name: 'Drive today only' }).click();
      await page.getByRole('button', { name: 'Make camp' }).click();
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
    expect(
      await page.locator('.net-screen').evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await expect(map).toHaveScreenshot('transit-network-phone.png', { scale: 'css' });
    await map.getByRole('button', { name: 'Server', exact: true }).tap();
    await expect(page.getByRole('combobox', { name: 'Target' })).toHaveValue('server');
    await expect(map.locator('[aria-current]')).toHaveAccessibleName(/Safe at 2,6/);
    await map.locator('[aria-current]').tap();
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
  await jackIn(page, { x: 3, y: 0 }, 'Camera at 3,0');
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
  await map.locator('summary').click();
  await map.locator('details').getByRole('button', { name: 'Camera at 3,0' }).click();
  await expect(target).toHaveValue('0:3,0:camera');
  await expect(map.getByRole('alert')).toHaveCount(0);
});

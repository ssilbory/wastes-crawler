import { devices, expect, test, type Page } from '@playwright/test';
import { openHeavyCampaign, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { hereAction, ROSTER } from './chrome-wastes-world.ts';
import { swipeAcross } from './touch.ts';

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

async function enterTransitHub(page: Page) {
  await page.addInitScript(
    (roster) => localStorage.setItem('wastes-crawler.chrome.operators', roster),
    ROSTER,
  );
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).tap();
  await page.locator('[data-hex="12,7"]').tap();
  await page.getByRole('button', { name: 'Travel there' }).tap();
  await hereAction(page, 'Go into Old Transit Hub');
}

function crawlFight(kind: 'machine' | 'creature', id: string) {
  return {
    foes: { kind, id, count: 1, weight: 1, bullets: null, scrap: null, fuel: null },
    sentry: null,
    rung: null,
    count: 1,
    key: null,
  };
}

test('opens the live operator sheet from the crawl and the map', async ({ page }) => {
  await enterTransitHub(page);
  const rook = page.getByRole('button', { name: "Open Rook's character sheet" });
  const characters = page.getByRole('dialog', { name: 'Characters' });
  await expect(rook).toBeInViewport();
  await rook.tap();
  await expect(characters.getByRole('heading', { name: 'Rook' }).first()).toBeVisible();
  await expect(characters).toContainText('Level 1 · 0 XP · Level 2 at 3 XP');
  await expect(characters).toContainText('Return to the rig');
  await expect(characters.getByRole('button', { name: 'View level ups' })).toHaveCount(0);
  await openTab(page, 'Gear', characters);
  await pickRow(page, /Street Leathers · Worn/, characters);
  await expect(characters.getByRole('button', { name: /Take off/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(characters).toHaveCount(0);
  await expect(rook).toBeFocused();
  await page.getByRole('button', { name: 'Back to the rig' }).tap();
  await expect(rook).toBeInViewport();
  await rook.tap();
  await expect(characters.getByRole('region', { name: 'Operator sheet' })).toContainText('Rook');
  await characters.getByRole('button', { name: 'Close', exact: true }).tap();
  await expect(characters).toHaveCount(0);
  await rook.tap();
  await characters.getByRole('button', { name: 'View level ups' }).tap();
  await expect(characters).toHaveCount(0);
  const row = page.getByRole('option', { name: /^Rook, level 1/ });
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 1 });
  const levels = page.getByRole('region', { name: 'The crew', exact: true });
  await expect(levels).toContainText('Level 1 · 0 XP · Level 2 at 3 XP');
  await expect(levels).toContainText('No points or picks to spend');
  await expect(levels).toContainText('1 XP for clearing a crawl site and 3 XP for beating a boss');
  await levels.getByRole('button', { name: 'Rook · Sheet and inventory' }).tap();
  await openTab(page, 'Gear', characters);
  await pickRow(page, /Street Leathers · Worn/, characters);
  await characters.getByRole('button', { name: 'Take off Street Leathers' }).tap();
  await expect(characters).toContainText('No armor worn');
  await page.reload();
  await rook.tap();
  await openTab(page, 'Gear', characters);
  await pickRow(page, /Street Leathers/, characters);
  await characters.getByRole('button', { name: 'Wear Street Leathers' }).tap();
  await expect(characters.getByRole('status')).toHaveText('Wear: Street Leathers.');
  await expect(characters).not.toContainText('No armor worn');
});

test('drives, fights in a crawl, returns to town and carries the campaign to another phone', async ({
  page,
  browser,
}, info) => {
  await enterTransitHub(page);
  const moves = page.getByRole('group', { name: 'Move', exact: true });
  const explore = page.getByRole('group', { name: 'Explore' });
  await expect(moves.getByRole('button')).toHaveCount(6);
  for (const button of [
    ...(await moves.getByRole('button').all()),
    ...(await explore.getByRole('button').all()),
  ]) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const windows = page.getByRole('navigation', { name: 'Windows' });
  await menu.tap();
  await expect(windows.getByRole('button', { name: 'Gate Nine' })).toHaveCount(0);
  await windows.getByRole('button', { name: 'Leads' }).tap();
  await page.getByRole('dialog', { name: 'Leads' }).getByRole('button', { name: 'Close' }).tap();
  // Put one roach at the entrance so the test exercises a combat order on every run.
  const badLevel = await page.evaluate(
    (fight) => {
      const key = 'wastes-crawler.chrome.world';
      const w = JSON.parse(localStorage.getItem(key) as string);
      w.crawl.fight = fight;
      w.crew[0].maxHp = w.crew[0].hp = 100;
      w.stash.bullets = 100;
      w.rig.spare = 100;
      localStorage.setItem(key, JSON.stringify(w));
      return JSON.stringify({ ...w, crawl: { ...w.crawl, level: 999 } });
    },
    crawlFight('machine', 'feral-roach'),
  );
  await page.reload();
  const foes = page.getByRole('dialog', { name: 'Foes' });
  const view = page.getByRole('img', { name: 'Old Transit Hub view' });
  await expect(view.locator('[data-portrait="feral-roach"]')).toBeInViewport({ ratio: 1 });
  await expect(view).toHaveScreenshot('feral-roach-portrait.png', { scale: 'css' });
  // The network stays in reach over the foes, for a hacker already jacked in.
  await expect(page.getByRole('button', { name: 'Jack in', exact: true })).toBeInViewport();
  const fight = foes.getByRole('button', { name: 'Fight', exact: true });
  await expect(fight).toBeInViewport({ ratio: 1 });
  await fight.focus();
  await page.keyboard.press('Tab');
  await expect(foes.getByRole('button', { name: 'Jack in' })).toBeFocused();
  await fight.tap();
  const scene = page.getByRole('group', { name: 'The fight' });
  await expect(scene).toBeVisible();
  // Underground, the scene is the tunnel and not the street.
  await expect(scene).toHaveAttribute('data-place', 'tunnel');
  await expect(page.locator('.foot-party .float.miss')).toHaveText('miss');
  await page.screenshot({ path: info.outputPath('underground-fight.png') });
  await menu.tap();
  await windows.getByRole('button', { name: 'Road log' }).tap();
  const latest = page.locator('.battle-note');
  const before = await latest.innerText();
  await page.keyboard.press('1');
  await expect(latest).toHaveText(before, { useInnerText: true });
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.getByRole('group', { name: 'Weapon' }).getByRole('button', { name: 'Knife' }).tap();
  await page.locator('.foot-order:enabled').first().tap();
  const rest = page.getByRole('button', { name: /More…$/ });
  if (await rest.isVisible()) {
    await rest.tap();
    await page.getByRole('button', { name: 'Auto-resolve' }).tap();
  }
  await page.getByRole('button', { name: 'Back to the crawl' }).tap();
  await page.getByRole('button', { name: 'Back to the rig' }).tap();
  await page.locator('[data-hex="14,12"]').tap();
  await page.getByRole('button', { name: 'Travel there' }).tap();
  const rustwater = page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('button', { name: 'Rustwater', exact: true });
  const driveOn = page.getByRole('group', { name: 'Encounter' }).getByRole('button', {
    name: 'Drive on',
  });
  // The crawl fight's dice decide whether a passing encounter waits on the road.
  await expect(rustwater.or(driveOn).first()).toBeVisible();
  if (await driveOn.isVisible()) {
    await driveOn.tap();
    await page.getByRole('button', { name: 'Travel there' }).tap();
  }
  await rustwater.tap();
  await page.goto('/#/chrome/wastes');
  const slot = page.getByRole('region', { name: 'Slot 1' });
  await slot.getByLabel('Import campaign into slot 1').setInputFiles({
    name: 'missing-level.json',
    mimeType: 'application/json',
    buffer: Buffer.from(badLevel),
  });
  await expect(slot.getByRole('status')).toContainText('could not be read');
  await expect(
    slot.getByRole('button', { name: 'Replace slot with imported campaign' }),
  ).toHaveCount(0);
  const downloaded = page.waitForEvent('download');
  await slot.getByRole('button', { name: 'Export campaign' }).tap();
  const file = info.outputPath('campaign.json');
  await (await downloaded).saveAs(file);
  const fresh = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    viewport,
    isMobile,
    hasTouch,
  });
  try {
    const phone = await fresh.newPage();
    await phone.goto('/#/chrome/wastes');
    await phone.getByLabel('Import campaign into slot 3').setInputFiles(file);
    await phone.getByRole('button', { name: 'Save imported campaign' }).tap();
    await phone
      .getByRole('region', { name: 'Slot 3' })
      .getByRole('link', { name: 'Continue' })
      .tap();
    await expect(phone.getByRole('button', { name: 'Rustwater', exact: true })).toBeVisible();
    await phone.goto('/#/help');
    await expect(phone.getByRole('heading', { name: 'Chrome Wastes Help' })).toBeVisible();
    await phone.goto('/');
    await phone.getByRole('button', { name: /Continue last campaign/ }).tap();
    await expect(phone).toHaveURL(/slot\/3$/);
    await expect(phone.getByLabel('Crew', { exact: true })).toContainText('Rook');
  } finally {
    await fresh.close();
  }
});

test('shows the matching crawl portraits and keeps Fight in view on a narrow phone', async ({
  page,
}) => {
  await enterTransitHub(page);
  await page.setViewportSize({ width: 320, height: 568 });
  const foes = page.getByRole('dialog', { name: 'Foes' });
  const fight = foes.getByRole('button', { name: 'Fight', exact: true });
  const view = page.getByRole('img', { name: 'Old Transit Hub view' });
  const portrait = view.locator('.encounter-art');
  const readyFight = async (kind: 'machine' | 'creature', id: string) => {
    await page.evaluate(
      (pending) => {
        const key = 'wastes-crawler.chrome.world';
        const w = JSON.parse(localStorage.getItem(key) as string);
        w.magic = true;
        w.crawl.fight = pending;
        localStorage.setItem(key, JSON.stringify(w));
      },
      crawlFight(kind, id),
    );
    await page.reload();
    await expect(fight).toBeInViewport({ ratio: 1 });
  };
  for (const [kind, id] of [
    ['machine', 'feral-pitbull'],
    ['machine', 'feral-javelin'],
    ['machine', 'kerberos-sentinel'],
    ['creature', 'rage-zombie'],
    ['creature', 'zombie-dog'],
    ['creature', 'troll'],
  ] as const) {
    await readyFight(kind, id);
    await expect(portrait).toHaveAttribute('data-portrait', id);
    await expect(portrait).toBeInViewport({ ratio: 1 });
    await expect(view).toHaveScreenshot(`${id}-portrait.png`, { scale: 'css' });
  }
  await page.screenshot({ path: test.info().outputPath('chrome-phone.png') });
  await readyFight('creature', 'trioxin-corpse');
  await expect(foes).toContainText('Trioxin');
  await expect(portrait).toHaveCount(0);
  await expect(view).toHaveScreenshot('trioxin-silhouette.png', { scale: 'css' });
});

test('turns the trade post’s pages by a swipe, and buys what is picked', async ({ page }) => {
  await openHeavyCampaign(page, 6);
  await toScreen(page, /^Last Stop/);
  await openTab(page, 'Trade');
  const shelf = page.getByRole('listbox', { name: 'On the shelf' });
  const first = shelf.getByRole('option').first();
  const name = (await first.textContent()) as string;
  const box = await shelf.boundingBox();
  if (!box) throw new Error('No shelf');
  const turn = (dx: number) => swipeAcross(page, box.x + 180, box.y + 60, dx);
  await turn(-140);
  await expect(page.getByText(/^2 of /)).toBeVisible();
  await expect(page.locator('.list-detail-pane:visible')).toContainText(
    name.split(' · ')[0] as string,
  );
  await turn(140);
  await expect(first).toHaveText(name);
  await shelf.getByRole('option').nth(1).tap();
  await page.getByRole('button', { name: /^Buy ./ }).tap();
  await expect(page.locator('.wastes-latest')).toContainText('buys');
});

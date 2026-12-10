import { devices, expect, test } from '@playwright/test';
import { hereAction, ROSTER } from './chrome-wastes-world.ts';

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

test('drives, fights in a crawl, returns to town and carries the campaign to another phone', async ({
  page,
  browser,
}, info) => {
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
  const badLevel = await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    w.crawl.fight = {
      foes: {
        kind: 'machine',
        id: 'feral-roach',
        count: 1,
        weight: 1,
        bullets: null,
        scrap: null,
        fuel: null,
      },
      sentry: null,
      rung: null,
      count: 1,
      key: null,
    };
    w.crew[0].maxHp = w.crew[0].hp = 100;
    w.stash.bullets = 100;
    w.rig.spare = 100;
    localStorage.setItem(key, JSON.stringify(w));
    return JSON.stringify({ ...w, crawl: { ...w.crawl, level: 999 } });
  });
  await page.reload();
  // The network stays in reach over the foes, for a hacker already jacked in.
  await expect(page.getByRole('button', { name: 'Jack in', exact: true })).toBeInViewport();
  await page.getByRole('button', { name: 'Fight', exact: true }).tap();
  await menu.tap();
  await windows.getByRole('button', { name: 'Road log' }).tap();
  const fightLog = page.getByRole('region', { name: 'Fight log' });
  const before = await fightLog.innerText();
  await page.keyboard.press('1');
  await expect(fightLog).toHaveText(before, { useInnerText: true });
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.locator('button.cmd:enabled').first().tap();
  const finish = page.getByRole('button', { name: 'Auto-resolve' });
  if (await finish.isVisible()) await finish.tap();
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

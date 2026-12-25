import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import regions from '../data/content/regions.json' with { type: 'json' };
import realms from '../data/content/realms.json' with { type: 'json' };
import { edit } from './barrow.ts';

test.use({ hasTouch: true, reducedMotion: 'reduce' });

async function begin(page: Page, realm?: string) {
  await page.goto('/#/arena');
  await page
    .getByLabel('Import character files')
    .setInputFiles('tools/sim/parties/starter/snag.json');
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(1);
  await page.goto('/#/world');
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  if (realm) await page.getByRole('combobox', { name: 'Play on' }).selectOption({ label: realm });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('regional-streets');
  await page.getByRole('button', { name: /Start a new world/ }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
}

for (const region of regions) {
  const realm = realms.find((r) => r.regions.includes(region.id));
  test('town panoramas in ' + region.name, async ({ page }, info) => {
    await begin(page, realm?.name);
    for (const town of region.sites) {
      const { col, row, id, name } = town;
      await page.setViewportSize({ width: 1280, height: 720 });
      await edit(
        page,
        `save.elsewhere[save.region]=save.visited;save.region='${region.id}';delete save.elsewhere[save.region];
        save.position={col:${col},row:${row}};save.visited=['${col},${row}'];`,
      );
      await page.getByRole('button', { name: 'Visit ' + name, exact: true }).tap();
      const heading = page.getByRole('heading', { name, level: 1, exact: true });
      await expect(heading.locator('svg[aria-hidden="true"]')).toHaveAttribute(
        'viewBox',
        '0 0 320 72',
      );
      await heading.screenshot({ path: info.outputPath(id + '.png') });
      const featured = ['cinderhold', 'saltwick', 'dustwell', 'lastward'].includes(id);
      if (featured) await expect(heading).toHaveScreenshot(id + '.png');
      await page.setViewportSize({ width: 320, height: 568 });
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('tab', { name: 'Inn and healer' })).toBeInViewport({ ratio: 1 });
      const picture = page.locator('.town-panorama');
      await picture.screenshot({ path: info.outputPath(id + '-phone.png') });
      if (featured) await expect(picture).toHaveScreenshot(id + '-phone.png');
    }
  });
}

test('keeps a long village name and services visible at large text sizes', async ({
  page,
}, info) => {
  await page.addInitScript(
    (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
    { ...defaults.settings, graphics: 'vector', textSize: 'large' },
  );
  await begin(page, 'The Wastes');
  await edit(page, "save.position={col:27,row:14};save.visited.push('27,14');");
  await page.getByRole('button', { name: "Visit Tinker's Oasis" }).tap();
  const title = page.getByRole('heading', { level: 1, name: "Tinker's Oasis" });
  await page.evaluate(() => {
    document.body.style.zoom = '1.25';
  });
  await expect(title).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('oasis-zoom.png') });
  await page.evaluate(() => {
    document.body.style.zoom = '';
  });
  const inn = page.getByRole('tab', { name: 'Inn and healer' });
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [568, 320],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(title.locator('span')).toBeInViewport({ ratio: 1 });
    await expect(inn).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath('oasis-' + width + '.png') });
  }
  await inn.tap();
  await inn.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Shop', exact: true })).toBeFocused();
});

test('the stable shows only the party’s own animals', async ({ page }, info) => {
  await begin(page);
  await edit(page, 'save.purse=5000;');
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await page.getByRole('tab', { name: 'Stable' }).click();
  const market = page.getByRole('region', { name: 'Mounts for sale' });
  const owned = page.getByRole('region', { name: "The party's mounts" });
  const figures = owned.locator('.mount-figure');
  await expect(owned).toContainText('The party has no animals yet.');
  await expect(page.locator('.mount-figure')).toHaveCount(0);
  const buy = market.getByRole('button', { name: /^Buy/ });
  const count = await buy.count();
  expect(count).toBe(5);
  for (let i = 0; i < count; i++) {
    await buy.nth(i).click();
    await expect(figures).toHaveCount(i + 1);
  }
  await expect(market.locator('.mount-figure')).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1080 });
  await owned.screenshot({ path: info.outputPath('stable.png') });
  await page.setViewportSize({ width: 320, height: 568 });
  const sell = owned.getByRole('button', { name: /^Sell/ });
  await sell.first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('stable-phone.png') });
  for (let i = count; i > 0; i--) {
    await sell.first().tap();
    await expect(figures).toHaveCount(i - 1);
  }
});

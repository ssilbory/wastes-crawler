import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { expect, test } from '@playwright/test';
import { edit, startAtBarrow } from './barrow.ts';

test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });

test('shows fantasy creature portraits without pushing Fight off a phone', async ({
  page,
}, testInfo) => {
  await startAtBarrow(page);
  const encounter = page.getByRole('region', { name: 'Encounter' });
  const portrait = encounter.locator('img');
  const fight = encounter.getByRole('button', { name: 'Fight', exact: true });

  const meet = (id: string, text: string) =>
    `save.encounter = {
      enemies: [[${JSON.stringify(id)}]], nature: 'hostile', reaction: 'expected',
      parleyed: false, captive: null, offer: null, quest: null, hostile: true, spotted: false,
      text: ${JSON.stringify(text)},
    };`;

  await edit(page, meet('warbreed-hound', 'A Warbreed Hound crosses the road.'));
  await expect(portrait).toHaveAttribute('src', './art/warbreed-hound.png');
  await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(192);
  await expect(portrait).toBeInViewport({ ratio: 1 });
  await expect(fight).toBeInViewport({ ratio: 1 });
  await encounter.screenshot({ path: testInfo.outputPath('overland-hound.png') });

  await edit(page, 'save.encounter = null;');
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(page, meet('gnawing-dead', 'The Gnawing Dead rise from the crypt.'));
  const view = page.getByRole('img', { name: 'Dungeon view' });
  await expect(view.locator('[data-portrait="gnawing-dead"]')).toBeInViewport({ ratio: 1 });
  await expect(fight).toBeInViewport({ ratio: 1 });
  await expect(view).toHaveScreenshot('gnawing-dead.png', { scale: 'css' });
  await page.screenshot({ path: testInfo.outputPath('dungeon-gnawing-dead.png') });

  await edit(page, meet('predator-small-vicious', 'Something scuttles out of the dark.'));
  await expect(encounter).toContainText('Something scuttles out of the dark.');
  await expect(view.locator('.encounter-art')).toHaveCount(0);
  await expect(view).toHaveScreenshot('barrow-silhouette.png', { scale: 'css' });
  await fight.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Journal', exact: true })).toBeFocused();
  await expect(fight).toBeInViewport({ ratio: 1 });
});

test('shows mixed portraits in groups in both graphics modes and hides them without light', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(
    page,
    `save.encounter = {
    enemies: [['gnawing-dead', 'gnawing-dead', 'gnawing-dead'], ['barrow-rat', 'predator-small-vicious']],
    nature: 'hostile', reaction: 'expected', parleyed: false, captive: null, offer: null,
    quest: null, hostile: true, spotted: false, text: 'The dead bar the way.',
  };`,
  );
  const view = page.getByRole('img', { name: 'Dungeon view' });
  const art = view.locator('.encounter-art');
  await expect(art).toHaveCount(4);
  await expect(art.first()).toHaveCSS('animation-name', 'none');
  await expect(view.locator('g.foe > svg')).toHaveCount(1);
  await expect(view).toHaveScreenshot('barrow-group.png', { scale: 'css' });
  await page.evaluate(
    (settings) =>
      localStorage.setItem(
        'wastes-crawler.settings',
        JSON.stringify({ ...settings, graphics: 'vector' }),
      ),
    defaults.settings,
  );
  await edit(page, 'save.encounter.enemies = [["gnawing-dead"]];');
  await expect(page.locator('svg.dungeon-view .encounter-art')).toHaveCount(1);
  await page.route('**/art/gnawing-dead.png', (route) => route.abort());
  await edit(page, 'save.encounter.enemies = [["gnawing-dead","barrow-rat"]];');
  await expect(art).toHaveCount(1);
  await expect(art).toHaveAttribute('data-portrait', 'barrow-rat');
  await expect(view.locator('g.foe > svg')).toHaveCount(1);
  await edit(page, 'Object.assign(save.light,{lit:null,torch:0,kitTorches:0});');
  await expect(view).toContainText('Pitch dark');
  await expect(view.locator('.foe')).toHaveCount(0);
});

const meeting = (rows: string[][]) => `save.encounter = {
    enemies: ${JSON.stringify(rows)}, nature: 'hostile', reaction: 'expected', parleyed: false,
    captive: null, offer: null, quest: null, hostile: true, spotted: false,
    text: 'A band of raiders blocks the way. They look for a fight.',
  };`;

const phones = [
  [320, 568],
  [568, 320],
  [667, 375],
] as const;

test('uses the first working overland portrait once and keeps the card usable without art', async ({
  page,
}) => {
  await page.addInitScript(
    (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
    { ...defaults.settings, textSize: 'large' },
  );
  await startAtBarrow(page);
  const card = page.getByRole('region', { name: 'Encounter' });
  const art = card.locator('img');
  const fight = card.getByRole('button', { name: 'Fight', exact: true });
  const group = meeting([
    ['human-raider', 'beastman-trooper', 'beastman-trooper'],
    ['predator-beastman'],
  ]);
  await edit(page, group);
  await expect(art).toHaveAttribute('src', './art/beastman-trooper.png');
  for (const [width, height] of phones) {
    await page.setViewportSize({ width, height });
    await expect(art).toBeInViewport({ ratio: 1 });
    await expect(fight).toBeInViewport({ ratio: 1 });
    await fight.click({ trial: true });
  }
  await page.route('**/art/beastman-trooper.png', (r) => r.abort());
  await edit(page, group);
  await expect(art).toHaveAttribute('src', './art/predator-beastman.png');
  await expect.poll(() => art.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(192);
  await page.route('**/art/predator-beastman.png', (r) => r.abort());
  await edit(page, group);
  await expect(art).toHaveCount(0);
  await expect(card).toContainText('A band of raiders blocks the way.');
  await expect(fight).toBeInViewport({ ratio: 1 });
  await card.getByRole('button', { name: 'Journal', exact: true }).tap();
  const log = page.getByRole('dialog', { name: 'Journey log' });
  await expect(log.getByRole('heading', { name: 'Journey log' })).toBeVisible();
  await log.getByRole('button', { name: 'Close', exact: true }).tap();
  await expect(fight).toBeVisible();
});

test('keeps peaceful choices in reach with eight hungry members on a short phone', async ({
  page,
}) => {
  await page.addInitScript(
    (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
    { ...defaults.settings, textSize: 'large' },
  );
  await startAtBarrow(page);
  await edit(
    page,
    `
    for (let i = 2; i < 8; i++) {
      const extra = structuredClone(save.members[0]);
      extra.id = 'extra' + i;
      extra.character.name = 'Extra' + i;
      save.members.push(extra);
    }
    for (const m of save.members) m.hungry = true;
    save.encounter = {
      enemies: [['beastman-trooper', 'predator-beastman']], nature: 'wary', reaction: 'friendly',
      parleyed: false, captive: null, offer: null, quest: null, hostile: false, spotted: true,
      text: 'A band of raiders blocks your way. They look willing to talk.',
    };`,
  );
  await page.setViewportSize({ width: 568, height: 320 });
  const card = page.getByRole('region', { name: 'Encounter' });
  await expect(card.locator('img')).toBeInViewport({ ratio: 1 });
  for (const name of ['Attack them', 'Let them pass', 'Journal']) {
    await expect(card.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await card.getByRole('button', { name: 'Let them pass' }).tap();
  await expect(card).toHaveCount(0);
});

for (const graphics of ['pixel', 'vector']) {
  test('keeps crowded fantasy encounters readable in ' + graphics, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.addInitScript(
      (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
      { ...defaults.settings, graphics, flicker: 'off', textSize: 'large' },
    );
    await startAtBarrow(page);
    await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
    const view = page.getByRole('img', { name: 'Dungeon view' });
    const card = page.getByRole('region', { name: 'Encounter' });
    const fight = card.getByRole('button', { name: 'Fight', exact: true });
    const rows = [Array<string>(8).fill('beastman-trooper'), ['predator-beastman']];
    await edit(page, meeting(rows));
    await expect(view.locator('[data-portrait="beastman-trooper"]')).toHaveCount(5);
    await expect(view.locator('[data-portrait="predator-beastman"]')).toHaveCount(1);
    await expect(card).toContainText('3 of 9 out of view');
    await expect(card.locator('.threat')).not.toContainText('Weighing');
    await expect(view).toHaveScreenshot('troopers-' + graphics + '.png', { scale: 'css' });
    await page.reload();
    await page.getByRole('button', { name: 'Continue journey' }).click();
    await expect(view.locator('.encounter-art')).toHaveCount(6);
    await expect(view).toHaveScreenshot('troopers-' + graphics + '.png', { scale: 'css' });
    for (const [width, height] of phones) {
      await page.setViewportSize({ width, height });
      await expect(view).toBeInViewport({ ratio: 1 });
      await expect(fight).toBeInViewport({ ratio: 1 });
      await expect(card.getByRole('button', { name: 'Journal', exact: true })).toBeInViewport({
        ratio: 1,
      });
      await fight.tap({ trial: true });
      await page.keyboard.press('w');
      await expect(page.locator('.bump')).toHaveText('Settle the encounter first.');
      await expect(page.locator('.bump')).toBeInViewport({ ratio: 1 });
    }
    await edit(page, meeting([Array<string>(8).fill('sand-rat'), Array<string>(4).fill('gnoll')]));
    await expect(card).toContainText('3 of 12 out of view');
    await expect(view.locator('.encounter-art')).toHaveCount(0);
    await edit(page, meeting(rows) + 'Object.assign(save.light,{lit:null,torch:0,kitTorches:0});');
    await expect(view).toContainText('Pitch dark');
    await expect(view.locator('.foe')).toHaveCount(0);
    await expect(card).not.toContainText('out of view');
  });
}

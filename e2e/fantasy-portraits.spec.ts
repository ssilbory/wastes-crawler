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

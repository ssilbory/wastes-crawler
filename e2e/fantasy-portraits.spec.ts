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
  await expect(portrait).toHaveAttribute('src', './art/gnawing-dead.png');
  await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(192);
  await expect(portrait).toBeInViewport({ ratio: 1 });
  await expect(fight).toBeInViewport({ ratio: 1 });
  await encounter.screenshot({ path: testInfo.outputPath('dungeon-gnawing-dead.png') });

  await edit(page, meet('predator-small-vicious', 'Something scuttles out of the dark.'));
  await expect(encounter).toContainText('Something scuttles out of the dark.');
  await expect(portrait).toHaveCount(0);
  await expect(fight).toBeInViewport({ ratio: 1 });
});

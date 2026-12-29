import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit, startAtBarrow } from './barrow.ts';

async function fight(page: Page, setup = '') {
  await edit(
    page,
    setup +
      `
    save.encounter = {
      enemies: [['warbreed-hound']], nature: 'hostile', reaction: 'expected',
      parleyed: false, captive: null, offer: null, quest: null, hostile: true, spotted: false,
      text: 'A hound bars the way.',
    };`,
  );
  await page
    .getByRole('region', { name: 'Encounter' })
    .getByRole('button', { name: 'Fight', exact: true })
    .click();
  await expect(page.locator('.battlefield')).toBeVisible();
}

function animation(page: Page) {
  return page
    .locator('.battlefield .near')
    .evaluate((el) => getComputedStyle(el, '::before').animationName);
}

test('overland dust stops for reduced motion and does not capture a target tap', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startAtBarrow(page);
  await fight(page);
  expect(await animation(page)).toBe('fight-dust');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await animation(page)).toBe('none');
  await page.locator('button.cmd.attack').first().click();
  await page.locator('.battlefield').screenshot({ path: testInfo.outputPath('dust-phone.png') });
  await page.locator('.far .target').first().tap();
  await expect(page.locator('.aim-confirm')).toBeInViewport({ ratio: 1 });
  await page.locator('.aim-confirm').tap();
  await expect(page.locator('.battlefield .strike-mark').first()).toBeAttached();
});

test.use({ hasTouch: true });

test('torch and brazier glow follow flicker and disappear in darkness', async ({
  page,
}, testInfo) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await fight(page);
  expect(await animation(page)).toBe('fight-fire');
  await page.locator('.battlefield').screenshot({ path: testInfo.outputPath('torch.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await animation(page)).toBe('none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await fight(page, 'save.light.lit = null; save.dungeon.at = { x: 7, y: 3 };');
  expect(await animation(page)).toBe('fight-fire');
  await page.evaluate((s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)), {
    ...defaults.settings,
    flicker: 'off',
  });
  await fight(page);
  await expect(page.locator('.arena')).toHaveAttribute('data-air', 'fire');
  expect(await animation(page)).toBe('none');
  await fight(page, 'save.dungeon.at = { x: 8, y: 3 };');
  await expect(page.locator('.arena')).not.toHaveAttribute('data-air');
  await fight(
    page,
    "save.light.lit = 'torch'; save.dungeon.level='barrow-lower'; save.dungeon.at = { x: 6, y: 4 };",
  );
  await expect(page.locator('.arena')).not.toHaveAttribute('data-air');
});

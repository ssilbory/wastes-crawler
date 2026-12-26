import { expect, test, type Page } from '@playwright/test';
import { ROSTER } from './chrome-wastes-world.ts';

// Phase 11b: settings. Remapped keys move the party underground, text size and combat speed
// apply, and settings survive a reload. Sound is synthesized and can't be heard here; turning it
// on and testing it must simply not fail.
const starters = ['snag', 'grukk'].map((n) => `tools/sim/parties/starter/${n}.json`);
const WORLD_KEY = 'wastes-crawler.world';

async function intoBarrow(page: Page) {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(
    starters.length,
  );
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Overland' }).click();
  // The arena has a formation of its own: wait for the Overland page before picking slots.
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page.getByRole('combobox', { name: 'Front row, slot 2' }).selectOption({ label: 'Grukk' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('settings-e2e');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    save.position = { col: 5, row: 10 };
    save.visited.push('4,9', '5,10');
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
}

test('remaps keys, sizes text, and keeps settings across a reload', async ({ page }, testInfo) => {
  await page.goto('/#/settings');
  const keys = page.getByRole('region', { name: 'Keys' });
  await keys.getByRole('button', { name: 'Forward key 1', exact: true }).click();
  await expect(keys.getByRole('button', { name: 'Forward key 1', exact: true })).toHaveText(
    'Press a key…',
  );
  await page.keyboard.press('i');
  await expect(keys.getByRole('button', { name: 'Forward key 1', exact: true })).toHaveText('I');
  // Tab gives up listening and moves on; Shift alone waits for its key; Enter binds nothing.
  const back = keys.getByRole('button', { name: 'Back key 1', exact: true });
  const before = await back.textContent();
  await back.click();
  await page.keyboard.press('Tab');
  await expect(back).toHaveText(before as string);
  await expect(back).not.toBeFocused();
  await back.click();
  await page.keyboard.press('Enter');
  await expect(back).toHaveText(before as string);
  await back.click();
  await page.keyboard.down('Shift');
  await expect(back).toHaveText('Press a key…');
  await page.keyboard.up('Shift');
  await page.keyboard.press('Escape');
  await expect(back).toHaveText(before as string);
  // So does leaving for another topic: the next key is that topic's.
  await back.click();
  await page.getByRole('tab', { name: 'Display' }).click();
  await page.keyboard.press('x');
  await page.getByRole('tab', { name: 'Keys' }).click();
  await expect(back).toHaveText(before as string);
  await page.getByRole('tab', { name: 'Display' }).click();
  await page.getByRole('combobox', { name: 'Text size' }).selectOption('large');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  await page.getByRole('tab', { name: 'Sound' }).click();
  await page.getByRole('checkbox', { name: 'Sound on' }).check();
  await page.getByRole('button', { name: 'Test' }).click();
  await page.screenshot({ path: testInfo.outputPath('settings.png'), fullPage: true });
  await page.reload();
  await expect(keys.getByRole('button', { name: 'Forward key 1', exact: true })).toHaveText('I');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');

  await intoBarrow(page);
  const bar = page.locator('.world-bar');
  await expect(bar).toContainText('Turn 1, step 1 of 12');
  await page.keyboard.press('w');
  await expect(bar).toContainText('Turn 1, step 1 of 12');
  await page.keyboard.press('i');
  await expect(bar).toContainText('Turn 1, step 2 of 12');
  // Search has a key too.
  await page.keyboard.press('f');
  await expect(bar).toContainText('Turn 2');
});

test('plays out auto-resolve a round at a time at a slower speed', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('tab', { name: 'Display' }).click();
  await page.getByRole('combobox', { name: 'Auto-resolve speed' }).selectOption('fast');
  await intoBarrow(page);
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    save.encounter = {
      enemies: [['predator-small-vicious']],
      nature: 'hostile',
      reaction: 'expected',
      parleyed: false,
      captive: null,
      offer: null,
      quest: null,
      hostile: true,
      spotted: false,
      text: 'Something small and vicious scuttles out of the dark.',
    };
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page
    .getByRole('region', { name: 'Encounter' })
    .getByRole('button', { name: 'Fight' })
    .click();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  // Not over at once: the first round is still on screen.
  await expect(page.locator('.round')).toHaveText('Round 1');
  await expect(page.getByRole('status')).toBeVisible({ timeout: 10000 });
});

test('uses both map graphics options in Chrome Wastes', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/settings');
  await page.getByRole('tab', { name: 'Display' }).click();
  await page.getByRole('combobox', { name: 'Graphics' }).selectOption('vector');
  await page.getByRole('checkbox', { name: 'Wide overland maps' }).check();
  await page.getByRole('checkbox', { name: 'Finer map zoom steps' }).check();
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  const map = page.getByRole('group', { name: 'The City Edge' });
  await expect(map.locator(':scope > g[transform]').first()).toHaveAttribute(
    'transform',
    'scale(1.2 0.85)',
  );
  const zoom = page.getByRole('group', { name: 'Zoom' });
  const fit = zoom.getByRole('button', { name: 'Fit' });
  if (await fit.isEnabled()) await fit.click();
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoom).toContainText('1.25×');
});

test('tells the foes’ turn in Chrome fights on foot unless the setting is off', async ({
  page,
}) => {
  await page.goto('/#/settings');
  await page.getByRole('tab', { name: 'Display' }).click();
  const told = page.getByRole('checkbox', {
    name: 'Chrome foot fights: show foes’ attacks one by one',
  });
  await expect(told).toBeChecked();
  await told.uncheck();
  await page.reload();
  await page.getByRole('tab', { name: 'Display' }).click();
  await expect(told).not.toBeChecked();
  await page.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(told).toBeChecked();
});

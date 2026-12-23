import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { pack } from './fight-harness.ts';

let built: Promise<string> | undefined;
async function open(page: Page, graphics: string, mode: '' | 'row' | 'scroll' | 'ward' = '') {
  const body = await (built ??= pack('e2e/harness/fight-targets.tsx'));
  await page.addInitScript(
    (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
    { ...defaults.settings, graphics, textSize: 'large' },
  );
  await page.route('**/targets', (route) => route.fulfill({ contentType: 'text/html', body }));
  await page.goto('/targets' + (mode && '#' + mode));
  await expect(page.locator('.cmd.attack').first()).toBeVisible();
}
const turn = (page: Page) =>
  page.evaluate(() => {
    dispatchEvent(new Event('read-turn'));
    return document.body.dataset.turn;
  });

test.use({ hasTouch: true, reducedMotion: 'reduce' });
for (const graphics of ['pixel', 'vector']) {
  test(
    'previews identical foes and a fallen ally before committing in ' + graphics,
    async ({ page }, info) => {
      await open(page, graphics);
      const before = await turn(page);
      const attack = page.locator('.cmd.attack').first();
      await attack.tap();
      const cards = page.locator('.aim-choice');
      const enemies = page.locator('.far .target');
      const confirm = page.locator('.aim-confirm');
      await expect(cards).toHaveCount(2);
      await expect(confirm).toBeDisabled();
      await enemies.first().tap();
      await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
      await cards.nth(1).tap();
      await expect(enemies.nth(1)).toHaveClass(/aimed/);
      await expect(page.locator('.aim-bar')).toContainText('Front · Slot 2');
      await expect(page.locator('.aim-choice .figure').first()).toHaveCSS('height', '32px');
      await page.screenshot({ path: info.outputPath('foes.png') });
      expect(await turn(page)).toBe(before);
      await page.keyboard.press('Backspace');
      await expect(cards).toHaveCount(0);
      await page.locator('.cmd.aid').tap();
      await page.locator('.near .target').tap();
      await expect(page.locator('.aim-bar')).toContainText('Grukk');
      await expect(cards.locator('.figure')).toHaveCount(1);
      await page.getByRole('button', { name: 'Back', exact: true }).tap();
      expect(await turn(page)).toBe(before);
      await attack.tap();
      await page.keyboard.press('1');
      await expect(cards.first()).toBeFocused();
      await page.evaluate(() => dispatchEvent(new Event('lose-target')));
      await confirm.tap();
      await expect(attack).toBeVisible();
      expect(await turn(page)).toBe(before);
      await attack.tap();
      await page.keyboard.press('1');
      await expect(cards.first()).toContainText('Slot 2');
      await page.keyboard.press('Enter');
      await expect(confirm).toHaveCount(0);
      expect(await turn(page)).not.toBe(before);
    },
  );

  test('frames a whole row without spending the spell in ' + graphics, async ({ page }, info) => {
    await open(page, graphics, 'row');
    const spell = page.locator('.cmd.magic').filter({ hasText: /Wind of the Final Repose/i });
    const before = await turn(page);
    await spell.tap();
    const first = page.locator('.aim-choice').first();
    const confirm = page.locator('.aim-confirm');
    await first.tap();
    await expect(first).toContainText('Front row · 8 targets');
    await expect(page.locator('.far .aimed')).toHaveCount(8);
    await expect(first.locator('.figure')).toHaveCount(8);
    await page.screenshot({ path: info.outputPath('row.png') });
    if (graphics === 'pixel') await expect(first).toHaveScreenshot('row.png');
    for (const [width, height] of [
      [1024, 576],
      [320, 568],
      [568, 320],
      [667, 375],
    ] as const) {
      await page.setViewportSize({ width, height });
      await first.tap();
      if (width > 760)
        await expect(page.locator('.far .aimed').first()).toBeInViewport({ ratio: 1 });
      await expect(confirm).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeInViewport({
        ratio: 1,
      });
      expect(await first.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await page.screenshot({ path: info.outputPath('row-' + width + '.png') });
    }
    await page.keyboard.press('2');
    await expect(page.locator('.far .aimed')).toHaveCount(1);
    await expect(page.locator('.aim-bar')).toContainText('Second row · 1 target');
    await page.keyboard.press('Backspace');
    expect(await turn(page)).toBe(before);
    await spell.tap();
    await page.locator('.far .target').last().tap();
    await expect(page.locator('.far .aimed')).toHaveCount(8);
    await expect(confirm).toHaveText('Cast');
    await confirm.tap();
    await expect(confirm).toHaveCount(0);
    expect(await turn(page)).not.toBe(before);
    const results = page.getByRole('region', { name: 'Resolved effects' });
    await expect(results).toContainText('8 asleep');
    await expect(results).toContainText('Spent · 1 spell slot');
    await results.locator('summary').tap();
    await expect(results.getByRole('listitem')).toHaveCount(8);
    await expect(results).toContainText('Thug or Militia [1-8] · Asleep');
    await expect(page.locator('.resolution.magic')).toHaveCount(8);
    await expect(page.locator('.resolution.magic').first()).toHaveCSS('animation-name', 'none');
    await results.screenshot({ path: info.outputPath('resolved-row.png') });
    await page.locator('.cmd.attack').first().tap();
    await expect(results).toHaveCount(0);
    await expect(page.locator('.resolution')).toHaveCount(0);
  });
}

test('identifies a ward that turned a blow without showing damage', async ({ page }) => {
  await open(page, 'pixel', 'ward');
  await page.locator('.cmd.attack').first().tap();
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  const strip = page.getByRole('region', { name: 'Resolved effects' });
  await expect(strip).toContainText('Thug or Militia [1-1] · Blocked by ward');
  await expect(strip).not.toContainText('HP');
  await expect(page.locator('[data-slot="foe-0-0"] .resolution.magic')).toHaveCount(1);
});

test('reports the actual scroll target and cost, and clears the highlight on the next order', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'pixel', 'scroll');
  await page.locator('.cmd.magic').filter({ hasText: 'Scrolls and devices' }).click();
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  const strip = page.getByRole('region', { name: 'Resolved effects' });
  await expect(strip).toContainText('The Coruscating Coffin');
  await expect(strip).toContainText(/Thug or Militia \[1-2\] · −\d+ HP/);
  await expect(strip).toContainText('Spent · 1 scroll');
  await expect(strip).not.toContainText('spell slot');
  await expect(page.locator('[data-slot="foe-0-1"] .resolution')).toHaveCSS(
    'animation-name',
    'resolution-glow',
  );
  await expect(page.locator('.resolution.harm').first()).toHaveCSS('color', 'rgb(255, 130, 94)');
  await strip.screenshot({ path: info.outputPath('scroll.png') });
  await page.locator('.cmd.attack').first().click();
  await expect(strip).toHaveCount(0);
  await expect(page.locator('.resolution')).toHaveCount(0);
});

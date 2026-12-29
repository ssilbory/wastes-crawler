import { expect, test, type Page } from '@playwright/test';
import { hereAction, makeCamp, ROSTER } from './chrome-wastes-world.ts';

// The `?` list of keys on Chrome Wastes screens, as the fantasy screens have it.
async function rollOut(page: Page, seed: string) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto(`/#/chrome/wastes/seed/${seed}`);
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
}

test('lists the wastes map keys behind ? and the Keys button', async ({ page }) => {
  await rollOut(page, 'road-1');
  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  await page.keyboard.press('?');
  const keys = page.getByRole('dialog', { name: 'Keys' });
  await expect(keys).toContainText('Target the hex in focus');
  await expect(keys).toContainText('Arrow keys');
  await page.keyboard.press('?');
  await expect(keys).toHaveCount(0);
  await page.getByRole('button', { name: 'Keys' }).click();
  await expect(keys).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(keys).toHaveCount(0);
});

test('leaves ? to the operator builder shown over the map', async ({ page }) => {
  await rollOut(page, 'road-1');
  await page.getByRole('button', { name: 'Character creation' }).click();
  await expect(page.getByRole('navigation', { name: 'Operator steps' })).toBeVisible();
  await page.keyboard.press('?');
  // A list opened under the hidden map wouldn't show, so look for it hidden too.
  await expect(page.getByRole('dialog', { name: 'Keys', includeHidden: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const keys = page.getByRole('dialog', { name: 'Keys' });
  await page.keyboard.press('?');
  await expect(keys).toContainText('Target the hex in focus');
});

test('lists the crawl keys as the settings bind them, without Search', async ({ page }) => {
  await rollOut(page, 'crawl-1');
  await page.locator('[data-hex="12,7"]').click();
  for (let day = 0; day < 2; day++) {
    await page.getByRole('button', { name: 'Drive today only' }).click();
    await makeCamp(page);
  }
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await hereAction(page, 'Go into Old Transit Hub');
  await expect(
    page.getByRole('heading', { name: 'Old Transit Hub: Old Transit Hub, level 1' }),
  ).toBeVisible();
  await page.keyboard.press('?');
  const keys = page.getByRole('dialog', { name: 'Keys' });
  await expect(keys).toContainText('Take the stairs');
  await expect(keys).toContainText('Click the full map');
  await expect(keys).not.toContainText('Search');
  await page.keyboard.press('Escape');
  await expect(keys).toHaveCount(0);
});

test('lists the fight keys, and the number keys wait while the list is open', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // A fixed seed: the party wins initiative.
  await page.goto('/#/chrome/skirmish/seed/e2e-2');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Fight' }).click();
  await expect(page.getByRole('heading', { name: /Skirmish, round/ })).toBeVisible();
  await page.keyboard.press('?');
  const keys = page.getByRole('dialog', { name: 'Keys' });
  await expect(keys).toContainText('Shoot, or strike with a melee weapon in hand');
  await expect(keys).toContainText('Pick the next target');
  await expect(keys).toContainText('Pick the previous or next weapon');
  await expect(keys).toContainText('Flip to the previous or next of the crew');
  const lines = page.getByRole('region', { name: 'Fight log' }).getByRole('listitem');
  const before = await lines.count();
  await page.keyboard.press('1');
  await expect(lines).toHaveCount(before);
  await page.keyboard.press('?');
  await expect(keys).toHaveCount(0);
});

test('picks a weapon with Up and Down, then gives its orders from 1', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/skirmish/seed/e2e-2');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('melee');
  await page.getByRole('button', { name: 'Fight' }).click();
  const orders = page.getByRole('region', { name: "Rook's orders" });
  const held = orders.getByRole('group', { name: 'Weapon' }).getByRole('button', { pressed: true });
  await expect(held).toHaveAttribute('title', 'Rifle');
  /** What the default order in More would do now. */
  const wouldUse = async (what: string) => {
    await page.keyboard.press('m');
    const more = page.getByRole('dialog', { name: 'More orders' });
    await expect(more.getByRole('button', { name: /^Use default/ })).toContainText(what);
    await page.keyboard.press('Escape');
    await expect(more).toHaveCount(0);
  };
  // A rifle can't fire in melee, so the default falls to a weapon that can attack.
  await wouldUse('Knife');
  await page.keyboard.press('ArrowDown');
  await expect(held).toHaveText('Knife');
  await wouldUse('Knife');
  await page.keyboard.press('ArrowDown');
  await expect(held).toHaveText(/Unarmed/);
  await wouldUse('Unarmed');
  await page.keyboard.press('ArrowDown');
  await expect(held).toHaveAttribute('title', 'Rifle');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(held).toHaveText('Knife');
  await expect(orders.locator('.foot-order').first()).toHaveText(/^1Strike.*Knife/);
  // On the keys: the log in focus keeps the arrows to scroll by.
  await page.getByRole('region', { name: 'Fight log' }).getByRole('log').focus();
  await page.keyboard.press('ArrowDown');
  await expect(held).toHaveText('Knife');
  await page.keyboard.press('1');
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    /Rook (hits|misses) .* with Knife/,
  );
  await expect(held).toHaveText('Knife');
});

import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit } from './barrow.ts';
import { beginWith } from './inventory.ts';
import {
  card,
  choice,
  HERD,
  loadButton,
  pickRider,
  RIDDEN_COMPANION,
  riderButton,
  riders,
} from './mounts.ts';
import { closeWindow, openWindow } from './windows.ts';
import { pickRow } from './rows.ts';
import { goTo } from './town-tabs.ts';

// Presentation F7c: the party's animals as cards, in the Mounts window and at the stable.
const stable = (page: Page) => page.getByRole('region', { name: "The party's mounts" });
async function visitStable(page: Page) {
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Stable', "The party's");
}
test.beforeEach(({ page }) => page.setViewportSize({ width: 1440, height: 1080 }));

test('shows two groups, with hit points in words and wounds in the picture', async ({ page }) => {
  await beginWith(page, HERD);
  const mounts = await openWindow(page, 'Mounts');
  await expect(mounts.getByRole('heading', { level: 3 })).toHaveText([
    'Waits outside',
    'Goes underground',
  ]);
  await expect(mounts.locator('.mount-figure')).toHaveCount(6);
  await expect(mounts.getByRole('listitem')).toHaveCount(6);
  await expect(mounts.getByRole('group', { name: 'Animals', exact: true })).toHaveCount(1);
  await expect(card(mounts, 'War Boar')).toContainText('HP 4/24');
  await expect(card(mounts, 'War Boar').locator('.hp-bar')).toHaveClass(/low/);
  await expect(card(mounts, 'Riding Aurochs').locator('.hp-bar')).toHaveClass(/hurt/);
  await expect(card(mounts, 'Riding Elk')).toContainText(/of 5, .* free/);
  await expect(card(mounts, 'Riding Elk 2')).toContainText('0 of 20, 20 free');
  // A pack beast has no saddle.
  await expect(riderButton(mounts, 'Pack Bison')).toHaveCount(0);

  // The bars start and end in line, and the wounds go with the hit points.
  for (const bar of ['.hp-bar', '.load-bar']) {
    const at = await mounts
      .locator(bar)
      .evaluateAll((all) =>
        all.map((el) => el.getBoundingClientRect()).map((r) => `${r.left} ${r.right}`),
      );
    expect(new Set(at).size, bar).toBe(1);
  }
  const parts = (name: string) => card(mounts, name).locator('.mount-figure path').count();
  const whole = await parts('Riding Elk');
  expect(await parts('Riding Elk 2')).toBe(whole);
  await closeWindow(page);
  await edit(page, `save.mounts[0].hp = 5; save.mounts[4].hp = 3; save.mounts[1].hp = 10;`);
  await openWindow(page, 'Mounts');
  const hurt = await parts('Riding Elk');
  expect(hurt).toBeGreaterThan(whole);
  expect(await parts('Riding Elk 2')).toBeGreaterThan(hurt);
  await expect(card(mounts, 'Riding Aurochs').locator('.hp-bar')).toHaveClass(/fine/);
});

test('puts a rider up, moves one from another animal, and takes one off', async ({ page }) => {
  await beginWith(page, HERD + RIDDEN_COMPANION);
  const mounts = await openWindow(page, 'Mounts');
  await expect(riderButton(mounts, 'Riding Elk').locator('.character-portrait')).toBeVisible();
  await expect(riderButton(mounts, 'War Boar').locator('.empty-saddle')).toBeVisible();

  await riderButton(mounts, 'Riding Goat').click();
  await expect(choice(mounts, 'Riding Goat', 'Telwin')).toHaveAttribute('aria-pressed', 'true');
  for (const [who, reason] of [
    ['Gretar', 'Gretar is a centaur and rides no one.'],
    ['Marsan', "Riding Goat can't carry Marsan."],
  ] as const) {
    await expect(choice(mounts, 'Riding Goat', who)).toContainText(reason);
    await expect(choice(mounts, 'Riding Goat', who)).toHaveAttribute('aria-disabled', 'true');
  }
  await choice(mounts, 'Riding Goat', 'Lashana').click();
  await expect(riderButton(mounts, 'Riding Goat')).toContainText('Lashana');
  await expect(riderButton(mounts, 'Riding Goat')).toBeFocused();
  await expect(riderButton(mounts, 'Riding Goat')).toHaveAttribute('aria-expanded', 'false');

  // Her companion's rider is told of it, and stays on it.
  await riderButton(mounts, 'War Boar').click();
  await expect(choice(mounts, 'War Boar', 'Wildera')).toContainText(
    'Wildera rides Bramble; get down first.',
  );
  await choice(mounts, 'War Boar', 'Wildera').click({ force: true });
  await expect(card(mounts, 'War Boar').getByRole('alert')).toHaveText(
    'Wildera rides Bramble; get down first.',
  );
  await expect(choice(mounts, 'War Boar', 'Marsan')).toContainText('on Riding Elk now');
  await choice(mounts, 'War Boar', 'Marsan').click();
  await expect(mounts.getByRole('alert')).toHaveCount(0);
  await expect(riderButton(mounts, 'Riding Elk')).toContainText('No rider');

  await pickRider(mounts, 'Riding Goat', 'No rider');
  const after = [
    'Riding Elk: none',
    'Riding Aurochs: none',
    'Riding Goat: none',
    'War Boar: Marsan',
    'Riding Elk 2: none',
  ];
  expect(await riders(page)).toEqual(after);
  await closeWindow(page);
  await edit(page, '');
  await openWindow(page, 'Mounts');
  await expect(riderButton(mounts, 'War Boar')).toContainText('Marsan');
  await expect(card(mounts, 'War Boar')).toContainText('HP 4/24');
  expect(await riders(page)).toEqual(after);
});

test('lists a load, a card at a time, and refuses a rider it is too heavy for', async ({
  page,
}) => {
  await beginWith(page, HERD);
  const mounts = await openWindow(page, 'Mounts');
  await loadButton(mounts, 'Riding Aurochs').click();
  const aurochs = card(mounts, 'Riding Aurochs');
  await expect(aurochs.locator('.item-line')).toHaveCount(5);
  await expect(aurochs).toContainText('Magic · 1d8+1 damage');
  await expect(aurochs).toContainText('in the shop');
  // Nothing in the list can be pressed.
  await expect(aurochs.locator('.item-lines button')).toHaveCount(0);
  await loadButton(mounts, 'War Boar').click();
  await expect(card(mounts, 'War Boar')).toContainText('Carries nothing.');
  await expect(mounts.locator('[aria-expanded="true"]')).toHaveCount(1);

  await riderButton(mounts, 'Riding Aurochs').click();
  const reason = 'Riding Aurochs carries too much to take a rider; lighten it to 5.';
  await expect(choice(mounts, 'Riding Aurochs', 'Lashana')).toContainText(reason);
  await choice(mounts, 'Riding Aurochs', 'Lashana').click({ force: true });
  const alert = aurochs.getByRole('alert');
  await expect(alert).toHaveText(reason);
  // Refused again for the same reason, a new alert says so again.
  const said = await alert.elementHandle();
  await choice(mounts, 'Riding Aurochs', 'Lashana').click({ force: true });
  await expect.poll(() => said?.evaluate((el) => el.isConnected)).toBe(false);
  await expect(alert).toHaveText(reason);
  expect(await riders(page)).toContain('Riding Aurochs: none');
});

test('asks before setting an animal loose, and says why it can’t be', async ({ page }) => {
  await beginWith(page, HERD);
  const mounts = await openWindow(page, 'Mounts');
  const loose = (name: string) => mounts.getByRole('button', { name: `Set loose ${name}` });
  await loose('Riding Aurochs').click();
  await expect(card(mounts, 'Riding Aurochs').getByRole('alert')).toHaveText(
    "Take Riding Aurochs's load first.",
  );
  await loose('War Boar').click();
  const sure = mounts.getByRole('button', { name: 'Set War Boar loose for good' });
  await expect(sure).toBeVisible();
  await expect(mounts.getByRole('button', { name: 'Keep' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card(mounts, 'War Boar')).toBeVisible();
  await loose('War Boar').click();
  await sure.click();
  await expect(card(mounts, 'War Boar')).toHaveCount(0);
  // On to the one that took its place.
  await expect(loadButton(mounts, 'Riding Elk 2')).toBeFocused();
  expect(await riders(page)).toHaveLength(4);
});

test('waits at a dungeon’s entrance, while the pack beast goes down', async ({ page }) => {
  await beginWith(
    page,
    `${HERD} save.npcs[0].inventory = []; save.position = { col: 5, row: 10 };
     save.visited.push('4,9', '5,10');`,
  );
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await expect(page.getByRole('button', { name: /^Climb out/ })).toBeVisible();
  const mounts = await openWindow(page, 'Mounts');
  const refusal = 'The mounts wait at the entrance.';
  await expect(mounts).toContainText(refusal);
  await expect(card(mounts, 'Pack Bison')).toBeVisible();
  await riderButton(mounts, 'Riding Elk').click();
  await choice(mounts, 'Riding Elk', 'No rider').click({ force: true });
  await expect(card(mounts, 'Riding Elk').getByRole('alert')).toHaveText(refusal);
  await mounts.getByRole('button', { name: 'Set loose War Boar' }).click();
  await expect(card(mounts, 'War Boar').getByRole('alert')).toHaveText(refusal);
  expect(await riders(page)).toContain('Riding Elk: Marsan');
  await closeWindow(page);
  // The companions window still has the pack beast too.
  await expect(await openWindow(page, 'NPCs')).toContainText('Pack Bison');
  await closeWindow(page);

  await page.getByRole('button', { name: /^Climb out/ }).click();
  await openWindow(page, 'Mounts');
  await expect(mounts).not.toContainText(refusal);
  await expect(mounts.getByRole('alert')).toHaveCount(0);
  await pickRider(mounts, 'Riding Elk', 'No rider');
});

test('opens for a pack beast alone, and not for a party without animals', async ({ page }) => {
  await beginWith(page, `${HERD} save.mounts = [];`);
  const mounts = await openWindow(page, 'Mounts');
  await expect(mounts.getByRole('heading', { level: 3 })).toHaveText(['Goes underground']);
  await closeWindow(page);
  await edit(page, 'save.npcs = [];');
  await page.getByRole('button', { name: 'Menu' }).click();
  const windows = page.getByRole('navigation', { name: 'Windows' });
  await expect(windows.getByRole('button', { name: 'Return to Overland start' })).toBeVisible();
  await expect(windows.getByRole('button', { name: 'Mounts' })).toHaveCount(0);
});

test('sells at a tap once unloaded, and says when the stable is empty', async ({ page }) => {
  await beginWith(page, `${HERD} save.mounts = save.mounts.slice(0, 3); save.npcs = [];`);
  await visitStable(page);
  const own = stable(page);
  await expect(page.getByRole('region', { name: 'Mounts for sale' }).locator('svg')).toHaveCount(0);
  const sell = (name: string) => card(own, name).getByRole('button', { name: /^Sell/ });
  await sell('Riding Aurochs').click();
  await expect(card(own, 'Riding Aurochs').getByRole('alert')).toHaveText(
    "Take Riding Aurochs's load first.",
  );
  // The refusal goes once something has changed.
  await sell('Riding Goat').click();
  await expect(card(own, 'Riding Goat')).toHaveCount(0);
  await expect(own.getByRole('alert')).toHaveCount(0);
  await expect(loadButton(own, 'Riding Aurochs')).toBeFocused();
  await pickRider(own, 'Riding Elk', 'Telwin');
  expect(await riders(page)).toEqual(['Riding Elk: Telwin', 'Riding Aurochs: none']);

  await edit(page, 'for (const x of save.mounts) x.inventory = [];');
  await visitStable(page);
  await sell('Riding Elk').click();
  await sell('Riding Aurochs').click();
  await expect(own).toContainText('The party has no animals yet.');
  await expect(own).toBeFocused();
});

test('starts a new animal closed, though it takes the id of one that was open', async ({
  page,
}) => {
  await beginWith(page, `${HERD} for (const x of save.mounts) x.inventory = [];`);
  await visitStable(page);
  const mounts = await openWindow(page, 'Mounts');
  await loadButton(mounts, 'Riding Elk').click();
  await closeWindow(page);
  await card(stable(page), 'Riding Elk')
    .getByRole('button', { name: /^Sell Riding Elk \(/ })
    .click();
  await goTo(page, 'Stable', 'Buy');
  const sale = page.getByRole('region', { name: 'Mounts for sale' });
  const elk = await pickRow(page, /^Riding Elk · /, sale);
  await elk.getByRole('button', { name: /^Buy/ }).click();
  await goTo(page, 'Stable', "The party's");
  await expect(card(stable(page), 'Riding Elk')).toHaveCount(1);
  await openWindow(page, 'Mounts');
  await expect(loadButton(mounts, 'Riding Elk')).toHaveAttribute('aria-expanded', 'false');
});

test('works from the keyboard', async ({ page }) => {
  await beginWith(page, HERD);
  const mounts = await openWindow(page, 'Mounts');
  await loadButton(mounts, 'Riding Goat').focus();
  await page.keyboard.press('Enter');
  await expect(loadButton(mounts, 'Riding Goat')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(riderButton(mounts, 'Riding Goat')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(riderButton(mounts, 'Riding Goat')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(choice(mounts, 'Riding Goat', 'No rider')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(riderButton(mounts, 'Riding Goat')).toContainText('No rider');
  await expect(riderButton(mounts, 'Riding Goat')).toBeFocused();
});

test.describe('on a small phone in large text', () => {
  test.use({ hasTouch: true, contextOptions: { reducedMotion: 'reduce' } });

  test('keeps the focused button in sight, and every button easy to touch', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(
      (text) => localStorage.setItem('wastes-crawler.settings', text),
      JSON.stringify({ ...defaults.settings, textSize: 'large' }),
    );
    await beginWith(page, HERD);
    const shown = (at: ReturnType<typeof riderButton>) =>
      at.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return el === document.activeElement && !!hit && el.contains(hit);
      });
    const mounts = await openWindow(page, 'Mounts');
    await loadButton(mounts, 'Riding Aurochs').tap();
    await expect.poll(() => shown(loadButton(mounts, 'Riding Aurochs'))).toBe(true);
    await riderButton(mounts, 'War Boar').tap();
    await choice(mounts, 'War Boar', 'Lashana').tap();
    await expect.poll(() => shown(riderButton(mounts, 'War Boar'))).toBe(true);
    const small = await mounts
      .locator('button')
      .evaluateAll((all) =>
        all
          .filter((b) => b.getBoundingClientRect().height < 44)
          .map((b) => `${b.textContent} ${b.getBoundingClientRect().height}`),
      );
    expect(small).toEqual([]);
    await closeWindow(page);

    await visitStable(page);
    // By key: two taps this close and quick are a double one, which makes no choice.
    await riderButton(stable(page), 'Riding Elk 2').press('Enter');
    await choice(stable(page), 'Riding Elk 2', 'Lashana').tap();
    await expect(riderButton(stable(page), 'War Boar')).toContainText('No rider');
    await expect.poll(() => shown(riderButton(stable(page), 'Riding Elk 2'))).toBe(true);
  });
});

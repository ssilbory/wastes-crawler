import { expect, test } from '@playwright/test';
import { edit, startAtBarrow } from './barrow.ts';
import { beginWith, gear, head, line, openInventory, openLine, PACKS, saved } from './inventory.ts';
import { pickRow } from './rows.ts';
import { goTo } from './town-tabs.ts';

// Presentation F7b: what can't be undone asks first, and the list keeps its place after a change.
test.beforeEach(({ page }) => page.setViewportSize({ width: 1280, height: 720 }));

test('asks before a drop, a salvage, and leaving something from the stash', async ({ page }) => {
  await beginWith(page, PACKS);
  await openInventory(page, 'Marsan');
  await openLine(page, 'Mirror, hand');
  await line(page, 'Mirror, hand').getByRole('button', { name: 'Drop' }).click();
  await line(page, 'Mirror, hand').getByRole('button', { name: 'Keep' }).click();
  expect(await saved(page, 'Marsan')).toContain('mirror-hand 1 stowed');
  await line(page, 'Mirror, hand').getByRole('button', { name: 'Drop' }).click();
  await line(page, 'Mirror, hand').getByRole('button', { name: 'Drop for good' }).click();
  await expect(line(page, 'Mirror, hand')).toHaveCount(0);
  // The focus goes on to a line that is still there.
  await expect(gear(page).locator('.item-head:focus')).toHaveCount(1);

  await openLine(page, 'Dagger');
  await line(page, 'Dagger').getByRole('button', { name: 'Salvage (0.25 metal each)' }).click();
  expect(await saved(page, 'Marsan')).toContain('dagger 1 readied');
  await line(page, 'Dagger')
    .getByRole('button', { name: /breaks it down$/ })
    .click();
  const stash = page.getByRole('region', { name: 'Stash' });
  await expect(stash).toContainText('0.5 metal scrap');
  expect(await saved(page, 'Marsan')).not.toContain('dagger 1 readied');

  const dice = line(page, 'd6 loot dice');
  await expect(dice).toContainText('× 3');
  await openLine(page, 'd6 loot dice');
  await dice.getByRole('button', { name: 'Leave a d6' }).click();
  await expect(dice).toContainText('× 3');
  await dice.getByRole('button', { name: 'Leave it for good' }).click();
  await expect(dice).toContainText('× 2');
  await expect(head(page, 'd6 loot dice')).toBeFocused();
  // Leaving another asks afresh.
  await expect(dice.getByRole('button', { name: 'Leave it for good' })).toHaveCount(0);
  await openLine(page, 'd10 loot die');
  await line(page, 'd10 loot die').getByRole('button', { name: 'Leave a d10' }).click();
  await line(page, 'd10 loot die').getByRole('button', { name: 'Leave it for good' }).click();
  await expect(line(page, 'd10 loot die')).toHaveCount(0);
  await expect(head(page, 'Beast hide')).toBeFocused();
});

test('says how many a drop or salvage is for, and asks again when that changes', async ({
  page,
}) => {
  await beginWith(
    page,
    `${PACKS} m('Marsan').character.inventory.find((e) => e.id === 'crowbar').quantity = 4;`,
  );
  await openInventory(page, 'Marsan');
  await openLine(page, 'Crowbar');
  const bars = line(page, 'Crowbar');
  const count = bars.getByRole('spinbutton');
  // Whatever the box still shows, the button says what it will do.
  for (const [typed, n] of [
    ['', 1],
    ['0', 1],
    ['2.5', 2],
    ['99', 4],
  ] as const) {
    await count.fill(typed);
    await bars.getByRole('button', { name: 'Drop', exact: true }).click();
    await expect(bars.getByRole('button', { name: `Drop ${n} for good` })).toBeVisible();
    await bars.getByRole('button', { name: 'Keep' }).click();
  }
  await count.fill('3');
  await bars.getByRole('button', { name: 'Drop', exact: true }).click();
  await bars.getByRole('button', { name: 'One fewer' }).click();
  await expect(bars.getByRole('button', { name: /for good$/ })).toHaveCount(0);
  await bars.getByRole('button', { name: /^Salvage/ }).click();
  await expect(bars.getByRole('button', { name: /breaks 2 down$/ })).toBeVisible();
  await count.fill('3');
  await expect(bars.getByRole('button', { name: /down$/ })).toHaveCount(0);
  await count.fill('2.5');
  await bars.getByRole('button', { name: 'Drop', exact: true }).click();
  await bars.getByRole('button', { name: 'Drop 2 for good' }).click();
  await expect(bars).toContainText('× 2');
  expect(await saved(page, 'Marsan')).toContain('crowbar 2 stowed');
});

// Loot enough that the party stash alone pins the taker down.
const LADEN = `${PACKS} save.loot = [{ count: 60, sides: 6 }];`;

test('asks before a gift the party stash makes too heavy, for that one gift', async ({ page }) => {
  await beginWith(page, LADEN);
  await openInventory(page, 'Gretar');
  await openLine(page, 'Torch');
  const torch = line(page, 'Torch');
  const to = (who: string) => torch.getByRole('button', { name: new RegExp(`^${who} Readied`) });
  const asked = (who: string) =>
    torch.getByRole('group', { name: `${who} will be too heavy to move. Give anyway?` });
  const torches = async () =>
    (await saved(page, 'Gretar')).filter((x: string) => x.startsWith('torch'));
  const mine = await torches();
  await expect(to('Marsan')).toContainText('Too heavy to move by');
  await to('Marsan').press('Enter');
  await expect(asked('Marsan').getByRole('button', { name: 'Keep' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(to('Marsan')).toBeFocused();
  // Another number asks afresh.
  await to('Marsan').click();
  await torch.getByRole('button', { name: 'One fewer' }).click();
  await torch.getByRole('button', { name: 'One more' }).click();
  await expect(asked('Marsan')).toHaveCount(0);
  await to('Marsan').click();
  expect(await torches()).toEqual(mine);
  await asked('Marsan').getByRole('button', { name: 'Give anyway' }).click();
  await expect(torch).toHaveCount(0);
  expect(await torches()).toEqual([]);
});

test('asks at the shop before the same gift', async ({ page }) => {
  await beginWith(page, LADEN);
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Shop', 'Pack');
  await page.getByRole('combobox', { name: 'Whose' }).selectOption({ label: 'Gretar' });
  const pack = page.getByRole('region', { name: "Gretar's pack" });
  await pickRow(page, /^Torch/, pack);
  const give = pack.getByRole('combobox', { name: 'Give torch to' });
  const before = await saved(page, 'Gretar');
  await give.selectOption({ label: 'Marsan' });
  const asked = pack.getByRole('group', {
    name: 'Marsan will be too heavy to move. Give anyway?',
  });
  await asked.getByRole('button', { name: 'Keep' }).click();
  await expect(give).toBeFocused();
  expect(await saved(page, 'Gretar')).toEqual(before);
  await give.selectOption({ label: 'Marsan' });
  await asked.getByRole('button', { name: 'Give anyway' }).click();
  await expect(asked).toHaveCount(0);
  expect(await saved(page, 'Gretar')).not.toEqual(before);
});

test('keeps to the open line underground when the turn burns up the one before it', async ({
  page,
}) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await expect(page.getByRole('img', { name: 'Dungeon view' })).toBeVisible();
  await edit(
    page,
    `for (const m of save.members) m.character.inventory = [];
     save.members[0].character.inventory = ['torch', 'crowbar', 'mirror-hand'].map((id) => (
       { id, quantity: id === 'crowbar' ? 3 : 1, location: 'stowed' }));
     Object.assign(save.light, { lit: 'torch', torch: 4, kitTorches: 0 });
     save.rng = [1, 2, 3, 4];`,
  );
  await openInventory(page, 'Snag');
  await expect(gear(page)).toContainText('Underground, each change takes a turn.');
  await openLine(page, 'Crowbar');
  await line(page, 'Crowbar').getByRole('spinbutton').fill('1');
  await line(page, 'Crowbar').getByRole('button', { name: 'Drop', exact: true }).click();
  await line(page, 'Crowbar').getByRole('button', { name: 'Drop 1 for good' }).click();
  expect(await saved(page, 'Snag')).toEqual(['crowbar 2 stowed', 'mirror-hand 1 stowed']);
  await expect(head(page, 'Crowbar')).toHaveAttribute('aria-expanded', 'true');
  await expect(head(page, 'Crowbar')).toBeFocused();
  await expect(gear(page).locator('[aria-expanded="true"]')).toHaveCount(1);
});

import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit } from './barrow.ts';
import {
  beginWith,
  gear,
  head,
  line,
  openInventory,
  openLine,
  PACKS,
  pickMember,
  place,
  saved,
} from './inventory.ts';

// Presentation F7b: gear by where it is carried, a line open at a time, and the party stash.
const SCROLL = 'Scroll of Query the Skull (caster level 3)';
/** The names of a place's lines, in the order shown. */
const names = (page: Page, where: string) =>
  place(page, where)
    .locator('.item-line')
    .evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
const back = (page: Page) => page.getByRole('button', { name: 'Back to the map' }).click();
test.beforeEach(({ page }) => page.setViewportSize({ width: 1280, height: 720 }));

test('groups each place’s lines, says what marks and bars mean, and opens one line at a time', async ({
  page,
}) => {
  await beginWith(page, `${PACKS} save.loot[0].count = 14;`);
  await openInventory(page, 'Gretar');
  expect(await names(page, 'readied')).toEqual([
    'Spear, Light',
    'Dagger',
    'Sword, Long +1 (mastercrafted)',
    'Halberd (jury-rigged)',
  ]);
  const stowed = await names(page, 'stowed');
  expect(stowed.slice(0, 4)).toEqual([
    'Scroll of The Coruscating Coffin (caster level 5)',
    'Wand of Query the Skull (caster level 5, 4 charges)',
    'Rations, one week',
    'Torch',
  ]);
  await expect(line(page, 'Sword, Long +1 (mastercrafted)')).toContainText('Magic · 1d8+1 damage');
  await expect(line(page, 'Halberd (jury-rigged)')).not.toContainText('Magic');
  const readied = place(page, 'readied').locator('.place-group');
  await expect(readied).toContainText(/\d+ of \d+ Overloaded by \d+/);
  await expect(readied).toContainText('Includes 5 worn');
  await expect(readied.locator('.load-bar.over .limit')).toHaveCount(1);

  await openLine(page, 'Dagger');
  await openLine(page, 'Torch');
  await expect(gear(page).locator('[aria-expanded="true"]')).toHaveCount(1);
  await head(page, 'Torch').click();
  await expect(gear(page).locator('[aria-expanded="true"]')).toHaveCount(0);
  // Someone who can carry some of the stash is told how much of the load that is.
  await pickMember(page, 'Marsan');
  await expect(place(page, 'stowed').locator('.place-group')).toContainText(
    /\d+(\.5)? of \d+, \d+(\.5)? free.*Includes \d+(\.5)? of the party stash/,
  );
  await expect(place(page, 'worn')).toContainText('Counts as readied');
});

test('says so when nothing is carried in a place', async ({ page }) => {
  await beginWith(page, `m('Marsan').character.inventory = []; save.rations = 0; save.loot = [];`);
  await openInventory(page, 'Marsan');
  for (const text of ['Nothing worn.', 'Nothing readied.', 'Nothing stowed.'])
    await expect(gear(page)).toContainText(text);
  await expect(page.getByRole('region', { name: 'Stash' })).toContainText(
    'No loot, components or rations.',
  );
});

test('splits a stack, readies a scroll, and gives with the load seen first', async ({ page }) => {
  await beginWith(page, PACKS);
  await openInventory(page, 'Marsan');
  await openLine(page, 'Torch');
  await line(page, 'Torch').getByRole('spinbutton').fill('2');
  await line(page, 'Torch').getByRole('button', { name: 'Ready', exact: true }).click();
  expect(await saved(page, 'Marsan')).toEqual(
    expect.arrayContaining(['torch 4 stowed', 'torch 2 readied']),
  );
  // The part left behind stays open, with the focus, and counts all of itself again.
  const rest = place(page, 'stowed').getByRole('group', { name: 'Torch', exact: true });
  await expect(rest.getByRole('button').first()).toBeFocused();
  await expect(rest.getByRole('spinbutton')).toHaveValue('4');
  await rest.getByRole('button', { name: 'One fewer' }).click();
  await expect(rest.getByRole('spinbutton')).toHaveValue('3');

  await openLine(page, SCROLL);
  await line(page, SCROLL).getByRole('button', { name: 'Ready', exact: true }).click();
  await expect(place(page, 'readied').getByRole('group', { name: SCROLL })).toBeVisible();
  await expect(head(page, SCROLL)).toBeFocused();
  await expect(head(page, SCROLL)).toHaveAttribute('aria-expanded', 'false');

  await rest.getByRole('button').first().click();
  await rest.getByRole('spinbutton').fill('3');
  const wildera = rest.getByRole('button', { name: /^Wildera/ });
  await expect(wildera.locator('.character-portrait')).toBeVisible();
  const [, promised] = (await wildera.innerText()).match(/Stowed ([\d.]+\/\d+)/) ?? [];
  await wildera.click();
  expect(await saved(page, 'Marsan')).toContain('torch 1 stowed');
  expect(await saved(page, 'Wildera')).toContain('torch 3 stowed');
  await pickMember(page, 'Wildera');
  await expect(line(page, 'Torch')).toContainText('× 3');
  await expect(place(page, 'stowed').locator('.place-load')).toContainText(
    String(promised).replace('/', ' of '),
  );

  // The same after a reload.
  const text = (await gear(page).innerText()).replace(/\s+/g, ' ');
  await back(page);
  await edit(page, '');
  await openInventory(page, 'Wildera');
  await expect.poll(async () => (await gear(page).innerText()).replace(/\s+/g, ' ')).toBe(text);
});

test('warns of an overload, and gives the reason for what the game refuses', async ({ page }) => {
  await beginWith(
    page,
    `save.loot = []; save.rations = 0; const c = m('Lashana').character;
     c.inventory = []; m('Telwin').character.inventory = [];
     m('Marsan').character.inventory = [
       { id: 'crowbar', quantity: 30, location: 'stowed' },
       { id: 'large-shield', quantity: 1, location: 'worn' },
       { id: 'small-shield', quantity: 1, location: 'stowed' }];`,
  );
  await openInventory(page, 'Marsan');
  await openLine(page, 'Crowbar');
  const crowbars = line(page, 'Crowbar');
  const lashana = crowbars.getByRole('button', { name: /^Lashana/ });
  await expect(lashana).toContainText("Lashana can't carry that much");
  await expect(lashana).toHaveAttribute('aria-disabled', 'true');
  await lashana.click({ force: true });
  await expect(gear(page).getByRole('alert')).toHaveText("Lashana can't carry that much");
  expect(await saved(page, 'Lashana')).toEqual([]);
  expect(await saved(page, 'Marsan')).toContain('crowbar 30 stowed');
  // Only what is made to be worn can be, and a second shield is refused in the game's own words.
  await expect(crowbars.getByRole('button', { name: 'Wear' })).toHaveCount(0);
  await openLine(page, 'Small Shield');
  await line(page, 'Small Shield').getByRole('button', { name: 'Wear' }).click();
  await expect(gear(page).getByRole('alert')).toHaveText(
    'only one shield can be carried at a time',
  );
  expect(await saved(page, 'Marsan')).toContain('small-shield 1 stowed');
  await openLine(page, 'Crowbar');

  const limit = Number((await crowbars.innerText()).match(/Stowed \d+\/(\d+)/)?.[1] ?? 9);
  await crowbars.getByRole('spinbutton').fill('1');
  const free = Number((await lashana.innerText()).match(/Stowed 1\/(\d+)/)?.[1]);
  expect(limit).toBeGreaterThan(0);
  await crowbars.getByRole('spinbutton').fill(String(free + 1));
  await expect(lashana).toContainText('Overloaded by 1');
  await lashana.click();
  await expect(gear(page).getByRole('alert')).toBeEmpty();
  await pickMember(page, 'Lashana');
  await expect(place(page, 'stowed').locator('.place-load')).toHaveText(
    `${free + 1} of ${free} Overloaded by 1`,
  );
});

test('works from the keyboard', async ({ page }) => {
  await beginWith(page, PACKS);
  await openInventory(page, 'Marsan');
  await head(page, 'Torch').focus();
  await page.keyboard.press('Enter');
  await expect(head(page, 'Torch')).toHaveAttribute('aria-expanded', 'true');
  await expect(head(page, 'Torch')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(line(page, 'Torch').getByRole('button', { name: 'One fewer' })).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(line(page, 'Torch').getByRole('spinbutton')).toHaveValue('5');
  await line(page, 'Torch').getByRole('button', { name: 'Ready', exact: true }).focus();
  await page.keyboard.press('Enter');
  expect(await saved(page, 'Marsan')).toEqual(
    expect.arrayContaining(['torch 1 stowed', 'torch 5 readied']),
  );
  await page.keyboard.press('Enter');
  await expect(gear(page).locator('[aria-expanded="true"]')).toHaveCount(0);
});

test('changes nothing while an encounter waits', async ({ page }) => {
  await beginWith(page, PACKS);
  await edit(
    page,
    `save.encounter = { enemies: [['predator-small-vicious']], nature: 'hostile', reaction: 'expected',
       parleyed: false, captive: null, offer: null, quest: null, hostile: true, spotted: false,
       text: 'Wolves.' };`,
  );
  await page.getByRole('button', { name: "Open Marsan's character sheet" }).click();
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  await expect(gear(page)).toContainText('Settle the encounter first.');
  await openLine(page, 'Torch');
  for (const name of ['Ready', 'Drop'])
    await expect(line(page, 'Torch').getByRole('button', { name, exact: true })).toBeDisabled();
  await expect(line(page, 'd6 loot dice').getByRole('button')).toHaveCount(0);
});

test.describe('on a small phone in large text', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });

  test('keeps long names whole and every action in reach', async ({ page }) => {
    await page.addInitScript(
      (text) => localStorage.setItem('wastes-crawler.settings', text),
      JSON.stringify({ ...defaults.settings, textSize: 'large' }),
    );
    await page.setViewportSize({ width: 320, height: 568 });
    await beginWith(page, PACKS);
    await openInventory(page, 'Gretar');
    const long = 'Wand of Query the Skull (caster level 5, 4 charges)';
    await openLine(page, long);
    await expect(head(page, long)).toBeInViewport({ ratio: 1 });
    expect(
      await page
        .locator('.item-name')
        .evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).length),
    ).toBe(0);
    // Each control turns the page it is on into view, and is big enough to tap.
    for (const control of await line(page, long).getByRole('button').all()) {
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport({ ratio: 1 });
      expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await line(page, long).getByRole('button', { name: 'Ready', exact: true }).click();
    await expect(head(page, long)).toBeInViewport({ ratio: 1 });
    await expect(head(page, long)).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(
      false,
    );
  });
});

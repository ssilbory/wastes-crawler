import { expect, type Page } from '@playwright/test';
import { edit, WORLD_KEY } from './barrow.ts';

// Shared by the specs that manage gear: the Inventory screen, its members, and its lines.
export const gear = (page: Page) => page.getByRole('region', { name: 'Inventory' });
export const line = (page: Page, name: string) =>
  gear(page).getByRole('group', { name, exact: true });
export const place = (page: Page, name: string) =>
  gear(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });
/** The button that opens a line; the first in it. */
export const head = (page: Page, name: string) => line(page, name).getByRole('button').first();

/** A member's pack as saved: "torch 4 stowed". */
export const saved = (page: Page, who: string) =>
  page.evaluate(
    ([key, name]) => {
      const { members } = JSON.parse(localStorage.getItem(key as string) as string) as {
        members: {
          character: {
            name: string;
            inventory: { id: string; quantity: number; location: string }[];
          };
        }[];
      };
      const pack = members.find((m) => m.character.name === name)?.character.inventory ?? [];
      return pack.map((e) => `${e.id} ${e.quantity} ${e.location}`);
    },
    [WORLD_KEY, who],
  );

/** Opens the Inventory screen from the menu, on one member's gear. */
export async function openInventory(page: Page, member: string) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Inventory', exact: true }).last().click();
  await pickMember(page, member);
}

/** Turns the screen to another member: by a tab, or by the list where the tabs don't fit. */
export async function pickMember(page: Page, member: string) {
  const list = page.getByRole('combobox', { name: 'Party members' });
  const tab = page.getByRole('tab', { name: member, exact: true });
  await expect(list.or(tab).first()).toBeVisible();
  if (await list.count()) await list.selectOption({ label: member });
  else await tab.click();
}

export async function openLine(page: Page, name: string) {
  await head(page, name).click();
  await expect(head(page, name)).toHaveAttribute('aria-expanded', 'true');
}

/** The starter party on the road, with the save changed by `change`. */
export async function beginWith(page: Page, change: string) {
  await page.goto('/#/world/starters');
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  await edit(page, `const m = (n) => save.members.find((x) => x.character.name === n); ${change}`);
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
}

/** Packs of every kind of line: stacks, magic, long names, scrap, and a stash to share. */
export const PACKS = `
  const put = (n, ...lines) =>
    m(n).character.inventory.push(...lines.map((e) => ({ quantity: 1, location: 'stowed', ...e })));
  save.rations = 0;
  save.loot = [{ count: 3, sides: 6 }, { count: 1, sides: 10 }];
  save.components = { 'beast-hide': 2, ironwood: 1 };
  save.scrap = { metal: 0.25 };
  put('Marsan', { id: 'mirror-hand' }, { id: 'torch', quantity: 6 },
    { id: 'scroll', spell: 'query-the-skull', casterLevel: 3 });
  put('Gretar',
    { id: 'scroll', spell: 'the-coruscating-coffin', casterLevel: 5 },
    { id: 'wand', spells: ['query-the-skull'], charges: 4, casterLevel: 5 },
    { id: 'sword-long', quality: 'mastercrafted', bonus: 1, location: 'readied' },
    { id: 'halberd', quality: 'jury-rigged', location: 'readied' },
    { id: 'rations-one-week', quantity: 2 }, { id: 'torch', quantity: 6 });`;

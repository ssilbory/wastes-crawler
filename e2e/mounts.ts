import { expect, type Locator, type Page } from '@playwright/test';
import { WORLD_KEY } from './barrow.ts';

// Shared by the specs of the party's animals: a herd to put in the save, and its cards.

/** One of every animal and a second elk: some ridden, hurt or loaded, for `beginWith`. */
export const HERD = `
  const it = (id, quantity = 1, more = {}) => ({ id, quantity, location: 'stowed', ...more });
  const mount = (n, type, name, hp, maxHp, rider, ...inventory) =>
    ({ id: 'mount-' + n, type, name, hp, maxHp, rider: rider && m(rider).id, inventory });
  save.purse = 5000;
  save.mounts = [
    mount(0, 'riding-elk', 'Riding Elk', 11, 11, 'Marsan', it('torch', 2)),
    mount(1, 'riding-aurochs', 'Riding Aurochs', 5, 10, null, it('torch', 6),
      it('sword-long', 1, { quality: 'mastercrafted', bonus: 1 }),
      it('halberd', 1, { quality: 'jury-rigged' }), it('crowbar'), it('rations-one-week', 3)),
    mount(2, 'riding-goat', 'Riding Goat', 9, 9, 'Telwin'),
    mount(3, 'war-boar', 'War Boar', 4, 24, null),
    mount(4, 'riding-elk', 'Riding Elk 2', 7, 12, null)];
  const taken = save.members.map((x) => x.row + ' ' + x.column);
  const [row, column] = [0, 1].flatMap((r) => [0, 1, 2, 3].map((c) => [r, c]))
    .find(([r, c]) => !taken.includes(r + ' ' + c));
  save.npcs = [{ id: 'npc-0', kind: 'pack', type: 'pack-bison', name: 'Pack Bison', hp: 8,
    maxHp: 13, row, column, quitting: false, owed: 0, refund: 0, inventory: [it('torch', 8)] }];`;

/** Wildera up on a companion of her own. */
export const RIDDEN_COMPANION = `
  m('Wildera').companion = { id: 'npc-9', kind: 'companion', type: 'wild-aurochs', name: 'Bramble',
    hp: 9, maxHp: 9, row: 0, column: 0, quitting: false, owed: 0, refund: 0, inventory: [],
    master: m('Wildera').id, ridden: true };`;

/** An animal's card, in the Mounts window or the stable. */
export const card = (panel: Locator, name: string) =>
  panel.getByRole('group', { name, exact: true });
export const loadButton = (panel: Locator, name: string) =>
  card(panel, name).getByRole('button', { name: /^Load/ });
export const riderButton = (panel: Locator, name: string) =>
  card(panel, name).getByRole('button', { name: /^Rider:/ });
/** A rider in the open list. */
export const choice = (panel: Locator, name: string, who: string) =>
  panel
    .getByRole('group', { name: `${name}'s rider`, exact: true })
    .getByRole('button', { name: new RegExp(`^${who}`) });

export async function pickRider(panel: Locator, name: string, who: string) {
  await riderButton(panel, name).click();
  await choice(panel, name, who).click();
  await expect(riderButton(panel, name)).toContainText(who);
}

/** The saved riders: "Riding Elk: Marsan". */
export const riders = (page: Page) =>
  page.evaluate((key) => {
    const { mounts, members } = JSON.parse(localStorage.getItem(key) as string) as {
      mounts: { name: string; rider: string | null }[];
      members: { id: string; character: { name: string } }[];
    };
    const named = (id: string | null) => members.find((m) => m.id === id)?.character.name;
    return mounts.map((m) => `${m.name}: ${named(m.rider) ?? 'none'}`);
  }, WORLD_KEY);

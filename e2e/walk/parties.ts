import { expect, type Page } from '@playwright/test';
import starters from '../../data/content/starter-party.json' with { type: 'json' };
import { edit } from '../barrow.ts';

export type PartyId = 'quick' | 'custom';

const FILES = ['snag', 'grukk', 'lirael', 'fizzwick'];
/** The custom party's places. */
const PLACES: [string, string][] = [
  ['Front row, slot 1', 'Snag'],
  ['Front row, slot 2', 'Gretar'],
  ['Front row, slot 3', 'Grukk'],
  ['Rear row, slot 1', 'Lirael'],
  ['Rear row, slot 2', 'Fizzwick'],
];

/** Everyone on the strip, and the caster who levels up. */
export const PARTIES: Record<PartyId, { members: string[]; caster: string }> = {
  quick: {
    members: ['Gretar', 'Marsan', 'Wildera', 'Talus', 'Telwin', 'Lashana'],
    caster: 'Telwin',
  },
  custom: { members: ['Snag', 'Gretar', 'Grukk', 'Lirael', 'Fizzwick'], caster: 'Fizzwick' },
};

/** A caster with scrolls, a Centaur, a mounted rider, a pack beast and a hireling. */
const MIX = `
  const m = (n) => save.members.find((x) => x.character.name === n);
  const it = (id, quantity = 1, more = {}) => ({ id, quantity, location: 'stowed', ...more });
  m('Fizzwick').character.inventory.push(
    it('scroll', 1, { spell: 'query-the-skull', casterLevel: 3 }),
    it('scroll', 1, { spell: 'the-coruscating-coffin', casterLevel: 5, location: 'readied' }));
  m('Lirael').character.inventory.push(it('torch', 6), it('rations-one-week', 2));
  save.mounts = [
    { id: 'mount-0', type: 'riding-elk', name: 'Riding Elk', hp: 6, maxHp: 11,
      rider: m('Lirael').id, inventory: [it('torch', 2)] }];
  const npc = (id, kind, type, name, hp, column, inventory) => ({ id, kind, type, name, hp,
    maxHp: hp, row: 1, column, quitting: false, owed: 0, refund: 0, inventory });
  save.npcs = [
    npc('npc-0', 'pack', 'pack-bison', 'Pack Bison', 13, 2, [it('torch', 8), it('crowbar')]),
    npc('npc-1', 'hireling', 'porter', 'Aldo', 4, 3, [])];`;

/** Fills in the start screen with a party and a fixed seed. */
export async function setUp(page: Page, party: PartyId): Promise<void> {
  if (party === 'quick') {
    await page.goto('/#/world');
    await page.getByRole('button', { name: 'Use the starter party' }).click();
  } else {
    await page.goto('/#/arena');
    const centaur = starters.find((s) => s.character.name === 'Gretar')?.character;
    const roster = page.getByRole('region', { name: 'Roster' }).getByRole('listitem');
    const files = page.getByLabel('Import character files');
    await files.setInputFiles(FILES.map((n) => `tools/sim/parties/starter/${n}.json`));
    await expect(roster).toHaveCount(FILES.length);
    await files.setInputFiles({
      name: 'gretar.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(centaur)),
    });
    await expect(roster).toHaveCount(FILES.length + 1);
    await page.goto('/#/world');
    await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
    for (const [slot, name] of PLACES)
      await page.getByRole('combobox', { name: slot }).selectOption({ label: name });
  }
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill(`f8a-${party}`);
}

/** The land about Rubblegate known, a purse, and what the custom party can't choose at the start. */
export const equip = (page: Page, party: PartyId) =>
  edit(
    page,
    `for (let col = 0; col < 14; col++)
       for (let row = 6; row < 13; row++) save.visited.push(col + ',' + row);
     save.purse = 1800;
     ${party === 'custom' ? MIX : ''}`,
  );

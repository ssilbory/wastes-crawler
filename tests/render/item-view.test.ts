import { describe, expect, it } from 'vitest';
import { ItemIconSchema } from '../../src/data/schemas/index.ts';
import { catalog, type InventoryEntry } from '../../src/game/character/items.ts';
import {
  componentIcon,
  entryIcon,
  itemIcon,
  itemMark,
  shownOrder,
} from '../../src/render/item-view.ts';
import { data } from '../game/world/helpers.ts';

const line = (id: string, extra: Partial<InventoryEntry> = {}): InventoryEntry => ({
  id,
  quantity: 1,
  location: 'stowed',
  ...extra,
});
const spell = 'query-the-skull';

describe('item icons', () => {
  it('has a picture for every item in the data, never the stand-in for an unknown one', () => {
    const items = catalog(data);
    expect(items.length).toBeGreaterThan(90);
    for (const { id } of items) expect(ItemIconSchema.options, id).toContain(itemIcon(data, id));
    const sacks = items.filter((i) => itemIcon(data, i.id) === 'sack').map((i) => i.id);
    const { icons } = data.content.equipmentRules;
    expect(sacks).toEqual(sacks.filter((id) => icons[id] === 'sack'));
  });

  it('takes the shape from the item: weapon in hand, armor worn, potion, scroll or device', () => {
    const { held, garb } = data.content.equipmentRules;
    expect(itemIcon(data, 'dagger')).toBe(held.dagger);
    expect(itemIcon(data, 'war-shirt')).toBe(garb['war-shirt']);
    expect(itemIcon(data, 'healing-draught')).toBe('potion');
    expect(itemIcon(data, 'scroll')).toBe('scroll');
    const kinds = { wand: 'wand', staff: 'spellstaff', rod: 'rod' };
    for (const d of data.content.devices.devices)
      expect(itemIcon(data, d.id)).toBe(kinds[d.device.kind]);
    expect(itemIcon(data, 'lost-thing')).toBe('sack');
    expect(entryIcon(data, line('pieced-armor', { barding: true }))).toBe('barding');
    expect(entryIcon(data, line('dagger'))).toBe(held.dagger);
  });

  it('has a picture of its own for every type of component', () => {
    const types = [...new Set(data.content.components.map((c) => c.type))];
    expect(new Set(types.map(componentIcon)).size).toBe(types.length);
  });

  it('marks quality and magic', () => {
    const plain = { quality: null, magic: false };
    expect(itemMark(data, line('dagger'))).toEqual(plain);
    expect(itemMark(data, line('lost-thing'))).toEqual(plain);
    expect(itemMark(data, line('dagger', { quality: 'mastercrafted' }))).toEqual({
      quality: 'mastercrafted',
      magic: false,
    });
    expect(itemMark(data, line('dagger', { quality: 'jury-rigged', bonus: 1 }))).toEqual({
      quality: 'jury-rigged',
      magic: true,
    });
    expect(itemMark(data, line('dagger', { ability: 'keen' })).magic).toBe(true);
    for (const id of ['healing-draught', 'scroll', 'wand'])
      expect(itemMark(data, line(id)).magic, id).toBe(true);
  });
});

describe('the order lines are shown in', () => {
  it('groups weapons, magic, supplies and the rest, each in the pack’s order', () => {
    const pack = [
      line('crowbar'),
      line('torch', { quantity: 3 }),
      line('scroll', { spell, casterLevel: 1 }),
      line('spear-light'),
      line('dagger', { location: 'readied' }),
      line('arrows-20'),
      line('healing-draught'),
      line('dagger', { bonus: 1 }),
      line('war-shirt', { bonus: 1 }),
      line('mirror-hand'),
    ];
    const before = structuredClone(pack);
    expect(shownOrder(data, pack, 'stowed').map((i) => [i, pack[i]?.id])).toEqual([
      [3, 'spear-light'],
      [7, 'dagger'],
      [2, 'scroll'],
      [6, 'healing-draught'],
      [8, 'war-shirt'],
      [1, 'torch'],
      [5, 'arrows-20'],
      [0, 'crowbar'],
      [9, 'mirror-hand'],
    ]);
    expect(shownOrder(data, pack, 'readied')).toEqual([4]);
    expect(shownOrder(data, pack, 'worn')).toEqual([]);
    expect(pack).toEqual(before);
  });

  it('leaves what is worn in the pack’s order', () => {
    const worn = [line('war-shirt'), line('large-shield'), line('war-robe', { bonus: 1 })];
    const pack = worn.map((e) => ({ ...e, location: 'worn' as const }));
    expect(shownOrder(data, pack, 'worn')).toEqual([0, 1, 2]);
  });
});

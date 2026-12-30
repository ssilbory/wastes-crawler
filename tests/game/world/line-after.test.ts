import { describe, expect, it } from 'vitest';
import { lineAfter } from '../../../src/game/character/stacks.ts';
import { dropGear } from '../../../src/game/world/inventory.ts';
import { rngFromState } from '../../../src/rules/rng.ts';
import { below } from '../dungeon/helpers.ts';
import { data, member } from './helpers.ts';

describe('finding a line again after a change', () => {
  const stowed = (id: string, quantity = 1) => ({ id, quantity, location: 'stowed' as const });
  const pack = [stowed('torch'), stowed('crowbar', 3), stowed('mirror-hand'), stowed('sack')];
  const order = [0, 1, 2, 3];
  const part = { all: false };

  it('follows what is left of it when the turn burns a torch line ahead of it', () => {
    const w = below();
    for (const m of w.members) m.character = { ...m.character, inventory: [] };
    const snag = member(w, 'Snag');
    snag.character = { ...snag.character, inventory: pack };
    Object.assign(w.light, { lit: 'torch', torch: 4, kitTorches: 0 });
    // The first roll spends the light.
    w.rng = rngFromState([1, 2, 3, 4]);
    expect(dropGear(w, data, snag.id, 1, 1)).toEqual({ ok: true });
    const after = snag.character.inventory;
    expect(after.map((e) => [e.id, e.quantity])).toEqual([
      ['crowbar', 2],
      ['mirror-hand', 1],
      ['sack', 1],
    ]);
    expect(lineAfter(pack, after, order, 1, part)).toEqual({ index: 0, same: true });
  });

  it('goes on to the next line shown, else the one before, once the line itself is gone', () => {
    const without = (...ids: string[]) => pack.filter((e) => !ids.includes(e.id));
    const gone = { all: true };
    expect(lineAfter(pack, without('crowbar'), order, 1, gone)).toEqual({ index: 1, same: false });
    expect(lineAfter(pack, without('crowbar', 'torch'), order, 1, gone)?.index).toBe(0);
    expect(lineAfter(pack, without('sack'), order, 3, gone)?.index).toBe(2);
    // Past a neighbor the turn used up as well.
    expect(lineAfter(pack, without('crowbar', 'mirror-hand'), order, 1, gone)?.index).toBe(1);
    // By the order shown, not the pack's.
    expect(lineAfter(pack, without('crowbar'), [3, 1, 0, 2], 1, gone)?.index).toBe(0);
    // The last of a stack burned in the turn itself.
    expect(lineAfter(pack, without('torch'), order, 0, part)).toEqual({ index: 0, same: false });
    expect(lineAfter([stowed('sack')], [], [0], 0, gone)).toBeNull();
  });

  it('finds a moved line in its new place, and keeps two alike apart', () => {
    const readied = { ...stowed('crowbar', 3), location: 'readied' as const };
    const moved = [stowed('torch'), stowed('mirror-hand'), stowed('sack'), readied];
    const went = { all: true, moved: 'readied' as const };
    expect(lineAfter(pack, moved, order, 1, went)).toEqual({ index: 3, same: true });
    const twins = [stowed('sack', 2), stowed('sack', 5)];
    const less = [stowed('sack', 2), stowed('sack', 4)];
    expect(lineAfter(twins, less, [0, 1], 1, part)).toEqual({ index: 1, same: true });
  });
});

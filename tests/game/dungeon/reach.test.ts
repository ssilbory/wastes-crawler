import { describe, expect, it } from 'vitest';
import type { Dungeon } from '../../../src/data/schemas/index.ts';
import type { GameData } from '../../../src/game/character/context.ts';
import { reachHere } from '../../../src/game/dungeon/reach.ts';
import type { World } from '../../../src/game/world/types.ts';
import { data } from '../world/helpers.ts';
import { below, place, state } from './helpers.ts';

const barrow = data.content.dungeons.find((d) => d.id === 'old-barrow') as Dungeon;

/** The barrow with its lower level drawn anew: the stairs up at 0,0, and three pockets in the rock. */
function pockets(patch: (d: Dungeon) => void = () => {}): GameData {
  const d = structuredClone(barrow);
  const [upper, lower] = d.levels as [Dungeon['levels'][number], Dungeon['levels'][number]];
  lower.map = ['+-+-+-+-+-+-+', '|<| | | | | |', '+-+-+-+-+-+-+'];
  for (const l of [upper, lower])
    Object.assign(l, { links: l.links.filter((k) => !('level' in k.to)), specials: [] });
  patch(d);
  return { ...data, content: { ...data.content, dungeons: [d] } };
}

const at = (x: number): World => place(below(), 'barrow-lower', x, 0, 'e');
const reached = (w: World, d: GameData) => [...reachHere(w, d)].sort();
const land = (x: number) => ({ level: 'barrow-lower', at: { x, y: 0 }, facing: 'e' as const });

describe('the squares of the party’s level that aren’t solid rock', () => {
  it('counts the stairs and the party’s own square', () => {
    expect(reached(at(0), pockets())).toEqual(['0,0']);
    expect(reached(at(3), pockets())).toEqual(['0,0', '3,0']);
  });

  it('counts where the entry, other levels’ links, and teleporters set the party down', () => {
    const d = pockets((x) => {
      const upper = x.levels[0] as Dungeon['levels'][number];
      x.entry = land(1);
      upper.links.push({ at: { x: 9, y: 0 }, to: land(2) });
      upper.specials.push({ kind: 'teleporter', at: { x: 7, y: 7 }, to: land(4) });
      upper.specials.push({ kind: 'spinner', at: { x: 6, y: 7 } });
    });
    expect(reached(at(0), d)).toEqual(['0,0', '1,0', '2,0', '4,0']);
    // Landings on the level below open nothing on this one.
    expect(reachHere(below(), d).size).toBe(57);
  });

  it('counts both sides of every wall dug through on this level', () => {
    const w = at(0);
    state(w).dug = { 'barrow-lower': ['1,0,w', '2,0,w'], 'barrow-upper': ['5,0,w'] };
    expect(reached(w, pockets())).toEqual(['0,0', '1,0', '2,0']);
  });
});

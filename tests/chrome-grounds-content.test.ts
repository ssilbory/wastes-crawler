import { describe, expect, it } from 'vitest';
import { loadCwnSrd, loadFightGrounds, loadLadder, loadWastes } from '../src/data/cwn.ts';
import { groundProblems } from '../src/data/grounds-check.ts';
import type { FightGrounds } from '../src/data/schemas/cwn/index.ts';

const g = loadFightGrounds();
const w = loadWastes();
const check = (x: FightGrounds) => groundProblems(x, loadCwnSrd(), w, loadLadder());
const rooms = (x: FightGrounds['grounds'][number], side: 'party' | 'enemy', cover: string) =>
  x[side].reduce((n, s) => n + (g.pieces[s.piece].cover === cover ? g.pieces[s.piece].room : 0), 0);

describe('the shipped fight grounds', () => {
  it('hold together, with several for each place', () => {
    expect(check(g)).toEqual([]);
    for (const place of ['street', 'wastes', 'tunnel'])
      expect(g.grounds.filter((x) => x.place === place).length).toBeGreaterThan(2);
  });

  it('give the two sides as much cover of each kind over a place’s grounds', () => {
    for (const place of ['street', 'wastes', 'tunnel'])
      for (const cover of ['light', 'heavy']) {
        const all = (side: 'party' | 'enemy') =>
          g.grounds.filter((x) => x.place === place).reduce((n, x) => n + rooms(x, side, cover), 0);
        expect(all('party')).toBe(all('enemy'));
      }
  });
});

describe('the grounds check', () => {
  it('flags maps with no place, ids used twice, and sides with too little cover or too much', () => {
    const [first] = g.grounds;
    if (!first) throw new Error('no grounds');
    const maps = Object.fromEntries(Object.entries(g.maps).filter(([id]) => id !== 'city-edge'));
    const wall = { band: 'close' as const, piece: 'wall' as const };
    const bad: FightGrounds = {
      ...g,
      maps: { ...maps, atlantis: 'street' },
      grounds: [
        first,
        { ...first, party: [wall, wall, wall], enemy: [{ ...wall, piece: 'tires' }] },
      ],
    };
    expect(check(bad)).toEqual([
      'maps: unknown map atlantis',
      'maps: city-edge has no place',
      'grounds: none for the wastes',
      'grounds: none for the tunnel',
      `grounds/${first.id}: the id is taken`,
      `grounds/${first.id}: no light cover for the party`,
      `grounds/${first.id}: heavy cover for 6 of the party`,
      `grounds/${first.id}: no heavy cover for the enemy`,
    ]);
  });

  it('flags a foe or a rung with no cover who isn’t in the game, by its own kind', () => {
    const openFoes = {
      npcs: ['gang-member', 'vr-trooper'],
      creatures: ['vr-trooper', 'gang-member'],
      rungs: ['razor', 'orc-warboss', 'nobody'],
    };
    expect(check({ ...g, openFoes })).toEqual([
      'openFoes/npcs: unknown vr-trooper',
      'openFoes/creatures: unknown gang-member',
      'openFoes/rungs: unknown nobody',
    ]);
  });
});

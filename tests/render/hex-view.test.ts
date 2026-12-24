import { describe, expect, it } from 'vitest';
import { regionMap } from '../../src/game/world/region.ts';
import {
  hexCells,
  hexCenter,
  hexPoints,
  landSignature,
  mapPixels,
  partyArt,
  placeIcons,
} from '../../src/render/hex-view.ts';
import { data, world } from '../game/world/helpers.ts';

describe('hex map view', () => {
  const map = regionMap(data, 'borderlands');

  it('lays out flat-topped hexes with odd columns shifted down', () => {
    expect(hexCenter({ col: 0, row: 0 }, 10)).toEqual({ x: 10, y: 5 * Math.sqrt(3) });
    expect(hexCenter({ col: 1, row: 0 }, 10).y).toBeCloseTo(10 * Math.sqrt(3));
    expect(hexPoints({ col: 0, row: 0 }, 10).split(' ')[0]).toBe('20.0,8.7');
    expect(mapPixels(map, 10)).toEqual({ width: 365, height: 321 });
  });

  it('shows known terrain, sites, roads, the party, and the route under fog', () => {
    const w = world();
    w.destination = { col: 4, row: 8 };
    const cells = hexCells(map, w, [{ col: 4, row: 8 }], 10);
    expect(cells).toHaveLength(24 * 18);
    const at = (key: string) => cells.find((c) => c.key === key);
    expect(at('3,8')).toMatchObject({
      terrain: 'plains',
      label: 'Rubblegate (3,8)',
      site: 'Rubblegate',
      party: true,
      visited: true,
      road: true,
    });
    expect(at('4,8')).toMatchObject({ destination: true, route: true, visited: false });
    expect(at('3,7')).toMatchObject({ label: 'Plains (3,7)', road: false, site: null });
    expect(at('20,8')).toMatchObject({
      terrain: null,
      label: 'Unexplored (20,8)',
      site: null,
      road: false,
    });
    w.destination = null;
    expect(hexCells(map, w, [], 10).some((c) => c.destination)).toBe(false);
  });

  it('signs the land, unchanged by the party, its route, or the hour', () => {
    const w = world();
    const land = landSignature(hexCells(map, w, [], 10));
    expect(land).toContain('3,8:plainsvr:Rubblegate');
    w.destination = { col: 4, row: 8 };
    w.quarter = 2;
    expect(landSignature(hexCells(map, w, [{ col: 4, row: 8 }], 10))).toBe(land);
    const hidden = { col: 4, row: 8, name: 'Lost stairs' };
    expect(landSignature(hexCells(map, w, [], 10, [], [hidden]))).not.toBe(land);
    expect(landSignature(hexCells(map, w, [], 10, [], [], [hidden]))).not.toBe(land);
    // Setting foot on a hex changes it: it is now visited, and its neighbours known.
    w.visited.add('4,8');
    expect(landSignature(hexCells(map, w, [], 10))).not.toBe(land);
  });

  it('marks dungeon entrances once the hex is known', () => {
    const w = world();
    const ways = [
      { col: 3, row: 7, name: 'The Old Barrow' },
      { col: 20, row: 8, name: 'Hidden' },
    ];
    const cells = hexCells(map, w, [], 10, [], ways);
    expect(cells.find((c) => c.key === '3,7')?.dungeon).toBe('The Old Barrow');
    expect(cells.find((c) => c.key === '20,8')?.dungeon).toBeNull();
    expect(cells.find((c) => c.key === '3,8')?.dungeon).toBeNull();
  });

  it('keeps a rumor, quest, landmark and traveler together on a route hex', () => {
    const w = world();
    const at = { col: 5, row: 10 };
    w.position = at;
    w.visited.add('5,10');
    const c = hexCells(
      map,
      w,
      [at],
      18,
      [{ ...at, name: 'Bones' }],
      [{ ...at, name: 'Barrow', heard: true }],
    ).find((x) => x.party);
    if (!c) throw new Error('Missing party');
    expect(c).toMatchObject({
      dungeon: 'Barrow',
      questName: 'Bones',
      route: true,
      rumor: true,
      party: true,
    });
    const icons = placeIcons(c);
    expect(icons.map((i) => i.kind)).toEqual(['dungeon', 'party']);
    expect(icons[0]?.dx).toBeLessThan(0);
    expect(icons[1]?.dx).toBeGreaterThan(0);
    expect(icons.every((i) => i.dy < 0)).toBe(true);
    expect(placeIcons({ ...c, dungeon: null, quest: false })[0]).toMatchObject({
      dx: 0,
      dy: icons[0]?.dy,
    });
    expect(placeIcons({ ...c, party: false, quest: false, rumor: false })[0]?.dy).toBeGreaterThan(
      0,
    );
  });

  it('draws the party by how it travels, only on its own hex', () => {
    const w = world();
    const cells = (form?: 'rider' | 'coach') =>
      hexCells(map, w, [], 18, [], [], [], [], [], [], form);
    const art = (form?: 'rider' | 'coach') =>
      cells(form).flatMap((c) =>
        placeIcons(c)
          .filter((i) => i.kind === 'party')
          .map((i) => [i.art, i.name]),
      );
    expect(art()).toEqual([['party', 'Party']]);
    expect(art('rider')).toEqual([['rider', 'Party']]);
    expect(art('coach')).toEqual([['coach', 'Party']]);
    expect(cells('coach').filter((c) => c.form)).toHaveLength(1);
    expect(partyArt()).toBe('party');
  });

  it('marks found lairs not yet cleared', () => {
    const cells = hexCells(
      map,
      world(),
      [],
      10,
      [],
      [],
      [],
      [],
      [{ col: 4, row: 8, name: 'A lair' }],
    );
    expect(cells.find((c) => c.key === '4,8')?.lair).toBe('A lair');
    expect(cells.find((c) => c.key === '3,8')?.lair).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { MarkerFigureSchema } from '../../src/data/schemas/index.ts';
import { regionMap } from '../../src/game/world/region.ts';
import {
  badgeAside,
  hexCells,
  hexCenter,
  hexPoints,
  landSignature,
  mapPixels,
  partyArt,
  placeIcons,
  townsAsShown,
  type HexCell,
} from '../../src/render/hex-view.ts';
import { ICONS, widthOf } from '../../src/render/pixel/bitmaps.ts';
import { UNIT } from '../../src/render/pixel/hexgrid.ts';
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

  describe('a town with the party in it', () => {
    const size = 18;
    const town = (change: Partial<HexCell>) => {
      const cells = hexCells(map, world(), [], size, [], [], [], [], [], [], change.form);
      return { ...cells.find((c) => c.site === 'Rubblegate'), ...change } as HexCell;
    };
    /** How far left and right of the hex's middle an icon's pixels reach, in map units. */
    const span = (c: HexCell, kind: 'town' | 'party') => {
      const i = placeIcons(c).find((v) => v.kind === kind);
      if (!i) throw new Error(`No ${kind}`);
      const half = widthOf(ICONS[i.art]) + UNIT;
      return [i.dx * size - half, i.dx * size + half] as const;
    };
    const forms = ['foot', 'coach', ...MarkerFigureSchema.options] as const;

    it.each(forms)('steps left, clear of a party going by %s', (form) => {
      for (const atEdge of [true, false]) {
        const c = town({ form, atEdge });
        expect(span(c, 'town')[1]).toBeLessThanOrEqual(span(c, 'party')[0] + UNIT);
        expect(placeIcons(c)[0]?.dx).toBeLessThan(0);
        // West-up, half the last row's hexes end this far from their middle, at the map's edge.
        const edge = (size * Math.sqrt(3)) / 2;
        if (atEdge) expect(span(c, 'town')[0]).toBeGreaterThanOrEqual(-edge - UNIT);
      }
      expect(placeIcons(town({ form })).at(-1)?.dy).toBeGreaterThan(0.2);
    });

    it('takes its badges along, and goes back when the party has left', () => {
      const here = town({ quest: true, rumor: true });
      expect(badgeAside(here)).toBe(placeIcons(here)[0]?.dx);
      const gone = town({ party: false });
      expect(placeIcons(gone)).toMatchObject([{ kind: 'town', dx: 0 }]);
      expect(badgeAside(gone)).toBe(0);
      expect(badgeAside({ ...here, site: null, dungeon: 'Barrow' })).toBe(0);
    });

    it('stays aside while the marker sets off', () => {
      const [stood, left] = [town({ form: 'elk' }), town({ party: false, form: undefined })];
      const shown = (c: HexCell, from: { col: number; row: number }) =>
        townsAsShown([c], false, { path: [from], form: 'elk' })[0] as HexCell;
      expect(placeIcons(shown(left, left))).toEqual(placeIcons(stood).slice(0, 1));
      expect(shown(left, { col: 4, row: 8 })).not.toHaveProperty('leaving');
      expect(shown(stood, stood)).not.toHaveProperty('leaving');
    });

    it('is at the screen’s left edge in the first column, or the last row when west is up', () => {
      const edges = (westUp: boolean) =>
        townsAsShown([town({ col: 0, row: 3 }), town({ col: 5, row: 17 })], westUp).map(
          (c) => c.atEdge,
        );
      expect(edges(false)).toEqual([true, false]);
      expect(edges(true)).toEqual([false, true]);
      const open = town({ site: null });
      expect(townsAsShown([open], true)).toEqual([open]);
      expect(townsAsShown([], true)).toEqual([]);
    });
  });

  it('draws the party by how it travels, only on its own hex', () => {
    const w = world();
    const cells = (form?: 'elk' | 'coach') =>
      hexCells(map, w, [], 18, [], [], [], [], [], [], form);
    const art = (form?: 'elk' | 'coach') =>
      cells(form).flatMap((c) =>
        placeIcons(c)
          .filter((i) => i.kind === 'party')
          .map((i) => [i.art, i.name]),
      );
    expect(art()).toEqual([['party', 'Party']]);
    expect(art('elk')).toEqual([['elk', 'Party']]);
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

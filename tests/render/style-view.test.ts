import { describe, expect, it } from 'vitest';
import { parseLevelMap, type LevelMap } from '../../src/data/dungeon-map.ts';
import type { DungeonState, DungeonViewStyle } from '../../src/data/schemas/index.ts';
import { generateRuin, ruinDungeonId } from '../../src/game/dungeon/generate.ts';
import { dungeonOf, levelOf } from '../../src/game/dungeon/levels.ts';
import { edgeKey } from '../../src/game/dungeon/secrets.ts';
import type { World } from '../../src/game/world/types.ts';
import { FACINGS, type Cell, type Facing } from '../../src/rules/grid.ts';
import { inQuad, type Quad } from '../../src/render/dungeon-quad.ts';
import { dungeonView, viewPanels, type Panel } from '../../src/render/dungeon-view.ts';
import { lampsOf } from '../../src/render/dungeon-lamps.ts';
import { drawSurface, newFrame } from '../../src/render/pixel/frame.ts';
import { emptyMask } from '../../src/render/pixel/mask.ts';
import { MAT, type Mat } from '../../src/render/pixel/palette.ts';
import { renderScene } from '../../src/render/pixel/scene.ts';
import type { Rasterize } from '../../src/render/pixel/sprites.ts';
import { turned } from '../../src/render/style-flat-art.ts';
import { grainTurn, stylePanel, stylePanels, styledView } from '../../src/render/style-view.ts';
import { data, world } from '../game/world/helpers.ts';

const STYLES: DungeonViewStyle[] = ['crypt', 'keep', 'waterworks', 'mine', 'library', 'shrine'];
/** A material each look's entry shows. */
const SIGNS: Record<DungeonViewStyle, Mat> = {
  crypt: MAT.chalk,
  keep: MAT.wood,
  waterworks: MAT.water,
  mine: MAT.dirt,
  library: MAT.blood,
  shrine: MAT.flame,
};
const RESTYLED = new Set<Panel['kind']>(['wall', 'door', 'floor', 'ceiling']);
const raster: Rasterize = (s) => emptyMask(s.box.x, s.box.y, s.box.w, s.box.h);
const UNIT: Quad = [
  [0, 0],
  [64, 0],
  [64, 64],
  [0, 64],
];

function at(dungeon: string, facing: Facing, cell?: { x: number; y: number }, level?: string) {
  const d = dungeonOf(data, dungeon);
  const w = world();
  w.dungeon = {
    dungeon,
    level: level ?? d.entry.level,
    at: cell ?? d.entry.at,
    facing,
    seen: {},
    turn: 0,
    steps: 0,
    found: {},
    dug: {},
    glimpsed: {},
    traps: {},
    read: {},
    sight: null,
    sensed: {},
    located: {},
    stairs: {},
  } satisfies DungeonState;
  w.light.lit = 'torch';
  w.light.torch = 6;
  return w;
}

const firstOf = (style: DungeonViewStyle) =>
  data.content.dungeons.find((d) => d.view?.style === style)?.id as string;

const pixels = (panels: Panel[]) => renderScene(panels, [], raster).mat;

describe('styled dungeons (src/render/style-view.ts)', () => {
  it.each(STYLES)('draws a %s through all four facings in both graphics modes', (style) => {
    for (const facing of FACINGS) {
      const w = at(firstOf(style), facing);
      const plain = dungeonView(w, data);
      const styled = styledView(w, data);
      expect(styled).toHaveLength(plain.length);
      styled.forEach((p, i) => {
        const was = plain[i] as Panel;
        if (!RESTYLED.has(p.kind) || !p.quad) return expect(p).toEqual(was);
        // Smooth shapes: its own fill and detail; a door keeps its leaf.
        expect(p.surface).toBe(`${style}-${p.kind}`);
        expect(p.fill).not.toBe(was.fill);
        expect(p.detail).not.toEqual(was.detail);
        expect([p.frame, p.leaf]).toEqual([was.frame, was.leaf]);
        if (p.accent) expect(p.accentColor).toMatch(/^#/);
      });
      const floors = styled.filter((p) => p.kind === 'floor');
      for (const f of floors)
        expect([0, 1].map((g) => (FACINGS.indexOf(facing) + g) % 4)).toContain(f.surfaceTurn);
      // Pixels: the look's own materials, not the plain view's.
      const mats = pixels(styled);
      expect(mats).toContain(SIGNS[style]);
      expect(mats).not.toEqual(pixels(plain));
    }
  });

  it.each(STYLES)('keeps %s wall details at the same end through a right turn', (style) => {
    const east = (facing: Facing) =>
      dungeonView(at('old-barrow', facing, { x: 1, y: 4 }), data).find(
        (p) => p.seed === '1,4:e',
      ) as Panel;
    const side = east('n');
    const front = east('e');
    expect(side.key).toContain('right-');
    expect(front.key).toContain('front-');
    // Compare the two projections at equal size, with the near edge first on the right.
    const right = stylePanel(style, { ...side, quad: [UNIT[1], UNIT[0], UNIT[3], UNIT[2]] }, 0);
    const ahead = stylePanel(style, { ...front, quad: UNIT }, 1);
    expect(right.detail).toEqual(ahead.detail);
    expect(right.trim).toEqual(ahead.trim);
    expect(right.accent).toEqual(ahead.accent);
    const [a, b] = [newFrame(64, 64), newFrame(64, 64)];
    drawSurface(a, right);
    drawSurface(b, ahead);
    expect(a.mat).toEqual(b.mat);
    expect(a.depth[0]).toBeGreaterThan(a.depth[63] as number);
  });

  it('keeps the first turn and its unlit bones fixed to the Barrow room', () => {
    const w = at('old-barrow', 'w', { x: 1, y: 2 });
    const plain = dungeonView(w, data);
    const west = styledView(w, data);
    const pile = (panels: Panel[]) => panels.find((p) => p.furniture?.kind === 'bones')?.furniture;
    const bones = pile(west);
    expect(bones).toMatchObject({ depth: 1, lateral: 0 });
    expect(bones?.parts.length).toBeGreaterThan(pile(plain)?.parts.length ?? 0);
    expect(lampsOf(west)).toEqual([]);
    expect(pile(stylePanels('keep', plain, 'w'))).toEqual(pile(plain));
    const s = w.dungeon as DungeonState;
    s.facing = 'e';
    expect(pile(styledView(w, data))).toBeUndefined();
    s.facing = 'w';
    expect(styledView(w, data)).toEqual(west);
    expect(pixels(styledView(w, data))).toEqual(pixels(west));
  });

  it('leaves traps, dug holes, darkness, stairs, and furniture as they were', () => {
    const parsed = parseLevelMap(['+-+-+-+', '|< T .|', '+ + + +', '|. . >|', '+-+-+-+']);
    if (!parsed.ok) throw new Error('no map');
    const map = parsed.map;
    const panels = viewPanels(
      map,
      { x: 1, y: 1 },
      'n',
      (c, side) => (c.x === 2 && side === 'e' ? 'dug' : map.edge(c, side)),
      () => ({ effect: 'damage', disarmed: false }),
      (c) => (c.x === 2 && c.y === 0 ? 'rubble' : null),
      (c) => c.x === 0 && c.y === 0,
    );
    const kinds = new Set(panels.map((p) => p.kind));
    for (const k of ['trap', 'dug', 'darkness', 'up', 'down', 'furniture'] as const)
      expect(kinds).toContain(k);
    for (const style of STYLES) {
      const styled = stylePanels(style, panels, 'n');
      styled.forEach((p, i) => {
        if (!RESTYLED.has(p.kind)) expect(p).toBe(panels[i]);
      });
      expect(styled.filter((p) => p.surface?.startsWith(style))).not.toHaveLength(0);
    }
  });

  it.each(['n', 's'] as const)('keeps both approaches legible facing %s', (facing) => {
    const parsed = parseLevelMap([
      '+-+-+-+',
      '|. . .|',
      '+ + + +',
      '|< T >|',
      '+ + + +',
      '|. . .|',
      '+-+-+-+',
    ]);
    if (!parsed.ok) throw new Error('no map');
    const panels = viewPanels(
      parsed.map,
      { x: 1, y: facing === 'n' ? 2 : 0 },
      facing,
      (c, side) => (c.y === 1 && side === facing ? 'door' : parsed.map.edge(c, side)),
      () => ({ effect: 'damage', disarmed: false }),
      () => null,
      () => false,
      (c) => (c.x === 0 && c.y === 1 ? { kind: 'item', title: 'Quest item', figures: [] } : null),
    );
    for (const kind of ['trap', 'up', 'down', 'door', 'occupant'])
      expect(panels.some((p) => p.kind === kind)).toBe(true);
    for (const style of STYLES) {
      const styled = stylePanels(style, panels, facing);
      expect(lampsOf(styled)).toEqual([]);
      panels.forEach((p, i) => {
        if (!RESTYLED.has(p.kind)) expect(styled[i]).toBe(p);
        if (p.kind === 'door') {
          expect(styled[i]?.leaf).toBe(p.leaf);
          expect(styled[i]?.frame).toBe(p.frame);
          expect(styled[i]?.trim).toBeUndefined();
        }
      });
    }
  });

  it.each(STYLES)('gives each wall of a %s square its own stones', (style) => {
    const wall = (seed: string): Panel => ({
      ...(dungeonView(at(firstOf(style), 'n'), data).find((p) => p.kind === 'wall') as Panel),
      quad: UNIT,
      seed,
    });
    const [n, e] = [stylePanel(style, wall('3,4:n'), 0), stylePanel(style, wall('3,4:e'), 0)];
    expect([n.detail, n.accent, n.trim]).not.toEqual([e.detail, e.accent, e.trim]);
    const [a, b] = [newFrame(64, 64), newFrame(64, 64)];
    drawSurface(a, n);
    drawSurface(b, e);
    expect([...a.level]).not.toEqual([...b.level]);
  });

  it('keeps the pixel and smooth floors on the same world axis as the party turns', () => {
    const floor = dungeonView(at('mire-vats', 'n'), data).find((p) => p.kind === 'floor') as Panel;
    for (const turn of [0, 1, 2, 3]) {
      const styled = stylePanel('waterworks', { ...floor, quad: UNIT }, turn);
      const frame = newFrame(64, 64);
      drawSurface(frame, styled);
      const matAt = (u: number, v: number) => {
        const [x, y] = inQuad(turned(UNIT, turn), u, v);
        return frame.mat[Math.floor(y) * 64 + Math.floor(x)];
      };
      // The channel down the middle, between curbs.
      expect([matAt(0.5, 0.2), matAt(0.5, 0.8)]).toEqual([MAT.water, MAT.water]);
      expect(matAt(0.39, 0.5)).toBe(MAT.stone);
      expect(styled.accent).toContain('M');
    }
  });

  it('runs a floor along an east-west corridor and leaves rooms and north-south ways be', () => {
    const parsed = parseLevelMap([
      '+-+-+-+-+',
      '|   d   |',
      '+-+ +-+-+',
      '| | |   |',
      '+ +-+ +-+',
      '|     s |',
      '+-+-+-+-+',
    ]);
    if (!parsed.ok) throw new Error(parsed.errors.join('; '));
    const map: LevelMap = parsed.map;
    const edge = map.edge;
    expect(grainTurn(edge, '0,0')).toBe(1);
    // Doors count as open: a corridor through a door still runs east and west.
    expect(grainTurn(edge, '2,0')).toBe(1);
    expect(grainTurn(edge, '1,1')).toBe(0);
    expect(grainTurn(edge, '1,0')).toBe(0);
    expect(grainTurn(edge, '3,1')).toBe(1);
    // A secret door is a wall until found; found, or the wall beside it dug through, it opens.
    expect(grainTurn(edge, '3,2')).toBe(0);
    const opened =
      (side: Facing, as: 'door' | 'open'): typeof edge =>
      (c, s) =>
        c.x === 3 && c.y === 2 && s === side ? as : edge(c, s);
    expect(grainTurn(opened('w', 'door'), '3,2')).toBe(1);
    expect(grainTurn(opened('e', 'open'), '3,2')).toBe(1);
  });

  it('turns a corridor’s floor by the edges the party knows, dug walls included', () => {
    const id = data.content.dungeons.find((d) => d.view?.style)?.id as string;
    const w0 = at(id, 'e');
    const s0 = w0.dungeon as DungeonState;
    const { map } = levelOf(data, id, s0.level);
    const cells = Array.from({ length: map.width * map.height }, (_, i) => ({
      x: i % map.width,
      y: Math.floor(i / map.width),
    }));
    const c = cells.find((x) => grainTurn(map.edge, `${x.x},${x.y}`) === 1) as Cell;
    const floor = (w: World) =>
      styledView(w, data).find((p) => p.kind === 'floor' && p.seed === `${c.x},${c.y}`)
        ?.surfaceTurn;
    const w = at(id, 'e', c);
    expect(floor(w)).toBe(2);
    (w.dungeon as DungeonState).dug[s0.level] = [edgeKey(c, 'n'), edgeKey(c, 's')];
    expect(floor(w)).toBe(1);
  });

  it('leaves plain dungeons, ruins, and the surface as dungeonView draws them', () => {
    expect(styledView(world(), data)).toEqual([]);
    const ruin = data.content.ruins[0];
    if (!ruin) throw new Error('no ruin');
    const level = generateRuin(ruin, 3, data.content.ruinTraps).levels[0];
    if (!level) throw new Error('no level');
    const w: World = at(ruinDungeonId(ruin, 3), 'n', { x: 0, y: 0 }, level.id);
    expect(dungeonOf(data, ruinDungeonId(ruin, 3)).view).toBeUndefined();
    expect(styledView(w, data)).toEqual(dungeonView(w, data));
  });

  it('draws figures and faces without a quad unchanged', () => {
    const occupant = { kind: 'occupant', quad: null } as unknown as Panel;
    expect(stylePanel('crypt', occupant, 0)).toBe(occupant);
  });
});

import { describe, expect, it } from 'vitest';
import type { Dungeon } from '../../../src/data/schemas/index.ts';
import type { GameData } from '../../../src/game/character/context.ts';
import { enterDungeon, takeStairs } from '../../../src/game/dungeon/explore.ts';
import { leaveCorpses } from '../../../src/game/world/necromancy.ts';
import { parseWorld, serializeWorld } from '../../../src/game/world/save.ts';
import { WORLD_MIGRATIONS } from '../../../src/game/world/save-migrations.ts';
import { locate, locatedMarks, locateTreasure } from '../../../src/game/world/skull-locate.ts';
import { locatedStairs, stairsOf } from '../../../src/game/world/skull-stairs.ts';
import { queryTheSkull } from '../../../src/game/world/skull.ts';
import type { Member, World } from '../../../src/game/world/types.ts';
import { minimapFeatures } from '../../../src/render/automap-mini.ts';
import { automap, MAP_CELL } from '../../../src/render/automap-view.ts';
import { automapWindow } from '../../../src/render/automap-window.ts';
import { below, place, state } from '../dungeon/helpers.ts';
import { data, member, world } from './helpers.ts';

/** Fizzwick as a level-3 Necromancer with Query the Skull prepared, over fresh corpses. */
function necromancer(w: World, game: GameData = data): Member {
  const m = member(w, 'Fizzwick');
  m.character = {
    ...m.character,
    classes: { current: 'full-necromancer', levels: { 'full-necromancer': 3 } },
    spells: { known: ['query-the-skull'], prepared: ['query-the-skull'] },
    arts: ['bonetalker'],
  };
  leaveCorpses(w, game, [['thug-or-militia']]);
  return m;
}

const lastNote = (w: World) => (w.log.at(-1) ?? '').replace(/^Day \d+, \w+: /, '');

const ask = (w: World, game: GameData = data) => {
  const m = necromancer(w, game);
  expect(queryTheSkull(w, game, m.id, ['stairs'])).toEqual({ ok: true });
};

const marks = (w: World) => automap(w, data)?.marks.map((m) => [m.x, m.y, m.kinds]);

// The barrow's lower level with its one stair filled in and unlinked.
const barrow = data.content.dungeons.find((d) => d.id === 'old-barrow') as Dungeon;
const [upper, lower] = barrow.levels as [Dungeon['levels'][number], Dungeon['levels'][number]];
const stairless: GameData = {
  ...data,
  content: {
    ...data.content,
    dungeons: data.content.dungeons.map((d) =>
      d === barrow
        ? {
            ...d,
            levels: [
              upper,
              {
                ...lower,
                links: [],
                map: lower.map.map((row) => row.replace('<', ' ')),
              },
            ],
          }
        : d,
    ),
  },
};

// The barrow's upper level with a hoard on its stair down.
const cached: GameData = {
  ...data,
  content: {
    ...data.content,
    dungeons: data.content.dungeons.map((d) =>
      d === barrow
        ? {
            ...d,
            levels: [
              {
                ...upper,
                specials: [
                  ...upper.specials,
                  { kind: 'cache', at: { x: 9, y: 0 }, loot: [{ count: 1, sides: 6 }] },
                ],
              },
              lower,
            ],
          }
        : d,
    ),
  },
};

describe('Query the Skull: where the stairs lie', () => {
  it('finds every stair and the way out, the way out and stairs down by their own kinds', () => {
    expect(stairsOf(data, state(below()))).toEqual([
      { at: { x: 9, y: 0 }, kind: 'down' },
      { at: { x: 1, y: 8 }, kind: 'out' },
    ]);
  });

  it('counts a square linked to the surface as the way out, stairs drawn there or not', () => {
    const flat: GameData = {
      ...data,
      content: {
        ...data.content,
        dungeons: data.content.dungeons.map((d) =>
          d === barrow
            ? {
                ...d,
                levels: [{ ...upper, map: upper.map.map((row) => row.replace('<', ' ')) }, lower],
              }
            : d,
        ),
      },
    };
    expect(stairsOf(flat, state(below()))).toEqual([
      { at: { x: 9, y: 0 }, kind: 'down' },
      { at: { x: 1, y: 8 }, kind: 'out' },
    ]);
  });

  it('marks every stair and names the way to the nearest, without mapping the passages', () => {
    const w = place(below(), 'barrow-upper', 4, 6, 'n');
    const seen = structuredClone(state(w).seen);
    ask(w);
    expect(lastNote(w)).toBe(
      'The dead tell of 2 stairs on this level; the nearest, the way out, lies 2 squares south and 3 west.',
    );
    expect(state(w).stairs['barrow-upper']).toEqual(['9,0', '1,8']);
    expect(state(w).located['barrow-upper']).toBeUndefined();
    expect(state(w).seen).toEqual(seen);
  });

  it('names the nearest of them as stairs down, or the one stair up on a level with one', () => {
    const w = place(below(), 'barrow-upper', 8, 2, 'n');
    ask(w);
    expect(lastNote(w)).toBe(
      'The dead tell of 2 stairs on this level; the nearest, a stair down, lies 2 squares north and 1 east.',
    );
    const deep = place(below(), 'barrow-lower', 3, 3, 'n');
    ask(deep);
    expect(lastNote(deep)).toBe('The dead say a stair up lies 3 squares north and 3 west.');
    expect(state(deep).stairs['barrow-lower']).toEqual(['0,0']);
  });

  it('says a stair the party stands on lies right here', () => {
    const w = place(below(), 'barrow-upper', 9, 0, 'n');
    ask(w);
    expect(lastNote(w)).toBe(
      'The dead tell of 2 stairs on this level; the nearest, a stair down, lies right here.',
    );
  });

  it('names the north-westerly of two stairs equally near', () => {
    // 4 across and 4 down from each of the stair down and the way out.
    const w = place(below(), 'barrow-upper', 5, 4, 'n');
    ask(w);
    expect(lastNote(w)).toBe(
      'The dead tell of 2 stairs on this level; the nearest, a stair down, lies 4 squares north and 4 east.',
    );
  });

  it('gives a plain no on a level with no stairs, marking nothing', () => {
    const w = place(below(), 'barrow-lower', 3, 3, 'n');
    ask(w, stairless);
    expect(lastNote(w)).toBe('The dead know of no stairs on this level.');
    expect(state(w).stairs['barrow-lower']).toBeUndefined();
  });

  it('marks the stairs and a cache on the same square apart, asked of in either order', () => {
    const drawn = (w: World) => {
      const map = automap(w, cached);
      return {
        stairs: locatedStairs(w, cached).map((x) => x.key),
        caches: locatedMarks(w, cached).map((x) => [x.key, x.what]),
        glyphs: map?.marks.filter((m) => m.x === 9 && m.y === 0).map((m) => m.kinds),
      };
    };
    const both = { stairs: ['9,0', '1,8'], caches: [['9,0', 'hoard']], glyphs: [['down']] };
    const stairsFirst = below();
    ask(stairsFirst, cached);
    expect(locate(stairsFirst, cached, 'hoard')).toBe(
      'The dead say a hoard lies 8 squares north and 8 east.',
    );
    expect(drawn(stairsFirst)).toEqual(both);
    const cacheFirst = below();
    locate(cacheFirst, cached, 'hoard');
    ask(cacheFirst, cached);
    expect(state(cacheFirst).located['barrow-upper']).toEqual({ '9,0': 'hoard' });
    expect(drawn(cacheFirst)).toEqual(both);
  });

  it('lets the surrendered name a cache on a stair already marked', () => {
    const w = below();
    ask(w, cached);
    expect(locateTreasure(w, cached)).toBe('They say a hoard lies 8 squares north and 8 east.');
    expect(state(w).located['barrow-upper']).toEqual({ '9,0': 'hoard' });
    expect(state(w).stairs['barrow-upper']).toEqual(['9,0', '1,8']);
  });

  it('draws the stairs it names with their own glyphs, seen or not, on the map and minimap', () => {
    const w = below();
    expect(marks(w)).toEqual([[1, 8, ['out']]]);
    ask(w);
    expect(locatedStairs(w, data)).toEqual([
      { key: '9,0', x: 9, y: 0, kind: 'down' },
      { key: '1,8', x: 1, y: 8, kind: 'out' },
    ]);
    expect(marks(w)).toEqual([
      [1, 8, ['out']],
      [9, 0, ['down']],
    ]);
    const map = automap(w, data);
    if (!map) throw new Error('no map');
    expect(map.key).toEqual(['out', 'down']);
    expect(map.cells.map((c) => c.key)).not.toContain('9,0');
    expect(minimapFeatures(map).marks).toEqual(map.marks);
  });

  it("widens the phone's and the minimap's window to show a stair named but not seen", () => {
    const w = below();
    const shows = (x: number, y: number) => {
      const map = automap(w, data);
      if (!map) throw new Error('no map');
      const r = automapWindow(map, state(w).at);
      const [cx, cy] = [x * MAP_CELL, y * MAP_CELL];
      return cx >= r.x && cx < r.x + r.width && cy >= r.y && cy < r.y + r.height;
    };
    expect(shows(9, 0)).toBe(false);
    const before = automap(w, data);
    if (!before) throw new Error('no map');
    const { width, height, cells } = before;
    expect(before.named).toEqual([]);
    expect(automapWindow(before, state(w).at)).toEqual(
      automapWindow({ width, height, cells }, state(w).at),
    );
    ask(w);
    expect(automap(w, data)?.named).toEqual(locatedStairs(w, data));
    expect(shows(9, 0)).toBe(true);
    expect(shows(1, 8)).toBe(true);
  });

  it('keeps the marks on the chart when the party climbs out, and through a save', () => {
    const w = below();
    ask(w);
    expect(takeStairs(w, data)).toEqual({ ok: true });
    expect(w.charted['old-barrow']?.stairs).toEqual({ 'barrow-upper': ['9,0', '1,8'] });
    const back = parseWorld(serializeWorld(w), data);
    expect(back.ok && back.world.charted).toEqual(w.charted);
    w.quarter = 0;
    w.position = { col: 5, row: 10 };
    expect(enterDungeon(w, data)).toEqual({ ok: true });
    expect(marks(w)).toContainEqual([9, 0, ['down']]);
  });

  it('has none above ground or on a level never asked of', () => {
    expect(locatedStairs(world(), data)).toEqual([]);
    expect(locatedStairs(below(), data)).toEqual([]);
  });

  it('gives older saves no stairs marked, underground or on their charts', () => {
    const up = WORLD_MIGRATIONS[61] as (raw: Record<string, unknown>) => Record<string, unknown>;
    expect(up({ schemaVersion: 61, dungeon: null, charted: {} })).toEqual({
      schemaVersion: 62,
      dungeon: null,
      charted: {},
    });
    expect(
      up({ schemaVersion: 61, dungeon: { located: {} }, charted: { a: { located: {} } } }),
    ).toEqual({
      schemaVersion: 62,
      dungeon: { located: {}, stairs: {} },
      charted: { a: { located: {}, stairs: {} } },
    });
  });
});

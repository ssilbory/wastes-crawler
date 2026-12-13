import { describe, expect, it } from 'vitest';
import type { Dungeon } from '../../../src/data/schemas/index.ts';
import type { GameData } from '../../../src/game/character/context.ts';
import { enterDungeon, takeStairs } from '../../../src/game/dungeon/explore.ts';
import { leaveCorpses } from '../../../src/game/world/necromancy.ts';
import { parseWorld, serializeWorld } from '../../../src/game/world/save.ts';
import { WORLD_MIGRATIONS } from '../../../src/game/world/save-migrations.ts';
import { locatedMarks } from '../../../src/game/world/skull-locate.ts';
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

describe('Query the Skull: where the stairs lie', () => {
  it('finds every stair and the way out, the way out and stairs down by their own kinds', () => {
    expect(stairsOf(data, state(below()))).toEqual([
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
    expect(state(w).located['barrow-upper']).toEqual({ '9,0': 'stairs', '1,8': 'stairs' });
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
    expect(state(deep).located['barrow-lower']).toEqual({ '0,0': 'stairs' });
  });

  it('gives a plain no on a level with no stairs, marking nothing', () => {
    const w = place(below(), 'barrow-lower', 3, 3, 'n');
    ask(w, stairless);
    expect(lastNote(w)).toBe('The dead know of no stairs on this level.');
    expect(state(w).located['barrow-lower']).toBeUndefined();
  });

  it('leaves a square already marked for a cache as it is', () => {
    const w = below();
    state(w).located['barrow-upper'] = { '9,0': 'hoard' };
    ask(w);
    expect(state(w).located['barrow-upper']).toEqual({ '9,0': 'hoard', '1,8': 'stairs' });
    expect(locatedStairs(w, data).map((s) => s.key)).toEqual(['1,8']);
  });

  it("never draws a cache's square marked for stairs as a cache", () => {
    const w = place(below(), 'buried-waterworks-1', 4, 2, 'n');
    Object.assign(state(w), { dungeon: 'buried-waterworks' });
    state(w).located['buried-waterworks-1'] = { '1,0': 'stairs', '9,3': 'hoard' };
    expect(locatedMarks(w, data)).toEqual([{ key: '9,3', x: 9, y: 3, what: 'hoard' }]);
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
    ask(w);
    expect(shows(9, 0)).toBe(true);
    expect(shows(1, 8)).toBe(true);
  });

  it('keeps the marks on the chart when the party climbs out, and through a save', () => {
    const w = below();
    ask(w);
    expect(takeStairs(w, data)).toEqual({ ok: true });
    expect(w.charted['old-barrow']?.located).toEqual({
      'barrow-upper': { '9,0': 'stairs', '1,8': 'stairs' },
    });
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

  it('gives older saves nothing new to mark', () => {
    const up = WORLD_MIGRATIONS[60] as (raw: Record<string, unknown>) => Record<string, unknown>;
    expect(up({ schemaVersion: 60, charted: {} })).toEqual({ schemaVersion: 61, charted: {} });
  });
});

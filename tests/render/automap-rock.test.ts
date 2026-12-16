import { describe, expect, it } from 'vitest';
import { cellsOf } from '../../src/data/level-reach.ts';
import { loadCrawl } from '../../src/data/cwn.ts';
import { mapOf, type Here } from '../../src/game/cwn/crawl/levels.ts';
import { burrow, BURROWER } from '../../src/game/dungeon/burrow.ts';
import { enterDungeon, step, takeStairs } from '../../src/game/dungeon/explore.ts';
import { levelOf } from '../../src/game/dungeon/levels.ts';
import { walkPath } from '../../src/game/dungeon/walk.ts';
import { parseWorld, serializeWorld } from '../../src/game/world/save.ts';
import { skullAnswer } from '../../src/game/world/skull.ts';
import type { World } from '../../src/game/world/types.ts';
import { automapWindow } from '../../src/render/automap-window.ts';
import { automap, MAP_CELL, type Automap } from '../../src/render/automap-view.ts';
import { seenSquares } from '../../src/render/crawl-marks.ts';
import { cellKey, FACINGS, type Cell } from '../../src/rules/grid.ts';
import { createRng } from '../../src/rules/rng.ts';
import { below, place, state } from '../game/dungeon/helpers.ts';
import { data, member } from '../game/world/helpers.ts';

const UPPER = 'barrow-upper';
const drawn = (w: World) => (automap(w, data) as Automap).cells.map((c) => c.key);
const everySquare = (w: World) =>
  cellsOf(levelOf(data, state(w).dungeon, state(w).level).map).map(cellKey);
const sealed = (map: { edge: (c: Cell, f: (typeof FACINGS)[number]) => string }, c: Cell) =>
  FACINGS.every((f) => map.edge(c, f) === 'wall');

/** The party in the barrow with the whole rectangle of its level down as seen, as old saves have it. */
function oldReveal(): World {
  const w = place(below(), UPPER, 3, 2, 'e');
  state(w).seen[UPPER] = everySquare(w);
  return w;
}

/** Fizzwick, ready to dig east from 3,2 into the rock at 4,2. */
function digger(w: World): string {
  const f = member(w, 'Fizzwick');
  f.character = {
    ...f.character,
    classes: { current: 'full-elementalist', levels: { 'full-elementalist': 3 } },
    spells: { known: [BURROWER], prepared: [BURROWER] },
  };
  return f.id;
}

const LEVELS = data.content.dungeons.flatMap((d) => d.levels.map((l) => [d.id, l.id] as const));

describe('solid rock on a level map', () => {
  it.each(LEVELS)('is drawn nowhere once %s/%s is revealed, old saves too', (dungeon, level) => {
    const { map } = levelOf(data, dungeon, level);
    const start = cellsOf(map).find((c) => map.cell(c) === 'up' || map.cell(c) === 'down') as Cell;
    const w = place(below(), level, start.x, start.y, 'n');
    Object.assign(state(w), { dungeon, seen: {} });
    // Content checks let no square with a way in go unreached, so the rest are sealed singles.
    const open = cellsOf(map).filter((c) => !sealed(map, c));
    skullAnswer(w, data, 'map');
    expect([...(state(w).seen[level] as string[])].sort()).toEqual(open.map(cellKey).sort());
    expect(drawn(w).sort()).toEqual(open.map(cellKey).sort());
    state(w).seen[level] = everySquare(w);
    expect(drawn(w).sort()).toEqual(open.map(cellKey).sort());
  });

  it.each(loadCrawl().sites.flatMap((s) => s.levels.map((l) => [s.id, l.id, l] as const)))(
    'is drawn nowhere on Chrome’s %s/%s',
    (_site, _id, level) => {
      const map = mapOf(level);
      const at = cellsOf(map).find((c) => map.cell(c) === 'up') as Cell;
      const all = cellsOf(map);
      const h = { map, crawl: { level: 0, at, seen: { 0: all.map(cellKey) } } } as unknown as Here;
      expect(seenSquares(h)).toEqual(all.filter((c) => !sealed(map, c)));
    },
  );

  it('is left out of a loaded save that has it down as seen', () => {
    const loaded = parseWorld(serializeWorld(oldReveal()), data);
    if (!loaded.ok) throw new Error(loaded.errors.join('; '));
    const w = loaded.world;
    expect(state(w).seen[UPPER]).toHaveLength(100);
    const map = automap(w, data) as Automap;
    expect(map.cells).toHaveLength(57);
    expect(map.cells.map((c) => c.key)).not.toContain('4,2');
    // The wall between the two rock squares at 4,2 and 5,2 is gone with them.
    const between = { x1: 5 * MAP_CELL, x2: 5 * MAP_CELL, y1: 2 * MAP_CELL };
    expect(map.lines).not.toContainEqual(expect.objectContaining(between));
    // Walking still reaches what's drawn, and never the rock.
    expect(walkPath(w, data, { x: 1, y: 8 })?.length).toBeGreaterThan(0);
    expect(walkPath(w, data, { x: 4, y: 2 })).toBeNull();
  });

  it('is drawn where the party has dug into it, and where it stands', () => {
    const w = oldReveal();
    w.rng = createRng('burrow');
    expect(burrow(w, data, digger(w))).toEqual({ ok: true });
    w.encounter = null;
    expect(drawn(w)).toHaveLength(58);
    expect(drawn(w)).toContain('4,2');
    expect(step(w, data, 'forward')).toEqual({ ok: true });
    expect(drawn(w)).toContain('4,2');
    // The tunnel's mouth is open on the map.
    const mouth = { x1: 4 * MAP_CELL, x2: 4 * MAP_CELL, y1: 2 * MAP_CELL };
    expect((automap(w, data) as Automap).lines).not.toContainEqual(expect.objectContaining(mouth));
    const stood = place(oldReveal(), UPPER, 4, 2, 'e');
    expect(drawn(stood)).toContain('4,2');
  });

  it('goes off the chart again once a tunnel has closed behind the party', () => {
    const w = oldReveal();
    w.rng = createRng('burrow');
    burrow(w, data, digger(w));
    w.encounter = null;
    place(w, UPPER, 1, 8, 'n');
    expect(takeStairs(w, data)).toEqual({ ok: true });
    w.encounter = null;
    expect(enterDungeon(w, data)).toEqual({ ok: true });
    expect(state(w).seen[UPPER]).toContain('4,2');
    expect(drawn(w)).not.toContain('4,2');
  });

  it('doesn’t stretch the window a phone shows', () => {
    const w = place(below(), UPPER, 1, 8, 'n');
    const framed = (seen: string[]) => {
      state(w).seen[UPPER] = seen;
      return automapWindow(automap(w, data) as Automap, state(w).at);
    };
    // 9,9 is rock in the far corner.
    expect(framed(['1,8', '1,7', '9,9'])).toEqual(framed(['1,8', '1,7']));
  });
});

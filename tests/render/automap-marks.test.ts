import { describe, expect, it } from 'vitest';
import type { Dungeon } from '../../src/data/schemas/index.ts';
import type { GameData } from '../../src/game/character/context.ts';
import { edgeKey } from '../../src/game/dungeon/secrets.ts';
import type { World } from '../../src/game/world/types.ts';
import { AUTOMAP_KEY } from '../../src/render/automap-marks.ts';
import { mapPlaces } from '../../src/render/automap-places.ts';
import { automap } from '../../src/render/automap-view.ts';
import { keyText } from '../../src/render/map-key.ts';
import { data, world } from '../game/world/helpers.ts';
import { place, state } from '../game/dungeon/helpers.ts';

/** The party on a level, having seen some of its squares. */
function seeing(dungeon: string, level: string, seen: string[], at = { x: 0, y: 0 }): World {
  const w = world();
  w.dungeon = {
    dungeon,
    level,
    at,
    facing: 'n',
    seen: { [level]: seen },
    turn: 0,
    steps: 0,
    found: {},
    dug: {},
    sight: null,
    sensed: {},
    located: {},
    stairs: {},
    glimpsed: {},
    traps: {},
    read: {},
  };
  return w;
}

const marks = (w: World, game: GameData = data) =>
  automap(w, game)?.marks.map((m) => [m.x, m.y, m.kinds]);

// The barrow with the door north of 1,3 locked (as tests/game/dungeon/locked-doors.test.ts).
const barrow = data.content.dungeons.find((d) => d.id === 'old-barrow') as Dungeon;
const upper = barrow.levels[0] as Dungeon['levels'][number];
const locked: GameData = {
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
                map: upper.map.map((row, i) =>
                  i === 6 ? `${row.slice(0, 3)}l${row.slice(4)}` : row,
                ),
              },
              ...d.levels.slice(1),
            ],
          }
        : d,
    ),
  },
};

describe('automap marks', () => {
  it('marks the way out, the stairs up and down, each its own kind', () => {
    const w = seeing('old-barrow', 'barrow-upper', ['1,8', '9,0', '4,8']);
    expect(marks(w)).toEqual([
      [1, 8, ['out']],
      [9, 0, ['down']],
    ]);
    expect(automap(w, data)?.cells.map((c) => c.kind)).toEqual(['out', 'down', 'floor']);
    const below = seeing('old-barrow', 'barrow-lower', ['0,0']);
    expect(marks(below)).toEqual([[0, 0, ['up']]]);
    expect(automap(below, data)?.key).toEqual(['up']);
  });

  it('marks a trap while known and armed, not before or once disarmed', () => {
    const w = seeing('old-barrow', 'barrow-upper', ['4,6']);
    expect(marks(w)).toEqual([]);
    state(w).traps['barrow-upper'] = { '4,6': 'noticed' };
    expect(marks(w)).toEqual([[4, 6, ['trap']]]);
    expect(automap(w, data)?.cells[0]?.kind).toBe('trap');
    state(w).traps['barrow-upper'] = { '4,6': 'disarmed' };
    expect(marks(w)).toEqual([]);
    expect(automap(w, data)?.cells[0]?.kind).toBe('floor');
  });

  it('marks a chest with no one over it, once seen, unless the dead have located it', () => {
    const w = seeing('harrowmere', 'hm-tower-6', ['0,0']);
    w.ordersEnded.push('warden-seal');
    expect(marks(w)).toEqual([]);
    state(w).seen['hm-tower-6'] = ['0,0', '3,2'];
    expect(marks(w)).toEqual([[3, 2, ['chest']]]);
    state(w).located['hm-tower-6'] = { '3,2': 'hoard' };
    expect(marks(w)).toEqual([]);
    // Still guarded, it shows as a group, not a chest.
    const guarded = seeing('harrowmere', 'hm-tower-6', ['0,0', '3,2']);
    expect(marks(guarded)).toEqual([]);
    expect(automap(guarded, data)?.groups).toHaveLength(1);
    // The boss takes priority, and the seen guards stay in the details.
    const key = automap(guarded, data)?.groups[0]?.key as string;
    const s = state(guarded);
    s.located[s.level] = { [key]: 'boss' };
    const overlap = automap(guarded, data);
    if (!overlap) throw new Error('missing level');
    expect(
      mapPlaces(overlap)
        .find((p) => p.key === key)
        ?.entries.map((e) => e.kind),
    ).toEqual(['boss', 'group']);
    s.seen[s.level] = [];
    expect(automap(guarded, data)?.groups).toEqual([]);
    expect(automap(guarded, data)?.located).toMatchObject([{ key, what: 'boss' }]);
  });

  it('marks a locked door once, from either side, until it is opened', () => {
    const w = seeing('old-barrow', 'barrow-upper', ['1,3', '1,2', '1,8']);
    place(w, 'barrow-upper', 1, 3, 'n');
    state(w).seen['barrow-upper'] = ['1,3', '1,2', '1,8'];
    const map = automap(w, locked);
    expect(map?.locks).toEqual([{ x: 1, y: 2, side: 's' }]);
    expect(map?.key).toEqual(['out', 'lock']);
    expect(keyText(map?.key ?? [], AUTOMAP_KEY)).toBe('⇧ way out to the surface · ▮ locked door');
    state(w).doors = {
      'barrow-upper': {
        [edgeKey({ x: 1, y: 3 }, 'n')]: {
          difficulty: 8,
          trap: null,
          trapState: 'hidden',
          looked: true,
          heavy: false,
          opened: true,
        },
      },
    };
    expect(automap(w, locked)?.locks).toEqual([]);
    expect(automap(w, data)?.locks).toEqual([]);
  });

  it('keys only the kinds drawn, in order', () => {
    const w = seeing('old-barrow', 'barrow-upper', []);
    expect(automap(w, data)?.key).toEqual([]);
    state(w).seen['barrow-upper'] = ['9,0', '1,8', '4,6'];
    state(w).traps['barrow-upper'] = { '4,6': 'noticed' };
    expect(automap(w, data)?.key).toEqual(['out', 'down', 'trap']);
  });
});

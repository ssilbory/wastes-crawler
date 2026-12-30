import { describe, expect, it } from 'vitest';
import type { GameData } from '../../../src/game/character/context.ts';
import { boardCoach, coachQuarter } from '../../../src/game/world/coach.ts';
import { route, setDestination, suggestPlan } from '../../../src/game/world/plans.ts';
import { passQuarter } from '../../../src/game/world/quarter.ts';
import { serializeWorld } from '../../../src/game/world/save.ts';
import { TRAVEL_LIMIT, travelOn } from '../../../src/game/world/travel-on.ts';
import type { World } from '../../../src/game/world/types.ts';
import { distance, hexKey, type Hex } from '../../../src/rules/hex.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { data, world } from './helpers.ts';

const calm = (sides: number): GameData => ({
  ...data,
  content: {
    ...data.content,
    overlandRules: {
      ...data.content.overlandRules,
      encounterDice: Object.fromEntries(
        Object.keys(data.content.overlandRules.encounterDice).map((k) => [k, sides]),
      ) as GameData['content']['overlandRules']['encounterDice'],
    },
  },
});
const quiet = calm(1_000_000);
const deadly = calm(1);

const hike = (w: World, d: GameData, trail?: Hex[]) =>
  passQuarter(w, d, suggestPlan(w, d, 'hike'), trail);
const on = (w: World, d: GameData, trail?: Hex[]) => travelOn(w, d, TRAVEL_LIMIT, trail);
const coach = (w: World, d: GameData, trail?: Hex[]) => coachQuarter(w, d, trail);

/**
 * Plays an action with a trail on one world and without on its twin, and checks that both end
 * the same, down to the next roll.
 */
function played<T>(
  act: (w: World, d: GameData, trail?: Hex[]) => T,
  d: GameData,
  seed: string,
  prepare: (w: World) => void,
) {
  const twin = () => {
    const w = world();
    w.rng = createRng(seed);
    prepare(w);
    return w;
  };
  const [w, plain] = [twin(), twin()];
  const start = { ...w.position };
  const trail: Hex[] = [];
  const result = act(w, d, trail);
  expect(act(plain, d)).toEqual(result);
  expect(serializeWorld(w)).toBe(serializeWorld(plain));
  expect(w.rng.int(1, 1_000_000)).toBe(plain.rng.int(1, 1_000_000));
  [start, ...trail].slice(1).forEach((h, i) => {
    expect(distance([start, ...trail][i] as Hex, h)).toBe(1);
  });
  return { w, result, trail, keys: trail.map(hexKey) };
}

const toward = (col: number, row: number) => (w: World) => {
  expect(setDestination(w, quiet, { col, row })).toBe(true);
};

describe('the trail of a journey', () => {
  it('follows a hike that stops short, re-planned past the edge of the known map', () => {
    const { w, trail, keys } = played(hike, quiet, 'trail', (x) => {
      toward(7, 8)(x);
      expect(route(x, quiet).map(hexKey)).toEqual(['4,8']);
    });
    expect(keys).toEqual(['4,8', '5,8']);
    expect(w.destination).toEqual({ col: 7, row: 8 });
    // A copy: later moves leave the trail as it was.
    expect(trail.at(-1)).toEqual(w.position);
    expect(trail.at(-1)).not.toBe(w.position);
  });

  it('covers ground already visited, there and back into town', () => {
    const { w, keys } = played(
      (x, d, trail) => {
        hike(x, d, trail);
        toward(3, 8)(x);
        hike(x, d, trail);
      },
      quiet,
      'trail',
      toward(5, 8),
    );
    expect(keys).toEqual(['4,8', '5,8', '4,8', '3,8']);
    expect(w.lastTown).toBe('westhold');
  });

  it('runs on through a camp for the night', () => {
    const { w, keys } = played(on, quiet, 'world', toward(8, 7));
    expect(w.day).toBe(1);
    expect(keys).toEqual(['4,8', '5,8', '6,8', '7,7', '8,7']);
  });

  it('ends where the supplies do', () => {
    const { w, result, keys } = played(on, quiet, 't0', (x) => {
      x.rations = 4;
      toward(14, 8)(x);
    });
    expect(result).toMatchObject({ stop: 'The rations are gone.' });
    expect(keys).toEqual(['4,8', '5,8', '6,8', '7,8']);
    expect(w.destination).not.toBeNull();
  });

  it('includes the hex where an encounter begins', () => {
    const met = played(hike, deadly, 'trail', toward(7, 8));
    expect(met.w.encounter).not.toBeNull();
    expect(met.keys.at(-1)).toBe(hexKey(met.w.position));
    expect(met.keys.length).toBeGreaterThan(0);
    // A quest's foes waiting on a hex spring as the party steps in, ending the hike there.
    const sprung = played(hike, quiet, 'trail', (x) => {
      x.quests['bandit-camp'] = { status: 'active', step: 0, acceptedDay: 0 };
      x.position = { col: 6, row: 11 };
      x.visited.add('6,11');
      toward(6, 12)(x);
    });
    expect(sprung.w.encounter?.quest).toBe('bandit-camp');
    expect(sprung.keys).toEqual(['6,12']);
  });

  it('gains nothing from a camp', () => {
    const camp = (w: World, d: GameData, trail?: Hex[]) =>
      passQuarter(w, d, suggestPlan(w, d, 'camp'), trail);
    expect(played(camp, quiet, 'trail', () => undefined).trail).toEqual([]);
  });
});

describe('the trail of a coach', () => {
  const aboard = (left: number) => (w: World) => {
    w.purse = 500;
    expect(boardCoach(w, data, 'west-road')).toEqual({ ok: true });
    if (!w.coach) throw new Error('no coach');
    w.coach.checkedDay = w.day;
    const gone = w.coach.path.splice(0, w.coach.path.length - left);
    w.position = gone.at(-1) ?? w.position;
  };

  it('ends in the town, which no hex-entered event tells of', () => {
    const { w, keys } = played(coach, quiet, 'trail', aboard(2));
    expect(w).toMatchObject({ coach: null, lastTown: 'eastmarch' });
    expect(keys).toEqual(['19,8', '20,8']);
  });

  it('covers a quarter of the road', () => {
    const { w, keys } = played(coach, quiet, 'trail', aboard(17));
    expect(keys).toEqual(['4,8', '5,8', '6,8', '7,8']);
    expect(w.coach?.path).toHaveLength(13);
  });

  it('is empty when an ambush comes first', () => {
    const { w, trail } = played(
      (x, d, t) => {
        x.rng.int = (min) => min;
        return coach(x, d, t);
      },
      quiet,
      'trail',
      (x) => {
        aboard(17)(x);
        if (x.coach) x.coach.checkedDay = null;
      },
    );
    expect(w.encounter?.text).toContain('Ambush!');
    expect(trail).toEqual([]);
  });
});

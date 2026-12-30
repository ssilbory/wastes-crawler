import { describe, expect, it } from 'vitest';
import { pickEncounter, tableOf } from '../../../../src/game/cwn/wastes/meetings.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { ctx, operator } from './helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Mixed groups. How many in a hundred of each
// map's meetings came in vehicles, and held a captive, before groups made the checks rarer.
const BEFORE: [map: string, magic: boolean, rides: number, captives: number][] = [
  ['city-edge', false, 10.5, 15.8],
  ['city-edge', true, 13, 13],
  ['dead-suburbs', false, 22.2, 11.1],
  ['dead-suburbs', true, 25, 8.3],
  ['deep-wastes', false, 18.8, 12.5],
  ['deep-wastes', true, 22.7, 9.1],
  ['blight-edge', true, 5.3, 10.5],
  ['hollow-reach', true, 12, 8],
  ['dragon-wastes', true, 10.5, 10.5],
];

describe('foes who come with no check made', () => {
  it.each(BEFORE)(
    'ride and hold captives as often as before (%s, magic %s)',
    (map, magic, r, c) => {
      const w = newWastesWorld(ctx, [operator('a')], createRng('w'), magic);
      w.map = map;
      let sides = 1;
      let rides = 0;
      let captives = 0;
      for (let face = 1; face <= sides; face++) {
        const rng = { int: (_: number, max: number) => ((sides = max), face) } as unknown as Rng;
        const line = tableOf(ctx, w)[pickEncounter(ctx, w, rng)];
        if (line?.ride) rides += 1;
        if (line?.captive) captives += 1;
      }
      expect(Math.abs((100 * rides) / sides - r)).toBeLessThan(2);
      expect(Math.abs((100 * captives) / sides - c)).toBeLessThan(2);
    },
  );
});

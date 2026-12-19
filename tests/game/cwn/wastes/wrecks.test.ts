import { describe, expect, it } from 'vitest';
import type { WastesContent } from '../../../../src/data/schemas/cwn/index.ts';
import { footFuelMost } from '../../../../src/game/cwn/wastes/fuel.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import {
  roomForFuel,
  siphonWreck,
  unspentWrecks,
  wreckAt,
  wrecksOn,
} from '../../../../src/game/cwn/wastes/wrecks.ts';
import { wastesHexInfo } from '../../../../src/render/wastes-info.ts';
import { WRECK, wastesCells } from '../../../../src/render/wastes-view.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { ctx, operator, tiny, tinyCtx } from './helpers.ts';

/** The tiny map with a wreck on every open hex, and siphoning never heard. */
const everywhere = (encounterOdds = 1000): WastesContext => {
  const content: WastesContent = {
    ...tiny,
    wrecks: { ...tiny.wrecks, odds: { road: 1, ordinary: 1, dangerous: 1 }, encounterOdds },
  };
  return { ...tinyCtx, content };
};
const fresh = (c = everywhere()) => {
  const w = newWastesWorld(c, [operator('a')], createRng('wrecks'));
  w.position = { col: 2, row: 1 };
  return w;
};

describe('placing wrecks', () => {
  it('puts a wreck on 1 in N open hexes, never on a site or impassable land', () => {
    const w = fresh();
    const all = wrecksOn(everywhere().content, w, 'tiny');
    // 13 open hexes: the gate at 1,1, the wall down column 0, and the lake at 4,0 hold none.
    expect(all.size).toBe(13);
    expect(['1,1', '0,1', '4,0'].some((k) => all.has(k))).toBe(false);
    const none = {
      ...tiny,
      wrecks: { ...tiny.wrecks, odds: { road: 1e6, ordinary: 1e6, dangerous: 1e6 } },
    };
    expect(wrecksOn(none, w, 'tiny').size).toBe(0);
  });

  it('places the same wrecks for the same game, and others for another', () => {
    const w = newWastesWorld(ctx, [operator('a')], createRng('one'));
    const same = [...wrecksOn(ctx.content, w, 'city-edge')];
    expect([...wrecksOn(ctx.content, structuredClone(w), 'city-edge')]).toEqual(same);
    expect([
      ...wrecksOn(ctx.content, { ...w, stockSeed: w.stockSeed + 1 }, 'city-edge'),
    ]).not.toEqual(same);
    // About 1 in 8 to 1 in 12 of the City Edge's 700-odd open hexes.
    expect(same.length).toBeGreaterThan(30);
    expect(same.length).toBeLessThan(120);
  });
});

it('places each map’s wrecks once per game and reuses them, siphoned or not', () => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('cache'));
  const first = wrecksOn(ctx.content, w, 'city-edge');
  const [hex] = [...first];
  w.siphoned['city-edge'] = [hex as string];
  expect(wrecksOn(ctx.content, structuredClone(w), 'city-edge')).toBe(first);
  expect(unspentWrecks(ctx.content, w, 'city-edge').has(hex as string)).toBe(false);
  expect([...wrecksOn(ctx.content, w, 'dead-suburbs')]).not.toEqual([...first]);
  const other = wrecksOn(ctx.content, { ...w, stockSeed: w.stockSeed + 1 }, 'city-edge');
  expect(other).not.toBe(first);
  expect([...other]).not.toEqual([...first]);
});

it('moves no other wreck when one hex of the map changes', () => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('one'));
  const before = wrecksOn(ctx.content, w, 'city-edge');
  const [first] = [...before];
  const [col, row] = (first as string).split(',').map(Number) as [number, number];
  const edited: WastesContent = {
    ...ctx.content,
    maps: ctx.content.maps.map((m) =>
      m.id !== 'city-edge'
        ? m
        : {
            ...m,
            terrain: m.terrain.map((line, r) =>
              r === row ? `${line.slice(0, col)}L${line.slice(col + 1)}` : line,
            ),
          },
    ),
  };
  const after = wrecksOn(edited, w, 'city-edge');
  expect(after.has(first as string)).toBe(false);
  expect([...after]).toEqual([...before].filter((k) => k !== first));
});

describe('siphoning a wreck', () => {
  it('finds 1d6 fuel for the jerrycans first, once, in no time', () => {
    const c = everywhere();
    const w = fresh(c);
    w.rig.spare = 28;
    w.rig.fuel = 0;
    expect(siphonWreck(c, w, scriptedRng([5, 2]))).toBeNull();
    expect(w.rig).toMatchObject({ spare: 30, fuel: 3 });
    expect(w).toMatchObject({ steps: 0, day: 1, encounter: null, siphoned: { tiny: ['2,1'] } });
    expect(w.log.at(-1)).toBe('The crew siphons 5 fuel from the wreck.');
    expect(wreckAt(c, w)).toBe(false);
    expect(unspentWrecks(c.content, w).size).toBe(12);
    expect(siphonWreck(c, w, scriptedRng([]))).toBe('there’s no wreck to siphon here');
  });

  it('brings the map’s encounter on a 1 in N', () => {
    const c = everywhere(1);
    const w = fresh(c);
    w.rig.spare = 0;
    expect(siphonWreck(c, w, createRng('noise'))).toBeNull();
    expect(w.encounter).not.toBeNull();
    w.position = { col: 3, row: 1 };
    expect(siphonWreck(c, w, scriptedRng([]))).toBe('deal with the encounter first');
  });

  it('leaves the wreck when nothing fits, and spends it when some does', () => {
    const c = everywhere();
    const w = fresh(c);
    expect(roomForFuel(c, w)).toBe(false);
    expect(siphonWreck(c, w, scriptedRng([]))).toBe('no room for more fuel');
    expect(w.siphoned).toEqual({});
    w.rig.spare = 29;
    expect(roomForFuel(c, w)).toBe(true);
    expect(siphonWreck(c, w, scriptedRng([6, 2]))).toBeNull();
    expect(w.log.at(-1)).toBe('The crew siphons 1 fuel from the wreck.');
    expect(wreckAt(c, w)).toBe(false);
    w.position = { col: 1, row: 1 };
    expect(siphonWreck(c, w, scriptedRng([]))).toBe('there’s no wreck to siphon here');
    w.over = true;
    expect(siphonWreck(c, w, scriptedRng([]))).toBe('the game is over');
  });
});

describe('siphoning a wreck on foot', () => {
  it('fills only what the party can carry, and the noise brings foes to it', () => {
    const c = everywhere();
    const w = fresh(c);
    w.rig.spare = 0;
    expect(leaveRig(c, w, { stay: [] })).toBeNull();
    expect(footFuelMost(c, w)).toBe(c.content.fuel.footUnits);
    expect(siphonWreck(c, w, scriptedRng([5, 2]))).toBeNull();
    expect([w.away?.fuel, w.rig.spare, w.siphoned]).toEqual([2, 0, { tiny: ['2,1'] }]);
    expect(w.log.slice(-2)).toEqual([
      'The party siphons 2 fuel from the wreck.',
      'The party can carry no more fuel and leaves 3 behind.',
    ]);
    w.position = { col: 3, row: 1 };
    expect(roomForFuel(c, w)).toBe(false);
    expect(siphonWreck(c, w, scriptedRng([]))).toBe('no room for more fuel');
    const loud = everywhere(1);
    const near = fresh(loud);
    near.rig.spare = 0;
    expect(leaveRig(loud, near, { stay: [] })).toBeNull();
    expect(siphonWreck(loud, near, createRng('noise'))).toBeNull();
    expect(near.encounter).not.toBeNull();
  });
});

describe('showing wrecks', () => {
  it('marks unspent wrecks on known hexes, on the map and in hex info', () => {
    const c = everywhere();
    const w = fresh(c);
    w.explored.tiny = ['2,1', '3,1'];
    w.siphoned.tiny = ['3,1'];
    const cells = wastesCells(w, c.content, [], null, 10);
    const at = (k: string) => cells.find((x) => x.key === k)?.wreck;
    expect([at('2,1'), at('3,1'), at('2,2')]).toEqual([WRECK, null, null]);
    expect(wastesHexInfo(c, w, { col: 2, row: 1 }).lines).toContain('A wreck with fuel to siphon');
    expect(wastesHexInfo(c, w, { col: 3, row: 1 }).lines.join()).not.toMatch(/wreck/);
  });
});

it('loads a save from before wrecks with every wreck still to siphon', () => {
  const c = everywhere();
  const w = fresh(c);
  const old: Partial<typeof w> = { ...w };
  delete old.siphoned;
  const loaded = parseWastesWorld(JSON.stringify(old));
  expect(loaded?.siphoned).toEqual({});
  expect(unspentWrecks(c.content, loaded as typeof w).size).toBe(13);
  expect(parseWastesWorld(wastesWorldText(w))?.siphoned).toEqual({});
});

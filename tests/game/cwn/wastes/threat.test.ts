import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import {
  fightWays,
  threatSeed,
  trialFights,
  TRIAL_FIGHTS,
  weighEncounter,
} from '../../../../src/game/cwn/wastes/threat.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

const bikers: WastesEncounter = {
  kind: 'npc',
  id: 'gang-member',
  count: 2,
  ride: { model: 'van', fittings: [], weapons: ['rifle'], crew: 2 },
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
};
const snipers: WastesEncounter = { ...bikers, id: 'corp-or-leo-elite-sniper', count: 6 };
delete snipers.ride;
const map = nth(tiny.maps, 0);
const content: WastesContent = {
  ...tiny,
  maps: [{ ...map, encounters: [...map.encounters, bikers, snipers] }, nth(tiny.maps, 1)],
};
const ctx: WastesContext = { ...tinyCtx, content };
const THUGS = 0;
const ROAD = 2;
const SNIPERS = 3;

const world = (entry: number, count = 2) => {
  const w = newWastesWorld(ctx, [operator('a'), operator('b')], createRng('t'));
  w.encounter = { entry, count, hostile: true, scouted: false, caught: false };
  return w;
};

describe('weighing a wastes encounter by trial fights', () => {
  it('weighs the fights the panel offers', () => {
    const w = world(THUGS);
    expect(fightWays(ctx, w)).toEqual(['foot', 'rig']);
    w.rig.hp = 0;
    expect(fightWays(ctx, w)).toEqual(['only']);
    expect(fightWays(ctx, world(ROAD))).toEqual(['only']);
    w.encounter = null;
    expect(fightWays(ctx, w)).toEqual([]);
    expect(weighEncounter(ctx, w)).toEqual([]);
  });

  it('seeds from the world’s RNG without advancing it, and leaves the world alone', () => {
    const w = world(THUGS);
    const before = structuredClone(w);
    const trials = weighEncounter(ctx, w, 10);
    expect(w).toEqual(before);
    expect(threatSeed(w)).toBe(`wastes-threat-${w.rng.join('-')}`);
    expect(trials.map((t) => t.way)).toEqual(['foot', 'rig']);
    expect(weighEncounter(ctx, w, 10)).toEqual(trials);
    expect(TRIAL_FIGHTS).toBe(100);
  });

  it('counts wins and the crew going down', () => {
    const easy = trialFights(ctx, world(THUGS, 1), 'rig', 's', 20);
    expect(easy).toEqual({ way: 'rig', winRate: 1, downRate: 0 });
    const hard = trialFights(ctx, world(SNIPERS, 6), 'foot', 's', 20);
    expect(hard.winRate).toBeLessThan(0.5);
    expect(hard.downRate).toBeGreaterThan(0.5);
  });

  it('fights on when the last foe vehicle is wrecked with foes left on foot', () => {
    const t = trialFights(ctx, world(ROAD), 'only', 's', 30);
    expect(t.winRate + t.downRate).toBeGreaterThan(0);
  });
});

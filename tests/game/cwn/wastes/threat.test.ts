import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import {
  FIGHT_FIELDS,
  fightWays,
  startWeighing,
  threatKey,
  threatSeed,
  weighEncounter,
  weighSome,
  type FightWay,
  type Trial,
  type Weighing,
} from '../../../../src/game/cwn/wastes/threat.ts';
import type { SpiritDesign } from '../../../../src/data/schemas/cwn/index.ts';
import { autoResolve } from '../../../../src/game/cwn/combat/ai.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { ritualSummon } from '../../../../src/game/cwn/wastes/spirits.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { mage, summoner } from '../mage-fixture.ts';
import { ctx as shipped, operator, tiny, tinyCtx } from './helpers.ts';

const bikers: WastesEncounter = {
  kind: 'npc',
  id: 'gang-member',
  count: 2,
  ride: { model: 'van', fittings: [], weapons: ['rifle'], crew: 1 },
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
const way = (entry: number, count: number, w: FightWay, fights: number) => {
  const g = startWeighing(ctx, world(entry, count), fights) as Weighing;
  const trials = weighSome(ctx, g, Infinity) ?? [];
  return trials.find((t) => t.way === w);
};
const wolf: SpiritDesign = {
  id: 'wolf',
  name: 'Wolf',
  form: 'physical-form-i',
  powers: ['violent-will'],
};
const THUGS = 0;
const ROAD = 2;
const SNIPERS = 3;

const world = (entry: number, count = 2) => {
  const w = newWastesWorld(ctx, [operator('a'), operator('b')], createRng('t'));
  w.encounter = { entry, count, hostile: true, scouted: false, caught: false };
  return w;
};

describe('weighing a wastes encounter by trial fights', () => {
  it('weighs the fights the panel offers, as it offers them', () => {
    const w = world(THUGS);
    expect(fightWays(ctx, w)).toEqual(['foot', 'rig']);
    w.rig.hp = 0;
    expect(fightWays(ctx, w)).toEqual(['only']);
    expect(fightWays(ctx, world(ROAD))).toEqual(['only']);
    w.encounter = null;
    expect(fightWays(ctx, w)).toEqual([]);
    expect(weighEncounter(ctx, w)).toEqual([]);
  });

  it('seeds from what a fight reads, not the world’s RNG, and leaves the world alone', () => {
    const w = world(THUGS);
    const before = structuredClone(w);
    const trials = weighEncounter(ctx, w, 10);
    expect(w).toEqual(before);
    expect(trials.map((t) => t.way)).toEqual(['foot', 'rig']);
    expect(weighEncounter(ctx, w, 10)).toEqual(trials);
    // A failed Drive off moves the RNG and leaves the rig caught, but the fight is the same.
    w.rng = createRng('moved').state() as typeof w.rng;
    (w.encounter as NonNullable<typeof w.encounter>).caught = true;
    expect(threatKey(w)).toBe(threatKey(before));
    expect(weighEncounter(ctx, w, 10)).toEqual(trials);
    const key = threatKey(w) as string;
    expect(threatSeed(key)).toBe(threatSeed(key));
    expect(threatSeed(key)).toMatch(/^wastes-threat-\d+-\d+-\d+-\d+$/);
    (w.encounter as NonNullable<typeof w.encounter>).count = 3;
    expect(threatSeed(threatKey(w) as string)).not.toBe(threatSeed(key));
  });

  it('runs as many trial fights as the content says', () => {
    const threat = { ...content.threat, trialFights: 4 };
    const few = { ...ctx, content: { ...content, threat } };
    const [foot] = weighEncounter(few, world(THUGS));
    expect(Number.isInteger((foot as Trial).winRate * 4)).toBe(true);
    expect(tiny.threat.trialFights).toBe(100);
  });

  it('runs a slice at a time, to the same odds, on a copy taken at the start', () => {
    const w = world(THUGS);
    const whole = weighEncounter(ctx, w, 5);
    const g = startWeighing(ctx, w, 5) as Weighing;
    w.crew = [];
    w.encounter = null;
    const slices = [1, 2, 3, 4].map(() => weighSome(ctx, g, 3));
    expect(slices.slice(0, 3)).toEqual([null, null, null]);
    expect(slices[3]).toEqual(whole);
    expect(g.run).toBe(10);
    expect(startWeighing(ctx, w, 5)).toBeNull();
  });

  it('reads only the parts of the world it keys on', () => {
    const w = newWastesWorld(
      ctx,
      [summoner({ id: 's', name: 'Sid', level: 3, designs: [wolf] }), mage({ id: 'm' })],
      createRng('t'),
      true,
    );
    w.summonEffort = { s: 5 };
    expect(ritualSummon(ctx, w, 's', 'wolf')).toBeNull();
    const reads = new Set<string>();
    const watched = new Proxy(w, {
      get: (t, p, r) => (reads.add(String(p)), Reflect.get(t, p, r)),
    });
    for (const entry of [THUGS, ROAD]) {
      w.encounter = { entry, count: 2, hostile: true, scouted: false, caught: false };
      fightWays(ctx, watched);
      for (const fromRig of [false, true]) {
        const rng = createRng(`read-${entry}`);
        autoResolve(beginFight(ctx, watched, rng, fromRig), rng);
      }
    }
    // A camp driven into reads what's left of it.
    const raid = newWastesWorld(shipped, [operator('a')], createRng('t'));
    raid.encounter = { entry: 0, count: 2, hostile: true, scouted: false, caught: true };
    raid.encounter.raid = 'chrome-jackals-camp';
    const seen = new Proxy(raid, {
      get: (t, p, r) => (reads.add(String(p)), Reflect.get(t, p, r)),
    });
    fightWays(shipped, seen);
    const rng = createRng('read-raid');
    autoResolve(beginFight(shipped, seen, rng), rng);
    expect([...reads].sort()).toEqual([...FIGHT_FIELDS]);
  });

  it('keys on what a fight reads, and nothing else', () => {
    const w = world(THUGS);
    const key = threatKey(w);
    w.log.push('A quiet mile.');
    w.day += 1;
    expect(threatKey(w)).toBe(key);
    (w.crew[0] as (typeof w.crew)[number]).hp -= 1;
    expect(threatKey(w)).not.toBe(key);
    w.encounter = null;
    expect(threatKey(w)).toBeNull();
  });

  it('counts wins and the crew going down', () => {
    const easy = way(THUGS, 1, 'rig', 20) as Trial;
    const hard = way(SNIPERS, 6, 'foot', 20) as Trial;
    expect(hard.winRate).toBeLessThan(easy.winRate);
    expect(hard.downRate).toBeGreaterThan(easy.downRate);
    for (const t of [easy, hard]) {
      expect(Number.isInteger(t.winRate * 20) && Number.isInteger(t.downRate * 20)).toBe(true);
    }
  });

  it('fights on when the last foe vehicle is wrecked with foes left on foot', () => {
    const t = way(ROAD, 2, 'only', 200) as Trial;
    expect(t.foughtOn).toBe(true);
    expect(t.winRate + t.downRate).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from 'vitest';
import type { CampPlan, Operator, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { startProject } from '../../../../src/game/cwn/wastes/mod-projects.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import {
  removeMod,
  stripAceMod,
  stripGearMod,
  stripNight,
} from '../../../../src/game/cwn/wastes/strip.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { gearOf, modded, shop, tech } from './mod-helpers.ts';
import { calm, dice, rough, withOdds } from './split-helpers.ts';

// Sam's calls, 2026-12-16 (docs/rules-adaptation.md, Chrome Wastes: Camp, Gear mods).
const gun = () => modded('rifle', 'r', [{ id: 'customized', seq: 1, paid: 3 }]);
/** A crew on open ground: a has a modded rifle, and the rig Engine I. */
function wild(
  crew: Operator[] = [
    tech('a', 1, { hp: 3, inventory: [gun()], skills: { drive: 1 } }),
    tech('b', 1),
  ],
) {
  const w = shop(crew, calm);
  w.position = { col: 3, row: 2 };
  w.rig.mods = ['engine-1'];
  w.rig.paid = [1];
  w.rig.seq = [2];
  return w;
}
const stripGun = (w: WastesWorld, c = calm, rng = dice()) =>
  stripGearMod(c, w, gearOf(w, 'a', 'weapon').place, 'customized', rng);
const hp = (w: WastesWorld, id = 'a') => w.crew.find((o) => o.id === id)?.hp;
/** The thugs come; they roll 6 to sneak, and the watch 12 or 2. */
const thugs = (watch: number) => scriptedThen([1, 1, 3, 3, watch, watch], createRng('night'));
const saved = (w: WastesWorld) => parseWastesWorld(wastesWorldText(w));

describe('a quiet night after stripping a mod in the wild', () => {
  it('is one night’s rest and upkeep, with the mod off and its components back', () => {
    const w = wild();
    expect(stripGun(w)).toBeNull();
    expect([w.day, hp(w), w.encounter, w.stash.components]).toEqual([2, 4, null, 5 + 2]);
    expect(w.crew[0]?.inventory).toEqual([{ kind: 'weapon', id: 'rifle', quantity: 1 }]);
    expect(w.log.slice(-2)).toEqual([
      "The crew spends the day stripping Customized off a's Rifle, saving 2 special components.",
      'Day 2. The crew wakes in the rig.',
    ]);
    w.crew = [tech('b', null)];
    w.rig.mods = ['engine-1', 'drone-hub'];
    w.rig.ace = { mod: 'extra-seating', driver: 'a' };
    expect(removeMod(calm, w, 'engine-1', dice())).toBeNull();
    expect(stripAceMod(calm, w, dice())).toBeNull();
    expect([w.day, w.rig.backlog]).toEqual([4, { 'drone-hub': 2 }]);
  });

  it('gets no job done but the watch, and leaves the plan as it was', () => {
    const w = wild([
      tech('a', 1, { inventory: [gun(), { kind: 'weapon', id: 'rifle', quantity: 1 }] }),
      tech('b', 1),
      tech('c', 1),
      tech('d', 1),
    ]);
    startProject(calm, w, gearOf(w, 'b', 'weapon').place, 'customized', 'scrap');
    const plan = { a: 'rig', b: 'mod', c: 'watch', d: 'scavenge' } as const;
    w.campPlan = { ...plan };
    const { modProjects } = w;
    expect(modProjects).toHaveLength(1);
    expect(stripNight(calm, w)).toEqual({ a: 'sleep', b: 'sleep', c: 'watch', d: 'sleep' });
    const { scrap } = w.stash;
    expect(stripGun(w)).toBeNull();
    expect([w.modProjects, w.campPlan, w.stash.scrap <= scrap]).toEqual([modProjects, plan, true]);
    expect(w.log.join()).not.toMatch(/works on|scavenges/);
  });

  it('brings no rest while squatting, or in a wrecked rig', () => {
    const w = wild();
    w.living = { ...w.living, squatting: true };
    stripGun(w);
    expect(hp(w)).toBe(3);
    const v = wild();
    v.rig.hp = 0;
    expect(removeMod(calm, v, 'engine-1', dice())).toBeNull();
    expect([v.day, hp(v)]).toEqual([2, 3]);
  });
});

describe('foes on the night after stripping', () => {
  it('come once the mod is off, cost the night’s rest, and leave a save that loads', () => {
    for (const strip of [
      (w: WastesWorld) => stripGun(w, rough, thugs(1)),
      (w: WastesWorld) => removeMod(rough, w, 'engine-1', thugs(1)),
    ]) {
      const w = wild();
      w.campPlan = { a: 'sleep', b: 'watch' };
      expect(strip(w)).toBeNull();
      expect(w.encounter).toMatchObject({ entry: 0, hostile: true, ambush: 'surprised' });
      expect([w.day, hp(w), w.stash.components > 5]).toEqual([2, 3, true]);
      expect(saved(w)).toEqual(w);
      expect(strip(w)).toBe('deal with the encounter first');
    }
  });

  it('are spotted by the last plan’s watch, or else the suggested one’s', () => {
    const w = wild();
    w.campPlan = { a: 'scavenge', b: 'watch' };
    stripGun(w, rough, thugs(6));
    expect(w.encounter?.ambush).toBe('spotted');
    const v = wild();
    expect(Object.values(stripNight(rough, v) ?? {}).sort()).toEqual(['sleep', 'watch']);
    removeMod(rough, v, 'engine-1', thugs(6));
    expect(v.encounter?.ambush).toBe('spotted');
  });

  it('are met by the watch of a plan not confirmed yet, which stays unconfirmed', () => {
    const strip = (plan: CampPlan | null) => {
      const w = wild();
      w.campPlan = plan;
      const { place } = gearOf(w, 'a', 'weapon');
      const given = { a: 'rig', b: 'watch', gone: 'watch' } as const;
      expect(stripNight(rough, w, given)).toEqual({ a: 'sleep', b: 'watch' });
      expect(stripGearMod(rough, w, place, 'customized', thugs(6), given)).toBeNull();
      expect([w.encounter?.ambush, w.campPlan]).toEqual(['spotted', plan]);
    };
    strip({ a: 'sleep', b: 'sleep' });
    strip(null);
    const w = wild();
    w.campPlan = { a: 'sleep', b: 'watch' };
    const { place } = gearOf(w, 'a', 'weapon');
    stripGearMod(rough, w, place, 'customized', thugs(6), { a: 'sleep', b: 'sleep' });
    expect(w.encounter?.ambush).toBe('surprised');
  });

  it('surprise a crew with no one able to watch', () => {
    const w = wild([tech('a', 1, { inventory: [gun()] }), tech('b', 1, { hp: 0 })]);
    w.campPlan = { a: 'rig', b: 'watch' };
    expect(stripNight(rough, w)).toEqual({ a: 'sleep', b: 'sleep' });
    stripGun(w, rough, thugs(6));
    expect(w.encounter?.ambush).toBe('surprised');
  });

  it('never come at a site, where it stays a day with no night’s plan', () => {
    const w = wild();
    w.position = { col: 1, row: 1 };
    expect(stripNight(rough, w)).toBeNull();
    expect(stripGun(w, rough)).toBeNull();
    expect(removeMod(rough, w, 'engine-1', dice())).toBeNull();
    expect([w.day, w.encounter, hp(w)]).toEqual([3, null, 5]);
    const site = { ...rough.content.maps[0]?.sites[0], kind: 'crawl', services: {} };
    const crawl = withOdds(1, { sites: [site as never] });
    const v = wild();
    v.position = { col: 1, row: 1 };
    expect(stripGun(v, crawl)).toBeNull();
    expect([v.day, v.encounter]).toEqual([2, null]);
  });
});

describe('losing someone on the night after stripping', () => {
  it('ends the game quietly if it was the last of the crew', () => {
    const w = wild([tech('a', 1, { inventory: [gun()] })]);
    w.infected = ['a'];
    w.strain = { a: 99 };
    expect(stripGun(w, rough, thugs(1))).toBeNull();
    expect([w.over, w.encounter, w.stash.components]).toEqual([true, null, 7]);
  });

  it('keeps the components when the item goes with its owner, and the others face the foes', () => {
    const w = wild();
    w.infected = ['a'];
    w.strain = { a: 99 };
    expect(stripGun(w, rough, thugs(1))).toBeNull();
    expect(w.crew.map((o) => o.id)).toEqual(['b']);
    expect([w.over, w.encounter?.entry, w.stash.components]).toEqual([false, 0, 7]);
    expect(saved(w)).toEqual(w);
  });
});

describe('stripping with the crew split', () => {
  it('waits for everyone to be back in the rig, wherever the item is', () => {
    for (const stay of [['a'], ['b'], []]) {
      const w = wild();
      w.rig.ace = { mod: 'extra-seating', driver: 'a' };
      expect(leaveRig(calm, w, { stay })).toBeNull();
      const before = structuredClone(w);
      const here = 'the rig is parked here: get back in first';
      expect(stripGun(w, rough)).toBe(
        stay.includes('a') ? 'a is with the rig' : 'it takes a working Tool Rack on the rig',
      );
      expect(removeMod(rough, w, 'engine-1', dice())).toBe(here);
      expect(stripAceMod(rough, w, dice())).toBe(here);
      expect(w).toEqual(before);
    }
  });
});

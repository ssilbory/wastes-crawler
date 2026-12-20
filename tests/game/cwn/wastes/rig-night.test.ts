import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { suggestCampPlan, confirmPlan } from '../../../../src/game/cwn/wastes/camp-plan.ts';
import { passDay } from '../../../../src/game/cwn/wastes/day.ts';
import { passBy } from '../../../../src/game/cwn/wastes/encounters.ts';
import { spendNight } from '../../../../src/game/cwn/wastes/night.ts';
import { passDays } from '../../../../src/game/cwn/wastes/rig-fights.ts';
import { rigNight } from '../../../../src/game/cwn/wastes/rig-night.ts';
import { driveOff, run } from '../../../../src/game/cwn/wastes/road.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import {
  away,
  calm,
  crewOut,
  dice,
  fightTo,
  rough,
  splitCrew,
  thugs,
  withOdds,
} from './split-helpers.ts';

const hurt = (w: WastesWorld) => {
  w.crew = w.crew.map((o) => ({ ...o, hp: 2 }));
  w.strain = Object.fromEntries(w.crew.map((o) => [o.id, 2]));
  return w;
};
const hpOf = (w: WastesWorld, id: string) => w.crew.find((o) => o.id === id)?.hp;

describe('rest for a split crew (2.5.2, 2.5.3)', () => {
  it('heals those in the rig, not a party camped cold', () => {
    const w = hurt(splitCrew(['c']));
    expect(spendNight(calm, w, dice(), null)).toBeNull();
    expect([hpOf(w, 'a'), hpOf(w, 'c')]).toEqual([2, 3]);
    expect(w.strain).toEqual({ a: 2, b: 2, c: 1 });
    expect(w.log.at(-1)).toBe('Day 2. The party breaks camp, unrested: the camp is cold.');
    expect(away(w)).toMatchObject({ nights: 1, lostRest: false, lastNight: { event: 'quiet' } });
  });

  it('heals a party in a settlement or at a gate', () => {
    const w = hurt(splitCrew(['c']));
    w.position = { col: 1, row: 1 };
    w.rig.hp = 0;
    expect(spendNight(calm, w, dice(), null)).toBeNull();
    // No rig to sleep in, so no rest at it.
    expect([hpOf(w, 'a'), hpOf(w, 'c')]).toEqual([3, 2]);
    expect(away(w).lostRest).toBe(true);
    expect(w.log.at(-1)).toBe('Day 2. The party breaks camp.');
  });

  it('gives no one rest while squatting', () => {
    const w = hurt(splitCrew(['c']));
    w.living.squatting = true;
    passDay(calm, w, dice());
    expect(away(w).lostRest).toBe(true);
  });
});

describe('a night at the parked rig', () => {
  it('brings foes to those who stayed, who fight once the party has no fight', () => {
    const w = hurt(splitCrew(['c']));
    expect(spendNight(rough, w, dice(), { a: 'watch', b: 'sleep' })).toBeNull();
    // The party's own ambush comes first.
    expect(w.encounter).toMatchObject({ hostile: true });
    expect(w.encounter?.group).toBeUndefined();
    expect(away(w).rigEncounter).toMatchObject({ entry: 0, count: 2, group: 'rig' });
    expect(away(w)).toMatchObject({ lostRest: true, lastNight: { event: 'attacked', entry: 0 } });
    expect(hpOf(w, 'c')).toBe(2);
    expect(w.log).toContain('2 × Unaffiliated Street Thug come at the parked rig in the night.');
    fightTo(rough, w, 'party');
    expect(w.encounter).toMatchObject({ group: 'rig' });
    expect(away(w).rigEncounter).toBeNull();
    const before = { foot: away(w).bullets, rig: w.stash.bullets };
    const b = fightTo(rough, w, 'party');
    expect(b.combatants.filter((c) => c.kind === 'operator').map((c) => c.id)).toEqual(['c']);
    expect([w.encounter, away(w).bullets]).toEqual([null, before.foot]);
    expect(w.stash.bullets).toBeGreaterThan(before.rig);
  });

  it('brings the fight at once when the party slept in peace, or walked on from foes', () => {
    const w = splitCrew(['c']);
    w.position = { col: 1, row: 1 };
    expect(spendNight(rough, w, dice(), null)).toBeNull();
    expect(w.encounter?.group).toBe('rig');
    const past = splitCrew(['c']);
    past.encounter = { ...thugs(), hostile: false };
    away(past).rigEncounter = thugs('rig');
    expect(passBy(calm, past, dice())).toBeNull();
    expect(past.encounter).toMatchObject({ group: 'rig' });
  });

  it('waits out a stay of days, and no more come while foes wait', () => {
    const w = splitCrew(['c']);
    w.position = { col: 1, row: 1 };
    passDays(rough, w, dice(), 3);
    expect([w.day, away(w).nights, w.encounter?.group]).toEqual([4, 3, 'rig']);
    expect(w.log.filter((l) => l.includes('come at the parked rig'))).toHaveLength(1);
  });

  it('is robbed with no one there: spare fuel, and half of the rest, never the rig', () => {
    const w = splitCrew([], { bullets: 0 });
    w.rig.fuel = 9;
    w.stash.bullets = 91;
    w.stash.scrap = 11;
    w.stash.cargo = [{ job: 'j', item: 'a box' }];
    w.living.paidThrough = 99;
    passDay(rough, w, dice());
    expect([w.rig.spare, w.rig.fuel, w.stash.bullets, w.stash.scrap]).toEqual([0, 4.5, 46, 6]);
    expect(w.stash.cargo).toHaveLength(1);
    expect(away(w).lastNight).toEqual({
      event: 'robbed',
      entry: null,
      fuel: 14.5,
      bullets: 45,
      scrap: 5,
    });
    expect(w.log).toContain('Thieves strip the rig of 14.5 fuel, 45 bullets, and 5 scrap.');
    expect(w.encounter).toBeNull();
  });

  it('keeps a night’s trouble, dated, for the player to see after quiet nights', () => {
    const w = splitCrew([]);
    const a = away(w);
    const robbed = { event: 'robbed', entry: null, fuel: 1, bullets: 2, scrap: 3 } as const;
    a.lastNight = { ...robbed };
    w.day = 4;
    rigNight(calm, w, a, dice());
    expect(a.trouble).toEqual({ ...robbed, day: 3 });
    expect(a.lastNight?.event).toBe('quiet');
    w.day = 5;
    rigNight(calm, w, a, dice());
    expect(a.trouble).toEqual({ ...robbed, day: 3 });
  });

  it('is safe at a gate, a settlement, or a crawl site', () => {
    const w = crewOut();
    w.position = { col: 1, row: 1 };
    splitCrew([], {}, w);
    passDay(rough, w, dice());
    expect(away(w).lastNight?.event).toBe('quiet');
  });

  it('gets no repairs with no one there', () => {
    const tech = { skills: { fix: 2, drive: 1 } };
    const mends = (stay: string[]) => {
      const w = crewOut();
      w.crew = w.crew.map((o) => ({ ...o, ...tech }));
      w.stash.scrap = 100;
      splitCrew(stay, {}, w);
      w.rig.hp = 10;
      passDay(calm, w, dice());
      return w.rig.hp;
    };
    expect([mends([]), mends(['c'])]).toEqual([10, 14]);
  });

  it('can be driven off from, or run from, by those there', () => {
    const w = splitCrew(['c']);
    w.encounter = thugs('rig');
    expect(driveOff(rough, w, dice())).toBeNull();
    expect(w.log.at(-1)).toBe('The rig drives off.');
    const line = rough.content.maps[0]?.encounters[0];
    if (!line) throw new Error('no line');
    const ride = { model: 'van', fittings: [], weapons: [], crew: 1 };
    const riders = withOdds(1, { encounters: [{ ...line, ride }] });
    const r = splitCrew(['c']);
    away(r).beaten = true;
    r.encounter = thugs('rig');
    // The driver rolls 12, and each of the two vans 2.
    expect(run(riders, r, scriptedThen([6, 6, 1, 1, 1, 1], dice()))).toBeNull();
    expect(r.log).toContain('c floors it, and the rig leaves them behind.');
    // Away from them, they bring the beaten party in.
    expect([r.away, r.day]).toEqual([null, 2]);
  });
});

describe('a party’s camp', () => {
  it('has no rig jobs, and keeps the plans of those at the rig', () => {
    const w = splitCrew(['c']);
    w.rig.hp = 1;
    expect(Object.keys(suggestCampPlan(calm, w))).toEqual(['a', 'b']);
    expect(Object.values(suggestCampPlan(calm, w))).not.toContain('rig');
    w.campPlan = { a: 'rig', b: 'sleep', c: 'rig' };
    confirmPlan(calm, w, { a: 'rig', b: 'watch' });
    expect(w.campPlan).toEqual({ a: 'sleep', b: 'watch', c: 'rig' });
  });
});

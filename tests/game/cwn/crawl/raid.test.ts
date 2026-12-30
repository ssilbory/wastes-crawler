import { describe, expect, it } from 'vitest';
import type { Guard, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { featureKey, here } from '../../../../src/game/cwn/crawl/levels.ts';
import {
  ALERT_WORDS,
  bunkAt,
  cameraSees,
  inVehicle,
  noteHideout,
  patrolCheck,
  raiseAlert,
  slipPast,
  sneaks,
  sound,
  strikeFirst,
  vehicleParked,
  worstSneak,
} from '../../../../src/game/cwn/crawl/raid.ts';
import { stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { foeSkill } from '../../../../src/game/cwn/wastes/meetings.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng, scriptedThen } from '../../../helpers/scripted-rng.ts';
import { ctx, operator } from '../wastes/helpers.ts';
import { lead } from './helpers.ts';
import {
  besideSquare,
  campOf,
  crawlOf,
  featuresOf,
  JACKALS,
  raidOf,
  raiding,
} from './raid-helpers.ts';

const s = (faces: number[]) => scriptedThen(faces, createRng('rest'));
const { hideout: jackals } = campOf();
const BRUISER = 'Veteran Gang Bruiser';

const guard = (post: 'party' | 'rig' = 'party'): Guard => ({
  id: 'guard-1',
  kind: 'guard',
  type: 'street-muscle',
  name: 'Ash Vega',
  npc: 'low-end-private-security-and-street-muscle',
  hp: 5,
  wage: 50,
  strain: 0,
  post,
});

const bunk = (w: WastesWorld) =>
  featuresOf(w, 'foes')[0] as ReturnType<typeof featuresOf<'foes'>>[0];

describe('sneaking through a camp', () => {
  it('rolls for the party’s worst sneaker, hired guards with them at +0', () => {
    const w = raiding({ ops: [lead()] });
    const alone = worstSneak(ctx, w);
    expect(alone.name).toBe('a');
    expect(alone.bonus).toBeGreaterThan(0);
    w.passengers = [guard('rig')];
    expect(worstSneak(ctx, w)).toEqual(alone);
    w.passengers = [guard()];
    expect(worstSneak(ctx, w)).toEqual({ name: 'Ash Vega', bonus: 0 });
  });

  it('beats the defenders’ 2d6 + skill, ties to the party, with -1 while the camp stirs', () => {
    const w = raiding({ ops: [lead()] });
    w.passengers = [guard()];
    const skill = foeSkill(ctx, jackals.foes);
    expect(sneaks(ctx, w, scriptedRng([6, 6, 6, 6 - skill]), jackals.foes)).toBe(true);
    raidOf(w).alert = 1;
    expect(sneaks(ctx, w, scriptedRng([6, 6, 6, 6 - skill]), jackals.foes)).toBe(false);
  });
});

describe('the bunks', () => {
  it('give the party the choice when the sleepers don’t see it', () => {
    const w = raiding();
    const f = bunk(w);
    bunkAt(ctx, w, s([2, 6, 6, 1, 1]), here(ctx, w), f);
    expect(crawlOf(w).fight).toEqual({
      key: `0:${f.at.x},${f.at.y}:foes`,
      foes: jackals.foes,
      sentry: null,
      rung: null,
      count: 2,
      raid: { kind: 'bunk', sneaked: true, first: false },
    });
    expect(w.log.at(-1)).toBe(`2 × ${BRUISER} in their bunks haven’t seen the party.`);
    expect(raidOf(w).alert).toBe(0);
  });

  it('wake to a fight that rouses the camp when they see the party', () => {
    const w = raiding();
    bunkAt(ctx, w, s([1, 1, 1, 6, 6]), here(ctx, w), bunk(w));
    expect(crawlOf(w).fight).toMatchObject({
      count: 1,
      raid: { kind: 'bunk', sneaked: false, first: false },
    });
    expect(w.log.slice(-2)).toEqual([
      `1 × ${BRUISER} in their bunks see the party.`,
      'Guns come out. The camp is stirring.',
    ]);
  });

  it('are empty once the camp has no one left, and bring the whole camp at full alert', () => {
    const w = raiding();
    raidOf(w).pool = 0;
    const f = bunk(w);
    bunkAt(ctx, w, s([2]), here(ctx, w), f);
    expect(crawlOf(w).fight).toBeNull();
    expect(here(ctx, w).state.done).toContain(`0:${f.at.x},${f.at.y}:foes`);
    expect(w.log.at(-1)).toBe('The bunks here are empty.');
    const up = raiding();
    raidOf(up).alert = 3;
    bunkAt(ctx, up, s([]), here(ctx, up), bunk(up));
    expect(crawlOf(up).fight).toEqual({
      key: null,
      foes: jackals.foes,
      sentry: null,
      rung: null,
      count: 6,
      raid: { kind: 'alarm', sneaked: false, first: false },
    });
    expect(up.log.at(-1)).toBe('Shouts and engines: the whole camp is coming.');
  });

  it('wait on the square the party steps onto', () => {
    const w = raiding();
    const f = bunk(w);
    besideSquare(w, f.at);
    expect(stepCrew(ctx, w, s([2, 6, 6, 1, 1]), 'forward')).toBeNull();
    expect(crawlOf(w).at).toEqual(f.at);
    expect(crawlOf(w).fight?.raid).toEqual({ kind: 'bunk', sneaked: true, first: false });
  });
});

describe('striking first or slipping past', () => {
  it('strikes with a free round while the camp sleeps, rousing it', () => {
    const w = raiding();
    bunkAt(ctx, w, s([2, 6, 6, 1, 1]), here(ctx, w), bunk(w));
    expect(strikeFirst(ctx, w)).toBeNull();
    expect(crawlOf(w).fight?.raid).toEqual({ kind: 'bunk', sneaked: false, first: true });
    expect(raidOf(w).alert).toBe(1);
    expect(strikeFirst(ctx, w)).toBe('they’ve seen the party');
    expect(slipPast(w)).toBe('they’ve seen the party');
    expect(strikeFirst(ctx, raiding())).toBe('they’ve seen the party');
  });

  it('still strikes first while the camp only stirs', () => {
    const w = raiding();
    raidOf(w).alert = 1;
    bunkAt(ctx, w, s([2, 6, 6, 1, 1]), here(ctx, w), bunk(w));
    strikeFirst(ctx, w);
    expect(crawlOf(w).fight?.raid).toEqual({ kind: 'bunk', sneaked: false, first: true });
    expect(raidOf(w).alert).toBe(2);
  });

  it('lets an unseen party slip past an awake camp, still awake', () => {
    const w = raiding();
    raidOf(w).alert = 2;
    bunkAt(ctx, w, s([2, 6, 6, 1, 1]), here(ctx, w), bunk(w));
    expect(crawlOf(w).fight?.raid).toEqual({ kind: 'bunk', sneaked: true, first: false });
    expect(slipPast(w)).toBeNull();
    expect([crawlOf(w).fight, raidOf(w).alert]).toEqual([null, 2]);
  });

  it('turns into the whole camp’s fight when striking brings full alert', () => {
    const w = raiding();
    raidOf(w).alert = 2;
    bunkAt(ctx, w, s([2, 6, 6, 1, 1]), here(ctx, w), bunk(w));
    expect(w.log.at(-1)).toBe(
      `2 × ${BRUISER} in their bunks are awake, but haven’t seen the party.`,
    );
    strikeFirst(ctx, w);
    expect(crawlOf(w).fight).toMatchObject({ key: null, count: 6, raid: { kind: 'alarm' } });
    expect(w.log.slice(-2)).toEqual([
      'Guns come out. The camp is up in arms.',
      'Shouts and engines: the whole camp is coming.',
    ]);
  });

  it('lets a patrol go by, or the sleepers lie', () => {
    const w = raiding();
    bunkAt(ctx, w, s([2, 6, 6, 1, 1]), here(ctx, w), bunk(w));
    expect(slipPast(w)).toBeNull();
    expect([crawlOf(w).fight, raidOf(w).alert]).toEqual([null, 0]);
    expect(w.log.at(-1)).toBe('The party slips past the bunks.');
    // The bunk slipped past is done with, so it isn't met again.
    expect(here(ctx, w).state.done).toContain(featureKey(0, bunk(w)));
    patrolCheck(ctx, w, s([1, 6, 6, 1, 1]));
    expect(slipPast(w)).toBeNull();
    expect(w.log.at(-1)).toBe('The patrol goes by.');
  });
});

describe('patrols', () => {
  it('come on the alert table’s odds, as many as the camp has left', () => {
    const w = raiding();
    patrolCheck(ctx, w, s([2]));
    expect(crawlOf(w).fight).toBeNull();
    patrolCheck(ctx, w, s([1, 6, 6, 1, 1]));
    expect(crawlOf(w).fight).toEqual({
      key: null,
      foes: jackals.foes,
      sentry: null,
      rung: null,
      count: 1,
      raid: { kind: 'patrol', sneaked: true, first: false },
    });
    expect(w.log.at(-1)).toBe(`A patrol, 1 × ${BRUISER}, haven’t seen the party.`);
    crawlOf(w).fight = null;
    raidOf(w).alert = 2;
    raidOf(w).pool = 2;
    patrolCheck(ctx, w, s([1, 3, 1, 1, 6, 6]));
    // Seen by an awake camp, the patrol's fight brings the rest of it.
    expect(crawlOf(w).fight).toMatchObject({ count: 2, raid: { kind: 'alarm' } });
    expect(w.log.slice(-3, -1)).toEqual([
      `A patrol, 2 × ${BRUISER}, see the party.`,
      'Guns come out. The camp is up in arms.',
    ]);
  });

  it('don’t come during a fight, in the vehicle, at full alert, or with no one left', () => {
    const fighting = raiding();
    crawlOf(fighting).fight = { key: null, foes: jackals.foes, sentry: null, rung: null, count: 1 };
    const riding = raiding();
    raidOf(riding).ride = { model: 'car', hp: 3, fuel: 1, fault: true };
    const up = raiding();
    raidOf(up).alert = 3;
    const empty = raiding();
    raidOf(empty).pool = 0;
    for (const w of [riding, up, empty]) {
      patrolCheck(ctx, w, scriptedRng([]));
      expect(crawlOf(w).fight).toBeNull();
    }
    patrolCheck(ctx, fighting, scriptedRng([]));
    expect(crawlOf(fighting).fight?.raid).toBeUndefined();
  });
});

describe('the camp’s alert', () => {
  it('rises a step for each thing that rouses it, and no further than full', () => {
    const w = raiding();
    raiseAlert(ctx, w, 'A dog barks.');
    expect(w.log.at(-1)).toBe('A dog barks. The camp is stirring.');
    raiseAlert(ctx, w, 'A can rattles.');
    raiseAlert(ctx, w, 'A shot rings out.');
    expect(w.log.slice(-2)).toEqual([
      'A shot rings out. The camp is up in arms.',
      'Shouts and engines: the whole camp is coming.',
    ]);
    const n = w.log.length;
    raiseAlert(ctx, w, 'More noise.');
    expect([raidOf(w).alert, w.log.length]).toEqual([3, n]);
    expect(ALERT_WORDS).toEqual(['asleep', 'stirring', 'awake', 'up in arms']);
  });

  it('waits behind a sentry gun, and comes for no one once there’s none to come or the vehicle’s gone', () => {
    const w = raiding();
    const sentry = { key: 'x', foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    crawlOf(w).fight = sentry;
    sound(ctx, w);
    expect(crawlOf(w).fight).toBe(sentry);
    const empty = raiding();
    raidOf(empty).pool = 0;
    sound(ctx, empty);
    const riding = raiding();
    raidOf(riding).ride = { model: 'car', hp: 3, fuel: 1, fault: true };
    sound(ctx, riding);
    expect([crawlOf(empty).fight, crawlOf(riding).fight]).toEqual([null, null]);
  });

  it('rises once for each camera that sees the party', () => {
    const w = raiding();
    const camera = { kind: 'camera' as const, at: { x: 0, y: 0 } };
    const h = here(ctx, w);
    cameraSees(ctx, w, h, [camera]);
    cameraSees(ctx, w, h, [camera]);
    cameraSees(ctx, w, h, [{ kind: 'cache', at: { x: 1, y: 0 }, loot: jackals.loot }]);
    expect(raidOf(w).alert).toBe(1);
    expect(w.log.at(-1)).toBe('A camera turns to follow the party. The camp is stirring.');
    expect(h.state.spotted).toContain('0:0,0:camera');
  });
});

describe('a raid’s vehicle and its record', () => {
  it('stands parked until it runs or is taken, and holds the party while defenders are left', () => {
    const w = raiding();
    expect([vehicleParked(crawlOf(w)), inVehicle(ctx, w)]).toEqual([true, null]);
    raidOf(w).ride = { model: 'car', hp: 3, fuel: 1, fault: true };
    expect(vehicleParked(crawlOf(w))).toBe(false);
    expect(inVehicle(ctx, w)).toBe('the party is in the vehicle: drive it to the rig, or leave it');
    raidOf(w).pool = 0;
    expect(inVehicle(ctx, w)).toBeNull();
    expect(vehicleParked({ raid: null })).toBe(false);
    expect(inVehicle(ctx, { ...w, crawl: null })).toBeNull();
    const ran = raiding();
    raidOf(ran).runnerAt = null;
    expect(vehicleParked(crawlOf(ran))).toBe(false);
  });

  it('notes the defenders left on the world, keeping what it knew', () => {
    const w = raiding();
    w.hideouts = {};
    raidOf(w).pool = 4;
    noteHideout(w, raidOf(w));
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 4, ran: false });
    raidOf(w).pool = 3;
    noteHideout(w, raidOf(w), { ran: true });
    noteHideout(w, raidOf(w));
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 3, ran: true });
  });
});

describe('the green hand', () => {
  it('sneaks worse than the lead', () => {
    const w = raiding({ ops: [lead(), operator('b', { skills: {} })] });
    expect(worstSneak(ctx, w).name).toBe('b');
  });
});

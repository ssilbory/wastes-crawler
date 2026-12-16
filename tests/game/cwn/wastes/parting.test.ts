import { describe, expect, it } from 'vitest';
import { jobBoard, takeJob } from '../../../../src/game/cwn/jobs/board.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { putOff } from '../../../../src/game/cwn/wastes/parting.ts';
import { driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { at, done } from '../jobs/helpers.ts';
import { nth } from '../combat/helpers.ts';
import { ctx, operator } from './helpers.ts';
import { crewOf, rng, withCaptive } from './passenger-helpers.ts';

const MIDWIFE = 'escort-midwife';

/** A crew with Amparo Reyes aboard, bound for Cul-de-Sac Seven. */
function escorting(n = 2) {
  const w = at(done(crewOf(n), 'job-razor'), 'sawtooth-market');
  expect(takeJob(ctx, w, rng(), MIDWIFE)).toBeNull();
  return w;
}

/** Ends a fight on foot the crew won, with each passenger left as given. */
function won(w: ReturnType<typeof crewOf>, left: Partial<Combatant>, seed = 'won') {
  w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  const b = beginFight(ctx, w, rng());
  for (const c of b.combatants) if (c.kind === 'passenger') Object.assign(c, left);
  b.winner = 'party';
  endFight(ctx, w, b, createRng(seed));
}

describe('putting a passenger off', () => {
  it('leaves a captive where the rig stands', () => {
    const w = withCaptive(crewOf(1));
    expect(putOff(ctx, w, 'captive-water-hauler')).toBeNull();
    expect(w.passengers).toEqual([]);
    expect(w.log.at(-1)).toBe('The crew leaves Captured water hauler behind.');
  });

  it('fails an escort’s job for good', () => {
    const w = escorting();
    expect(putOff(ctx, w, `escort-${MIDWIFE}`)).toBeNull();
    expect(w.passengers).toEqual([]);
    expect(w.quests[MIDWIFE]).toMatchObject({ status: 'failed', lost: true });
    expect(w.log.at(-1)).toBe(
      'A Midwife for the Cul-de-Sac has failed: Amparo Reyes was put off the rig.',
    );
    expect(takeJob(ctx, w, rng(), MIDWIFE)).toBe('Already taken.');
    expect(jobBoard(ctx, w, 'old-pilar').map((j) => j.id)).not.toContain(MIDWIFE);
  });

  it('waits on an encounter', () => {
    const w = withCaptive(crewOf(1));
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(putOff(ctx, w, 'captive-water-hauler')).toBe('deal with the encounter first');
  });
});

describe('passengers after a fight', () => {
  it('come to on 1 HP when only knocked out (CWN 2.5.6)', () => {
    const w = escorting();
    won(w, { status: 'down', hp: 0 });
    expect(w.passengers).toMatchObject([{ name: 'Amparo Reyes', hp: 1 }]);
  });

  it('keep their wounds, and come to on 1 HP from worse (CWN 2.5.1)', () => {
    const w = escorting();
    won(w, { hp: 3 });
    expect(nth(w.passengers, 0).hp).toBe(3);
    won(w, { hp: 2, status: 'fled' });
    expect(nth(w.passengers, 0).hp).toBe(2);
    won(w, { hp: 0, status: 'down' });
    expect(nth(w.passengers, 0).hp).toBe(1);
  });

  it('are stabilized by the crew’s medic, or die', () => {
    const tended = (heal: number | null) => {
      const w = withCaptive(crewOf(1));
      w.crew = [operator('op0', { skills: heal === null ? {} : { heal } })];
      won(w, { hp: 0, status: 'mortal' });
      return w;
    };
    const saved = tended(4);
    expect(nth(saved.passengers, 0).hp).toBe(1);
    expect(saved.log).toContain('op0 stabilizes Captured water hauler.');
    const lost = tended(null);
    expect(lost.passengers).toEqual([]);
    expect(lost.log).toContain('Captured water hauler dies of their wounds.');
    expect(lost.log).toContain('Captured water hauler is dead, and the rescue is lost.');
  });

  it('lose an escort’s job when the escort dies', () => {
    const w = escorting();
    won(w, { hp: 0, status: 'dead' });
    expect(w.passengers).toEqual([]);
    expect(w.quests[MIDWIFE]).toMatchObject({ status: 'failed', lost: true });
    expect(w.log).toContain('A Midwife for the Cul-de-Sac has failed: Amparo Reyes is dead.');
  });

  it('don’t keep a lost crew going', () => {
    const w = escorting(1);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(ctx, w, rng());
    nth(b.combatants, 0).status = 'dead';
    b.winner = 'enemy';
    endFight(ctx, w, b, rng());
    expect(w.over).toBe(true);
    expect(w.passengers).toHaveLength(1);
  });

  it('come through a parting volley with the crew, in the rig', () => {
    const w = escorting();
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(driveOff(ctx, w, rng())).toBeNull();
    expect(w.passengers).toHaveLength(1);
  });
});

describe('where passengers are in a fight', () => {
  const lineUp = (fromRig: boolean) => {
    const w = withCaptive(crewOf(1));
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: true, caught: false };
    return beginFight(ctx, w, rng(), fromRig).combatants.find((c) => c.kind === 'passenger');
  };

  it('is in the rig when it fights, else with the crew on foot', () => {
    expect(lineUp(true)).toMatchObject({ aboard: 'rig', driving: false, band: 'far' });
    expect(lineUp(false)).toMatchObject({
      id: 'captive-water-hauler',
      name: 'Captured water hauler',
      side: 'party',
      aboard: null,
      band: 'far',
      weapons: [],
      hp: 5,
      maxHp: 5,
    });
  });
});

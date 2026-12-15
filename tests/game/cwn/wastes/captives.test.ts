import { describe, expect, it } from 'vitest';
import { syncJobs } from '../../../../src/game/cwn/jobs/progress.ts';
import {
  captiveOf,
  dropLostCaptives,
  freeCaptive,
  freedWaiting,
  heldBy,
  partWithFreed,
  takeFreed,
} from '../../../../src/game/cwn/wastes/captives.ts';
import { beginFight, endFight, passBy } from '../../../../src/game/cwn/wastes/encounters.ts';
import { makeRoom } from '../../../../src/game/cwn/wastes/parting.ts';
import { crewLimit } from '../../../../src/game/cwn/wastes/world.ts';
import { ctx } from './helpers.ts';
import { crewOf, lineHolding, meetHolders, rng, withCaptive } from './passenger-helpers.ts';

const seats = crewLimit(ctx);
const hauler = captiveOf(ctx, 'water-hauler');
const clerk = captiveOf(ctx, 'gate-clerk');
const FREE = 'Captured water hauler is free and rides with the crew to Sawtooth Market.';

/** Fights the line holding a captive, to this end. */
function fight(w: ReturnType<typeof crewOf>, captive: string, end: object = { winner: 'party' }) {
  meetHolders(w, captive);
  const b = Object.assign(beginFight(ctx, w, rng()), end);
  endFight(ctx, w, b, rng());
}

describe('a captive held on the road (Sam’s call, Rescues)', () => {
  it('is freed by a win, into a seat, with their home on the map', () => {
    const w = crewOf(2);
    fight(w, 'water-hauler');
    expect(w.passengers).toEqual([
      {
        id: 'captive-water-hauler',
        kind: 'captive',
        source: 'water-hauler',
        name: 'Captured water hauler',
        npc: hauler.npc,
        hp: 5,
      },
    ]);
    expect(w.log).toContain(FREE);
    expect(w.explored['city-edge']).toContain('20,4');
  });

  it('stays held when the crew gets away, loses, or drives on', () => {
    for (const end of [
      { winner: 'party', escaped: true },
      { winner: 'enemy', escaped: true },
      { winner: 'enemy' },
    ]) {
      const w = crewOf(2);
      fight(w, 'water-hauler', end);
      expect(w.passengers).toEqual([]);
    }
    const w = crewOf(2);
    meetHolders(w, 'water-hauler');
    Object.assign(w.encounter as object, { hostile: false });
    expect(passBy(w)).toBeNull();
    expect(w.passengers).toEqual([]);
  });

  it('is never held twice at once', () => {
    const { line } = lineHolding('water-hauler');
    const w = crewOf(1);
    expect(heldBy(ctx, w, line)).toEqual(hauler);
    expect(heldBy(ctx, w, {})).toBeNull();
    w.freedCaptive = 'water-hauler';
    expect(heldBy(ctx, w, line)).toBeNull();
    w.freedCaptive = null;
    withCaptive(w);
    expect(heldBy(ctx, w, line)).toBeNull();
    fight(w, 'water-hauler');
    expect(w.passengers).toHaveLength(1);
  });
});

describe('a captive freed with no seat', () => {
  it('waits until the crew makes room, and one waiting already leaves', () => {
    const w = withCaptive(crewOf(seats - 1));
    freeCaptive(ctx, w, clerk);
    expect(freedWaiting(ctx, w)).toEqual(clerk);
    expect(w.log.at(-1)).toBe('Captured gate clerk is free, but the rig has no seat for them.');
    expect(takeFreed(ctx, w, rng())).toBe('the rig has no seat free');
    freeCaptive(ctx, w, captiveOf(ctx, 'rig-mechanic'));
    expect(w.log).toContain('Captured gate clerk thanks the crew and goes their own way.');
    w.position = { col: 5, row: 5 };
    expect(makeRoom(ctx, w, rng(), 'captive-water-hauler')).toBeNull();
    expect(w.freedCaptive).toBeNull();
    expect(w.passengers.map((p) => p.source)).toEqual(['rig-mechanic']);
    expect(w.explored['city-edge']).toContain('14,12');
    expect(makeRoom(ctx, w, rng(), 'nobody')).toBe('no one by that name is aboard');
  });

  it('keeps waiting while an over full rig still has no seat', () => {
    const w = withCaptive(withCaptive(crewOf(seats - 1)), 'rig-mechanic');
    w.position = { col: 5, row: 5 };
    freeCaptive(ctx, w, clerk);
    expect(makeRoom(ctx, w, rng(), 'captive-rig-mechanic')).toBeNull();
    expect(w.freedCaptive).toBe('gate-clerk');
    expect(makeRoom(ctx, w, rng(), 'captive-water-hauler')).toBeNull();
    expect(w.passengers.map((p) => p.source)).toEqual(['gate-clerk']);
  });

  it('leaves when another is freed into a seat that has come free', () => {
    const w = withCaptive(crewOf(seats - 1));
    freeCaptive(ctx, w, clerk);
    w.passengers = [];
    freeCaptive(ctx, w, captiveOf(ctx, 'rig-mechanic'));
    expect(w.freedCaptive).toBeNull();
    expect(w.passengers.map((p) => p.source)).toEqual(['rig-mechanic']);
  });

  it('can be sent on their way, and no one waits after that', () => {
    const w = crewOf(seats);
    freeCaptive(ctx, w, clerk);
    partWithFreed(ctx, w);
    expect([w.freedCaptive, w.passengers]).toEqual([null, []]);
    const { length } = w.log;
    partWithFreed(ctx, w);
    expect(w.log).toHaveLength(length);
    expect(takeFreed(ctx, w, rng())).toBe('no one is waiting');
  });
});

describe('a captive’s home', () => {
  it('pays into the rig and gives experience when the rig gets there', () => {
    const w = withCaptive(crewOf(2));
    w.position = { col: 14, row: 12 };
    syncJobs(ctx, w, rng());
    expect(w.passengers).toHaveLength(1);
    w.position = { col: 20, row: 4 };
    w.map = 'dead-suburbs';
    syncJobs(ctx, w, rng());
    expect(w.passengers).toHaveLength(1);
    w.map = 'city-edge';
    const { bullets, scrap } = w.stash;
    syncJobs(ctx, w, rng());
    expect(w.passengers).toEqual([]);
    expect(w.stash).toMatchObject({
      bullets: bullets + hauler.bullets,
      scrap: scrap + hauler.scrap,
    });
    expect(w.crew.map((o) => o.xp)).toEqual([1, 1]);
    expect(w.log.slice(-2)).toEqual([
      'Captured water hauler is home safe: Sawtooth Market pays 60 bullets and 10 scrap.',
      'The crew earns 1 experience for bringing a captured water hauler home.',
    ]);
  });

  it('may be where they were freed, seat or no seat', () => {
    const w = crewOf(1);
    w.position = { col: 20, row: 4 };
    fight(w, 'water-hauler');
    expect(w.passengers).toEqual([]);
    expect(w.log).toContain(FREE);
    const full = crewOf(seats);
    full.position = { col: 20, row: 4 };
    fight(full, 'water-hauler');
    expect(full.freedCaptive).toBe('water-hauler');
    full.crew = full.crew.slice(1);
    expect(takeFreed(ctx, full, rng())).toBeNull();
    expect([full.freedCaptive, full.passengers]).toEqual([null, []]);
  });

  it('can pay no experience', () => {
    const kind = { ...hauler, xp: 0 };
    const c = { ...ctx, content: { ...ctx.content, captives: [kind] } };
    const w = withCaptive(crewOf(1));
    w.position = { col: 20, row: 4 };
    syncJobs(c, w, rng());
    expect(w.crew.map((o) => o.xp)).toEqual([0]);
  });
});

describe('a captive the content no longer has', () => {
  it('is dropped from a save, aboard or waiting, and the rest stay', () => {
    const w = withCaptive(crewOf(1));
    w.passengers = [...w.passengers, { ...w.passengers[0], id: 'x', source: 'gone' } as never];
    w.freedCaptive = 'gone';
    dropLostCaptives(ctx, w);
    expect(w.passengers.map((p) => p.source)).toEqual(['water-hauler']);
    expect(w.freedCaptive).toBeNull();
    w.freedCaptive = 'gate-clerk';
    dropLostCaptives(ctx, w);
    expect(w.freedCaptive).toBe('gate-clerk');
  });
});

import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import type { Battle } from '../../../../src/game/cwn/combat/types.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import {
  afterRaidWin,
  alarmPlan,
  countLosses,
  rollRide,
  winRaid,
} from '../../../../src/game/cwn/crawl/raid-fight.ts';
import { raidCamp } from '../../../../src/game/cwn/crawl/raid-camp.ts';
import { bunkAt, raiseAlert } from '../../../../src/game/cwn/crawl/raid.ts';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { ctx } from '../wastes/helpers.ts';
import { byCamp, campOf, crawlOf, featuresOf, JACKALS, raidOf, raiding } from './raid-helpers.ts';

const rng = () => createRng('raid-fight');
const s = (faces: number[]) => scriptedThen(faces, rng());
const { hideout: jackals } = campOf();
const ids = (cs: readonly { id: string }[]) => cs.map((c) => c.id);
const foe = (i: number) => `veteran-gang-bruiser-${i}`;

/** The party in the whole camp's fight. */
function alarmed(): WastesWorld {
  const w = raiding();
  raidOf(w).alert = 2;
  raiseAlert(ctx, w, 'A shot.');
  return w;
}

/** Ends a battle with these foes beaten and the rest still up. */
function finish(w: WastesWorld, b: Battle, beaten: string[], winner: Battle['winner'] = 'party') {
  for (const c of b.combatants) if (beaten.includes(c.id)) c.status = 'dead';
  b.winner = winner;
  endCrawlFight(ctx, w, b, rng());
}

describe('the camp at full alert', () => {
  it('comes in fours, a runner among the first making for the vehicle', () => {
    expect(alarmPlan(ctx, alarmed())).toEqual({
      waves: [
        { round: 1, combatants: expect.any(Array) },
        { round: 3, combatants: expect.any(Array) },
      ],
      runner: { id: foe(0), round: 3, vehicle: 'motorcycle' },
    });
    const plan = alarmPlan(ctx, alarmed());
    expect(plan.waves?.map((x) => ids(x.combatants))).toEqual([
      [foe(0), foe(1), foe(2), foe(3)],
      [foe(4), foe(5)],
    ]);
  });

  it('sends no runner once the vehicle is gone, or when no one is left', () => {
    const ran = alarmed();
    raidOf(ran).runnerAt = null;
    expect(alarmPlan(ctx, ran).runner).toBeUndefined();
    const taken = alarmed();
    raidOf(taken).ride = { model: 'motorcycle', hp: 1, fuel: 1, fault: true };
    expect(alarmPlan(ctx, taken).runner).toBeUndefined();
    const none = alarmed();
    raidOf(none).pool = 0;
    expect(alarmPlan(ctx, none)).toEqual({ waves: [] });
  });

  it('begins as one fight, the later waves and the runner kept for their rounds', () => {
    const w = alarmed();
    const b = beginCrawlFight(ctx, w, rng());
    expect(ids(b.combatants).filter((id) => id.startsWith('veteran'))).toEqual([
      foe(0),
      foe(1),
      foe(2),
      foe(3),
    ]);
    expect(b.waves?.map((x) => [x.round, ids(x.combatants)])).toEqual([[3, [foe(4), foe(5)]]]);
    expect(b.runner).toEqual({ id: foe(0), round: 3, vehicle: 'motorcycle', away: false });
  });
});

describe('a reload in the middle of the camp’s fight', () => {
  it('rebuilds the same fight from the saved raid', () => {
    const w = alarmed();
    const b = beginCrawlFight(ctx, w, rng());
    const loaded = readWastesSlot(wastesWorldText(w));
    if (loaded.kind !== 'world') throw new Error('not a world');
    const again = beginCrawlFight(ctx, loaded.world, rng());
    expect(ids(again.combatants)).toEqual(ids(b.combatants));
    expect(again.waves?.map((x) => [x.round, ids(x.combatants)])).toEqual(
      b.waves?.map((x) => [x.round, ids(x.combatants)]),
    );
    expect(again.runner).toEqual(b.runner);
    expect(b.ground?.place).toBe('tunnel');
    expect(again.ground).toEqual(b.ground);
  });
});

describe('what a fight costs the camp', () => {
  it('takes the dead and fled off its pool, and the vehicle if the runner got away', () => {
    const w = alarmed();
    const b = beginCrawlFight(ctx, w, rng());
    const [a, c] = b.combatants.filter((x) => x.side === 'enemy');
    if (!a || !c) throw new Error('no foes');
    a.status = 'dead';
    c.status = 'fled';
    b.runner = { id: c.id, round: 3, vehicle: 'motorcycle', away: true };
    countLosses(w, raidOf(w), b);
    expect([raidOf(w).pool, raidOf(w).runnerAt]).toEqual([4, null]);
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 4, ran: true });
  });

  it('rouses the camp once a fight when anyone on the party’s side runs', () => {
    const w = raiding();
    const b = { combatants: [{ id: 'a', side: 'party', status: 'fled' }] } as unknown as Battle;
    countLosses(w, raidOf(w), b);
    expect(raidOf(w).alert).toBe(1);
    expect(w.log.at(-1)).toBe('Someone ran, and the noise carries. The camp is stirring.');
    raidOf(w).alert = 3;
    countLosses(w, raidOf(w), b);
    expect(raidOf(w).alert).toBe(3);
  });

  it('never counts below none', () => {
    const w = raiding();
    raidOf(w).pool = 1;
    const b = {
      combatants: [
        { id: 'x', side: 'enemy', kind: 'npc', status: 'dead' },
        { id: 'y', side: 'enemy', kind: 'npc', status: 'dead' },
        { id: 'z', side: 'enemy', kind: 'vehicle', status: 'destroyed' },
        { id: 'q', side: 'enemy', kind: 'npc', status: 'dead', spirit: true },
        { id: 'r', side: 'enemy', kind: 'npc', status: 'dead', fixed: true },
      ],
    } as unknown as Battle;
    countLosses(w, raidOf(w), b);
    expect(raidOf(w).pool).toBe(0);
  });
});

describe('fights in a raid', () => {
  it('strike first with a free round at a sleeping bunk', () => {
    const w = raiding();
    bunkAt(ctx, w, s([2, 6, 6, 1, 1]), here(ctx, w), featuresOf(w, 'foes')[0] as never);
    (crawlOf(w).fight as { raid: { first: boolean; sneaked: boolean } }).raid = {
      kind: 'bunk',
      sneaked: false,
      first: true,
    } as never;
    const b = beginCrawlFight(ctx, w, rng());
    expect([b.first, b.log[0]]).toEqual([
      'party',
      'The party strikes first, a free round before initiative.',
    ]);
  });

  it('won against a bunk, leave the camp short and the bunk done', () => {
    const w = raiding();
    bunkAt(ctx, w, s([2, 1, 1, 6, 6]), here(ctx, w), featuresOf(w, 'foes')[0] as never);
    const key = crawlOf(w).fight?.key as string;
    const b = beginCrawlFight(ctx, w, rng());
    finish(w, b, [foe(0), foe(1)]);
    expect([crawlOf(w).fight, raidOf(w).pool, raidOf(w).alert]).toEqual([null, 4, 1]);
    expect(here(ctx, w).state.done).toContain(key);
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 4, ran: false });
  });

  it('bring the whole camp after a sentry gun fight at full alert', () => {
    const w = raiding();
    raidOf(w).alert = 3;
    crawlOf(w).fight = { key: 'x', foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    const b = beginCrawlFight(ctx, w, rng());
    finish(w, b, [
      'sentry-rifle',
      ...b.combatants.filter((c) => c.side === 'enemy').map((c) => c.id),
    ]);
    expect(crawlOf(w).fight).toMatchObject({ count: 6, raid: { kind: 'alarm' } });
  });

  it('fall to the last defender: the camp is taken, its vehicle too if it never ran', () => {
    const w = alarmed();
    const b = beginCrawlFight(ctx, w, rng());
    b.waves = [];
    raidOf(w).pool = 4;
    finish(w, b, [foe(0), foe(1), foe(2), foe(3)]);
    expect(w.hideouts[JACKALS]).toEqual({ taken: true, defendersLeft: 0, ran: false });
    expect(raidOf(w).ride).toMatchObject({ model: 'motorcycle', fault: true });
    expect(w.log).toContain("The Chrome Jackals' camp is the party’s.");
    expect(w.log.at(-1)).toBe('The motorcycle is theirs, if it will run.');
  });

  it('pay no vehicle when the runner got away', () => {
    const w = alarmed();
    const b = beginCrawlFight(ctx, w, rng());
    b.waves = [];
    raidOf(w).pool = 4;
    const runner = b.combatants.find((c) => c.id === foe(0));
    (runner as { status: string }).status = 'fled';
    (b.runner as { away: boolean }).away = true;
    finish(w, b, [foe(1), foe(2), foe(3)]);
    expect(w.hideouts[JACKALS]).toEqual({ taken: true, defendersLeft: 0, ran: true });
    expect([raidOf(w).runnerAt, raidOf(w).ride]).toEqual([null, null]);
  });

  it('pay no vehicle wrecked in an earlier vehicle raid, and send no runner for it', () => {
    const w = byCamp();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 4, ran: false, wrecked: true };
    expect(raidCamp(ctx, w)).toBeNull();
    raidOf(w).alert = 2;
    raiseAlert(ctx, w, 'A shot.');
    const b = beginCrawlFight(ctx, w, rng());
    expect(b.runner).toBeUndefined();
    finish(w, b, [foe(0), foe(1), foe(2), foe(3)]);
    expect(w.hideouts[JACKALS]).toEqual({
      taken: true,
      defendersLeft: 0,
      ran: false,
      wrecked: true,
    });
    expect(raidOf(w).ride).toBeNull();
  });

  it('lost on foot, the party is beaten and the raid over', () => {
    const w = alarmed();
    const b = beginCrawlFight(ctx, w, rng());
    for (const c of b.combatants) if (c.side === 'party') c.status = 'down';
    b.winner = 'enemy';
    endCrawlFight(ctx, w, b, rng());
    expect(w.crawl).toBeNull();
    expect(w.hideouts[JACKALS]?.taken).toBe(false);
  });
});

describe('the camp falling', () => {
  it('pays loot and experience once, and the vehicle only while it stands', () => {
    const w = raiding();
    raidOf(w).pool = 0;
    raidOf(w).runnerAt = null;
    winRaid(ctx, w, rng());
    expect(raidOf(w).ride).toBeNull();
    expect(w.log).toContain("The party earns 1 experience for taking the Chrome Jackals' camp.");
    const n = w.log.length;
    afterRaidWin(ctx, w, rng(), {
      key: null,
      foes: jackals.foes,
      sentry: null,
      rung: null,
      count: 1,
    });
    expect(w.log.length).toBe(n);
  });

  it('rolls the stolen vehicle’s hit points and fuel', () => {
    expect(rollRide(ctx, s([2, 3]), 'car')).toEqual({
      model: 'car',
      hp: 6,
      fuel: 3 * 2 * (ctx.content.fuel.tankUnits.medium / ctx.content.travel.stepsPerDay),
      fault: true,
    });
  });
});

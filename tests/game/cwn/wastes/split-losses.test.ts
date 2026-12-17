import { describe, expect, it } from 'vitest';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { harm } from '../../../../src/game/cwn/crawl/hazards.ts';
import { enterSite, leaveSite } from '../../../../src/game/cwn/crawl/walk.ts';
import { jackIn, tiedToJack } from '../../../../src/game/cwn/net/session.ts';
import { passDay } from '../../../../src/game/cwn/wastes/day.ts';
import { passDays } from '../../../../src/game/cwn/wastes/rig-fights.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { afterLoss, loseOperator } from '../../../../src/game/cwn/wastes/losses.ts';
import { spendNight } from '../../../../src/game/cwn/wastes/night.ts';
import { driveTo, step } from '../../../../src/game/cwn/wastes/travel.ts';
import { travelTo } from '../../../../src/game/cwn/wastes/journey.ts';
import { driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { atSite, lead } from '../crawl/helpers.ts';
import { hacker, netCtx } from '../net/helpers.ts';
import { operator } from './helpers.ts';
import { withCaptive } from './passenger-helpers.ts';
import { away, calm, dice, fightTo, rough, splitCrew, thugs } from './split-helpers.ts';

const ids = (w: WastesWorld) => w.crew.map((o) => o.id);

describe('a party lost on foot', () => {
  it('leaves play with those at the rig, and its goods lost', () => {
    const w = splitCrew(['c'], { fuel: 3 });
    w.position = { col: 2, row: 1 };
    away(w).finds.scrap = 9;
    away(w).finds.cargo = [{ job: 'j', item: 'a box' }];
    const { scrap } = w.stash;
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead' });
    expect([ids(w), w.over, w.away, w.encounter]).toEqual([['c'], false, null, null]);
    expect([w.position, w.stash.bullets, w.stash.scrap, w.rig.spare]).toEqual([
      { col: 3, row: 2 },
      30,
      scrap,
      7,
    ]);
    expect(w.log.at(-1)).toBe(
      'What the party carried is lost, with a box. Play goes on at the rig.',
    );
  });

  it('brings the foes at the rig up at once', () => {
    const w = splitCrew(['c']);
    away(w).rigEncounter = thugs('rig');
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead' });
    expect(w.encounter).toEqual(thugs());
  });

  it('ends the game with no one at the rig', () => {
    const w = splitCrew([]);
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead', c: 'dead' });
    expect([w.over, w.crew]).toEqual([true, []]);
  });
});

describe('a party beaten with survivors', () => {
  it('is brought in on 1 HP after a day by those at the rig', () => {
    const w = splitCrew(['c']);
    w.stash.magic = [];
    const item = { item: 'x', identified: true, charges: null };
    away(w).finds.magic = [
      { ...item, uid: 'magic-1', linked: 'a' },
      { ...item, uid: 'magic-2', linked: null },
    ];
    away(w).finds.paydata = [
      { site: 's', value: 5, holder: 'a' },
      { site: 's', value: 6 },
    ];
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down' });
    expect([w.day, w.away, w.over, w.encounter]).toEqual([2, null, false, null]);
    expect(w.crew.map((o) => [o.id, o.hp])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 6],
    ]);
    expect(w.stash.bullets).toBe(30);
    // What's linked to a survivor, or on their deck, comes back with them.
    expect(w.stash.magic.map((m) => m.uid)).toEqual(['magic-1']);
    expect(w.stash.paydata.map((d) => d.value)).toEqual([5]);
    expect(w.log).toContain('Those at the rig spend the day bringing the beaten party in.');
  });

  it('waits until the rig’s own fight is won', () => {
    const w = splitCrew(['c']);
    away(w).rigEncounter = thugs('rig');
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down' });
    expect([w.encounter, away(w).beaten, w.day]).toEqual([thugs('rig'), true, 1]);
    fightTo(calm, w, 'party');
    expect([w.away, w.day]).toEqual([null, 2]);
  });

  it('is lost if those at the rig die before they can come', () => {
    const w = splitCrew(['c']);
    away(w).rigEncounter = thugs('rig');
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down' });
    fightTo(calm, w, 'enemy', { c: 'dead' });
    expect([w.over, w.log.at(-1)]).toEqual([true, 'The crew is lost in the wastes.']);
  });

  it('is lost with no one at the rig', () => {
    const w = splitCrew([]);
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down', c: 'down' });
    expect(w.over).toBe(true);
  });

  it('can die on the way in, of an infection', () => {
    const w = splitCrew(['c']);
    w.infected = ['a', 'b'];
    w.strain = { a: 99, b: 99 };
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down' });
    expect([ids(w), w.away, w.over]).toEqual([['c'], null, false]);
  });
});

describe('a fight lost at the rig', () => {
  it('lets thieves at it, and the party plays on', () => {
    const w = withCaptive(splitCrew(['c']));
    w.encounter = thugs('rig');
    fightTo(calm, w, 'enemy', { c: 'dead' });
    expect([ids(w), w.over, away(w).stayed, w.encounter]).toEqual([['a', 'b'], false, [], null]);
    expect([w.stash.bullets, w.rig.spare, away(w).bullets]).toEqual([15, 0, 60]);
    expect(away(w).lastNight?.event).toBe('robbed');
    expect(w.passengers).toHaveLength(1);
  });

  it('is lost the same way when a parting volley leaves no one there', () => {
    let seen = false;
    for (let i = 0; i < 200 && !seen; i++) {
      const w = splitCrew(['c']);
      w.crew = w.crew.map((o) => (o.id === 'c' ? { ...o, hp: 1 } : o));
      w.rig.hp = 1;
      w.encounter = { ...thugs('rig'), count: 6 };
      driveOff(calm, w, dice(`volley-${i}`));
      seen = !ids(w).includes('c');
      if (seen) expect([w.encounter, away(w).lastNight?.event]).toEqual([null, 'robbed']);
      // Only operators held it, so it's robbed in full.
      if (seen) expect([w.stash.bullets, w.rig.spare]).toEqual([15, 0]);
    }
    expect(seen).toBe(true);
  });
});

describe('a party lost to infection', () => {
  const sick = (stay = ['c']) => {
    const w = splitCrew(stay);
    w.infected = ['a', 'b'];
    w.strain = { a: 99, b: 99 };
    return w;
  };

  it('hands play over in the night, on a walk, or on the way out of a site', () => {
    const night = sick();
    expect(spendNight(calm, night, dice(), null)).toBeNull();
    expect([ids(night), night.away, night.day]).toEqual([['c'], null, 2]);
    const walk = sick();
    expect(step(calm, walk, { col: 2, row: 2 }, dice())).toBeNull();
    expect([ids(walk), walk.position]).toEqual([['c'], { col: 3, row: 2 }]);
    const trail: { col: number; row: number }[] = [];
    const drive = sick();
    expect(driveTo(calm, drive, { col: 1, row: 1 }, dice(), trail)).toBeNull();
    expect([trail, drive.position]).toEqual([[], { col: 3, row: 2 }]);
    const trip = sick();
    trip.steps = 8;
    expect(travelTo(calm, trip, { col: 1, row: 1 }, dice())).toBeNull();
    expect([ids(trip), trip.position]).toEqual([['c'], { col: 3, row: 2 }]);
    const out = atSite([lead(), operator('c')]);
    leaveRig(netCtx(), out, { stay: ['c'] });
    enterSite(netCtx(), out);
    Object.assign(out, { infected: ['a'], strain: { a: 99 } });
    if (out.crawl) out.crawl.minutes = 600;
    expect(leaveSite(netCtx(), out)).toBeNull();
    expect([ids(out), out.away, out.crawl]).toEqual([['c'], null, null]);
  });

  it('leaves those at the rig their own night, and their own rest', () => {
    const tired = () => {
      const w = sick();
      w.crew = w.crew.map((o) => ({ ...o, hp: 2 }));
      w.strain = { ...w.strain, c: 2 };
      return w;
    };
    const c = (w: WastesWorld) => [w.crew.map((o) => [o.id, o.hp]), w.strain.c];
    const quiet = tired();
    expect(spendNight(calm, quiet, dice(), null)).toBeNull();
    expect([c(quiet), quiet.encounter, quiet.away]).toEqual([[[['c', 3]], 1], null, null]);
    const raided = tired();
    expect(spendNight(rough, raided, dice(), null)).toBeNull();
    expect([c(raided), raided.away]).toEqual([[[['c', 2]], 2], null]);
    expect(raided.encounter).toMatchObject({ entry: 0, count: 2, hostile: true });
    expect(raided.encounter).not.toHaveProperty('group');
    expect(raided.log.at(-1)).toContain('come at the parked rig in the night.');
    const waiting = tired();
    away(waiting).rigEncounter = thugs('rig');
    passDay(rough, waiting, dice());
    expect([c(waiting), waiting.encounter]).toEqual([[[['c', 2]], 2], thugs()]);
  });

  it('does not stop the rig’s night when only those there are lost', () => {
    const w = splitCrew(['c']);
    Object.assign(w, { infected: ['c'], strain: { c: 99 } });
    passDay(calm, w, dice());
    expect([ids(w), away(w).stayed, away(w).nights]).toEqual([['a', 'b'], [], 1]);
  });

  it('leaves the rig to the foes there when no one is left to face them', () => {
    const w = splitCrew(['c']);
    Object.assign(w, { infected: ['c'], strain: { c: 99 } });
    away(w).rigEncounter = thugs('rig');
    passDays(calm, w, dice(), 1);
    expect([ids(w), w.encounter, away(w).rigEncounter]).toEqual([['a', 'b'], null, null]);
    expect([away(w).lastNight?.event, w.rig.spare]).toEqual(['robbed', 0]);
  });
});

describe('a party in a crawl site', () => {
  const ctx = netCtx();
  const inside = (ops = [lead(), operator('b', { skills: {} }), operator('c')]) => {
    const w = atSite(ops);
    expect(leaveRig(ctx, w, { stay: ['c'] })).toBeNull();
    expect(enterSite(ctx, w)).toBeNull();
    return w;
  };
  const fight = (
    w: WastesWorld,
    winner: 'party' | 'enemy',
    fallen: Record<string, 'dead' | 'down'>,
  ) => {
    const line = calm.content.maps[0]?.encounters[0];
    if (!w.crawl || !line) throw new Error('no site');
    w.crawl.fight = { key: null, foes: line, sentry: null, rung: null, count: 1 };
    const b = beginCrawlFight(ctx, w, dice());
    expect(b.combatants.some((c) => c.id === 'c')).toBe(false);
    for (const c of b.combatants)
      if (fallen[c.id]) Object.assign(c, { status: fallen[c.id], hp: 0 });
      else if (c.side === 'enemy' && winner === 'party') c.status = 'dead';
    b.winner = winner;
    endCrawlFight(ctx, w, b, dice());
  };

  it('keeps what it wins to carry, not in the rig', () => {
    const w = inside();
    expect(w.log.at(-1)).toBe('The party goes into Test Site.');
    const before = { carried: away(w).bullets, rig: w.stash.bullets };
    fight(w, 'party', {});
    expect(away(w).bullets).toBeGreaterThan(before.carried);
    expect(w.stash.bullets).toBe(before.rig);
  });

  it('is brought out by those at the rig when beaten, or leaves them to it when dead', () => {
    const w = inside();
    fight(w, 'enemy', { a: 'down', b: 'down' });
    expect([w.crawl, w.away, w.day, w.over]).toEqual([null, null, 2, false]);
    const dead = inside();
    fight(dead, 'enemy', { a: 'dead', b: 'dead' });
    expect([ids(dead), dead.crawl, dead.away, dead.over]).toEqual([['c'], null, null, false]);
  });

  it('is gone when the last of it dies of a wound', () => {
    const w = inside([lead(), operator('c')]);
    w.frail = [{ id: 'a', tried: false }];
    harm(ctx, w, dice(), 'a', 99);
    expect([ids(w), w.crawl, w.away]).toEqual([['c'], null, null]);
  });

  it('can’t leave a lone hacker to walk away from the jack', () => {
    const w = atSite([hacker(), operator('c')]);
    leaveRig(ctx, w, { stay: ['c'] });
    enterSite(ctx, w);
    if (!w.crawl) throw new Error('no site');
    w.crawl.at = { x: 2, y: 0 };
    expect(jackIn(ctx, w, 'c', { wireless: null, remote: false })).toBe(
      'they aren’t with the crew',
    );
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: true })).toBe(
      'a remote link needs a cable and a kit',
    );
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBeNull();
    expect(tiedToJack(w)).toBe('h is jacked in: jack out first');
  });

  it('becomes its hacker left behind once the rest are dead', () => {
    const w = atSite([hacker(), lead(), operator('c')]);
    leaveRig(ctx, w, { stay: ['c'] });
    enterSite(ctx, w);
    if (!w.crawl) throw new Error('no site');
    w.crawl.hacker = { id: 'h', level: 0, at: { x: 2, y: 0 } };
    loseOperator(w, 'a');
    expect(afterLoss(w)).toBe(false);
    expect(w.log.at(-1)).toBe('h is all that’s left of the party.');
    expect(w.crawl.hacker).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { enterSite } from '../../../../src/game/cwn/crawl/walk.ts';
import { passDay } from '../../../../src/game/cwn/wastes/day.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { leaveProblem, leaveRig, rejoinRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { nightAmbush } from '../../../../src/game/cwn/wastes/night-ambush.ts';
import { partyGuards, presentGuards, rigGuards } from '../../../../src/game/cwn/wastes/party.ts';
import { passDays } from '../../../../src/game/cwn/wastes/rig-fights.ts';
import { driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { atSite, crawlCtx } from '../crawl/helpers.ts';
import { CORP, ELITE, guardIds, guardOf, withGuard } from './guard-helpers.ts';
import { withCaptive } from './passenger-helpers.ts';
import { away, calm, crewOut, dice, fightTo, rough, splitCrew, thugs } from './split-helpers.ts';

/** The crew out with guard g, who goes or stays as told, once the crew has split. */
const guarded = (stay: string[], patch: Parameters<typeof withGuard>[2] = {}) =>
  splitCrew(stay, {}, withGuard(crewOut(), 'g', patch));
const ids = (gs: { id: string }[]) => gs.map((g) => g.id);
/** Guard g alone at the rig, this many elites strong, with foes waiting there. */
function alone(n: number, patch: Parameters<typeof withGuard>[2] = { type: ELITE }): WastesWorld {
  const crew = crewOut();
  const names = Array.from({ length: n }, (_, i) => `g${i}`);
  for (const id of names) withGuard(crew, id, patch);
  crew.stash.bullets = 5000;
  const w = splitCrew(names, { bullets: 60 }, crew);
  away(w).rigEncounter = thugs('rig');
  return w;
}

describe('guards when the crew splits', () => {
  it('stay or go as they are told, and are named either way', () => {
    const w = withGuard(withGuard(crewOut(), 'g'), 'h');
    expect(leaveRig(calm, w, { stay: ['c', 'h'] })).toBeNull();
    expect([ids(partyGuards(w)), ids(rigGuards(w)), ids(presentGuards(w))]).toEqual([
      ['g'],
      ['h'],
      ['g'],
    ]);
    expect(w.log.at(-1)).toContain('with c, h.');
    expect(w.log.at(-1)).toContain('a, b, g.');
    // Guards fire their own ammunition, so only the operators share the bullets.
    expect(away(w).bullets).toBe(60);
    w.encounter = thugs('rig');
    expect(ids(presentGuards(w))).toEqual(['h']);
    w.encounter = null;
    expect(rejoinRig(calm, w, dice())).toBeNull();
    expect([ids(partyGuards(w)), ids(rigGuards(w))]).toEqual([
      ['g', 'h'],
      ['g', 'h'],
    ]);
  });

  it('can’t be the only ones to go', () => {
    const w = withGuard(crewOut(), 'g');
    expect(leaveProblem(calm, w, { stay: ['a', 'b', 'c'] })).toBe('someone has to go');
    expect(leaveProblem(calm, w, { stay: ['g'] })).toBeNull();
    expect(leaveProblem(calm, w, { stay: ['b', 'c'], fuel: 5 })).toBe('take from 0 to 4 fuel');
    expect(leaveProblem(calm, w, { stay: ['b', 'c', 'g'], fuel: 3 })).toBe('take from 0 to 2 fuel');
    expect(leaveProblem(calm, withCaptive(w), { stay: ['captive-water-hauler'] })).not.toBeNull();
  });
});

describe('guards on watch at the parked rig', () => {
  it('roll their skill bonus against the foes’ Sneak', () => {
    const w = crewOut();
    const watch = (guard: number) =>
      nightAmbush(rough, w, scriptedRng([1, 1, 3, 4, guard, 4]), {}, [1]);
    // A thug sneaks on 7 + 0 or 1; a guard on 8 beats it, and on 3 doesn't.
    expect(watch(6)?.seen).not.toBe(watch(1)?.seen);
  });

  it('keep the thieves off, and bring the foes to a fight', () => {
    const w = guarded(['g'], { type: ELITE });
    const before = w.stash.bullets;
    passDay(rough, w, dice());
    expect(away(w).rigEncounter).toMatchObject({ group: 'rig' });
    expect(away(w).lastNight?.event).toBe('attacked');
    // Only the living and the wage have gone.
    expect(w.log.some((l) => l.startsWith('Thieves'))).toBe(false);
    expect(w.stash.bullets).toBeLessThanOrEqual(before);
  });
});

describe('guards alone at the rig', () => {
  it('fight by themselves, and put the bullets and scrap by', () => {
    const w = alone(3);
    const { bullets } = w.stash;
    passDays(calm, w, dice(), 0);
    expect([w.encounter, away(w).rigEncounter]).toEqual([null, null]);
    expect(away(w).lastNight).toMatchObject({
      event: 'attacked',
      entry: 0,
      guards: { result: 'won', fell: [], ran: [] },
    });
    expect(w.stash.bullets).toBeGreaterThan(bullets);
    expect(away(w).bullets).toBe(60);
    expect(w.foes).toMatchObject({ 'npc:unaffiliated-street-thug': { beaten: 1 } });
    expect(w.log.at(-1)).toMatch(/^g0, g1, g2 beat Unaffiliated Street Thug at the rig/);
  });

  it('lose the rig to thieves when they’re beaten, the dead and the fled gone', () => {
    const w = alone(1, { hp: 1 });
    away(w).rigEncounter = { ...thugs('rig'), count: 20 };
    const { bullets } = w.stash;
    passDays(calm, w, dice(), 0);
    const last = away(w).lastNight;
    expect(last).toMatchObject({ event: 'robbed', entry: 0, bullets: bullets / 4 });
    expect(last?.guards?.result).toBe('lost');
    expect([...(last?.guards?.fell ?? []), ...(last?.guards?.ran ?? [])]).toEqual(['g0']);
    expect([guardIds(w), w.stash.bullets, w.over]).toEqual([[], (bullets * 3) / 4, false]);
    expect(w.log).toContainEqual(
      expect.stringMatching(/^g0 lost the rig to Unaffiliated Street Thug\. (Dead|Ran): g0\.$/),
    );
  });

  it('see off foes who can’t finish it, with nothing won or lost', () => {
    const w = alone(1);
    // Two machines with nothing to fight with stand there until they give up.
    const npc = calm.data.npcs.find((n) => n.id === 'unaffiliated-street-thug');
    if (!npc) throw new Error('no thug');
    const tough = { ...npc, hp: 1e6, morale: 12, weapons: [], soak: 0 };
    const c = {
      ...calm,
      data: { ...calm.data, npcs: calm.data.npcs.map((n) => (n.id === npc.id ? tough : n)) },
    };
    const { bullets } = w.stash;
    passDays(c, w, dice(), 0);
    expect(away(w).lastNight).toMatchObject({ event: 'attacked', guards: { result: 'stalled' } });
    expect([w.stash.bullets, guardIds(w)]).toEqual([bullets, ['g0']]);
    expect(w.log.at(-1)).toBe('g0 held the rig until Unaffiliated Street Thug gave up.');
  });

  it('wait for the party’s own fight, and bring it in if it’s beaten', () => {
    const w = alone(3);
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down', c: 'down' });
    expect([w.away, w.over, w.day]).toEqual([null, false, 2]);
    expect(w.crew.map((o) => o.hp)).toEqual([1, 1, 1]);
    expect(w.log).toContain('Those at the rig spend the day bringing the beaten party in.');
  });

  it('bring a beaten party in even if they leave unpaid that morning', () => {
    const w = alone(1);
    away(w).rigEncounter = null;
    Object.assign(w.stash, { bullets: 0, scrap: 0 });
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down', c: 'down' });
    expect([w.away, w.over, guardIds(w)]).toEqual([null, false, []]);
  });

  it('can’t play on without an operator', () => {
    const w = alone(3);
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead', c: 'dead' });
    expect([w.over, w.crew]).toEqual([true, []]);
  });

  it('leave it to thieves if they left unpaid before the foes got in', () => {
    const w = alone(1);
    w.passengers = [];
    const { bullets } = w.stash;
    passDays(calm, w, dice(), 0);
    expect(away(w).lastNight).toMatchObject({ event: 'robbed', bullets: bullets / 2 });
  });
});

describe('guards at the rig with an operator', () => {
  it('fight on alone if a parting volley kills everyone else there', () => {
    const w = withGuard(withGuard(splitCrew(['c']), 'g', { post: 'rig', type: ELITE }), 'p');
    w.rig.hp = 1;
    w.crew = w.crew.map((o) => (o.id === 'c' ? { ...o, hp: 1 } : o));
    w.encounter = { ...thugs('rig'), count: 40 };
    const volleys = Array.from({ length: 300 }, (_, i) => {
      const end = structuredClone(w);
      driveOff(calm, end, dice(`volley ${i}`));
      return end;
    });
    // Some volley kills c and spares the elite.
    const end = volleys.find((v) => v.away?.lastNight?.guards);
    if (!end) throw new Error('no volley left the guard alone');
    expect(end.crew.map((o) => o.id)).toEqual(['a', 'b']);
    expect(end.encounter).toBeNull();
    expect(end.away?.rigEncounter).toBeNull();
    expect(end.over).toBe(false);
  });
});

describe('a rig lost with a guard there', () => {
  /** Operator c and guard g at the rig, with 30 bullets, 9 scrap, 10 spare fuel and a 10 tank. */
  const held = (patch: Parameters<typeof withGuard>[2] = {}) => {
    const w = guarded(['c', 'g'], patch);
    Object.assign(w.stash, { bullets: 30, scrap: 9 });
    Object.assign(w.rig, { spare: 10, fuel: 10 });
    w.encounter = thugs('rig');
    return w;
  };
  const left = (w: WastesWorld) => [w.stash.bullets, w.stash.scrap, w.rig.spare, w.rig.fuel];
  const HALF = [23, 7, 5, 7.5];
  /** Volleys at a rig about to fail until one ends as asked. */
  const volley = (w: WastesWorld, ended: (end: WastesWorld) => boolean) => {
    w.rig.hp = 1;
    for (let i = 0; i < 400; i++) {
      const end = structuredClone(w);
      driveOff(calm, end, dice(`volley ${i}`));
      if (ended(end)) return end;
    }
    throw new Error('no volley ended so');
  };
  const weak = (w: WastesWorld, id: string) => {
    w.crew = w.crew.map((o) => (o.id === id ? { ...o, hp: 1 } : o));
    return w;
  };

  it.each(['dead', 'fled', 'up'] as const)('is robbed of half as much, the guard %s', (status) => {
    const w = held();
    const b = beginFight(calm, w, dice());
    for (const c of b.combatants) {
      if (c.id === 'c') Object.assign(c, { status: 'dead', hp: 0 });
      if (c.id === 'g') c.status = status;
    }
    b.winner = 'enemy';
    endFight(calm, w, b, dice());
    expect(left(w)).toEqual(HALF);
    expect(away(w).lastNight).toMatchObject({ event: 'robbed', fuel: 7.5, bullets: 7, scrap: 2 });
    expect(w.log).toContain('Thieves strip the rig of 7.5 fuel, 7 bullets, and 2 scrap.');
  });

  it('is robbed of half as much when a parting volley kills all there', () => {
    const w = weak(held({ hp: 1 }), 'c');
    w.encounter = { ...thugs('rig'), count: 6 };
    const end = volley(w, (v) => v.crew.length === 2 && guardIds(v).length === 0);
    expect(left(end)).toEqual(HALF);
    expect([end.encounter, away(end).rigEncounter]).toEqual([null, null]);
  });

  it('is robbed of half as much when the volley killed the guard and the fight went on', () => {
    const w = held({ hp: 1 });
    const end = volley(w, (v) => v.encounter?.caught === true && guardIds(v).length === 0);
    // Saved and loaded between the two.
    const back = parseWastesWorld(wastesWorldText(end)) as WastesWorld;
    fightTo(calm, back, 'enemy', { c: 'dead' });
    expect(left(back)).toEqual(HALF);
  });
});

describe('guards with a party that’s beaten', () => {
  it('come in with its survivors, unless they ran', () => {
    const w = splitCrew(['c'], {}, withGuard(withGuard(crewOut(), 'g'), 'h'));
    w.stash.bullets = 1000;
    w.encounter = thugs();
    const b = fightTo(calm, w, 'enemy', { a: 'down', b: 'down', g: 'down' });
    expect(b.combatants.map((c) => c.id).slice(0, 4)).toEqual(['a', 'b', 'g', 'h']);
    expect(w.away).toBeNull();
    expect(guardOf(w, 'g').hp).toBe(1);
    expect(guardOf(w, 'h').hp).toBe(5);
  });

  it('are gone when no operator of it lives', () => {
    const w = splitCrew(['c', 'r'], {}, withGuard(withGuard(crewOut(), 'g'), 'r', { type: CORP }));
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead' });
    expect([guardIds(w), w.over]).toEqual([['r'], false]);
    expect(w.log).toContain('Gone with the party: g.');
  });
});

describe('guards in a site', () => {
  it('fight beside the walkers, and come back as hurt as they ended', () => {
    const w = withGuard(atSite(), 'g');
    expect(enterSite(crawlCtx, w)).toBeNull();
    const { crawl } = w;
    if (!crawl) throw new Error('not inside');
    crawl.fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    const b = beginCrawlFight(crawlCtx, w, dice());
    const g = b.combatants.find((c) => c.id === 'g');
    if (!g) throw new Error('the guard stayed out');
    expect(g).toMatchObject({ kind: 'npc', side: 'party', aboard: null, band: 'close' });
    g.hp = 2;
    b.winner = 'party';
    endCrawlFight(crawlCtx, w, b, dice());
    expect(guardOf(w, 'g').hp).toBe(2);
  });
});

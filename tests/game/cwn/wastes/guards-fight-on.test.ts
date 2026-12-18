import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import type { Battle } from '../../../../src/game/cwn/combat/types.ts';
import { passDay } from '../../../../src/game/cwn/wastes/day.ts';
import { beginFight, endFight, passBy } from '../../../../src/game/cwn/wastes/encounters.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { ELITE, guardIds, guardOf, withGuard } from './guard-helpers.ts';
import { away, calm, crewOut, dice, splitCrew, thugs } from './split-helpers.ts';

/** Operator c and guard g, an elite, at the rig, with foes there. */
function held(): WastesWorld {
  const w = splitCrew(['c', 'g'], {}, withGuard(crewOut(), 'g', { type: ELITE }));
  w.stash.bullets = 1000;
  w.encounter = thugs('rig');
  return w;
}

/** The fight at hand, lost or won, its combatants ending as `ends` says. */
function lose(w: WastesWorld, ends: Record<string, Partial<Battle['combatants'][number]>>): void {
  const b = beginFight(calm, w, dice());
  for (const c of b.combatants) Object.assign(c, ends[c.id]);
  b.winner = 'enemy';
  endFight(calm, w, b, dice('after'));
}

describe('guards left standing at the rig when its last operator dies', () => {
  it('fight the foes on by themselves', () => {
    const w = held();
    const { bullets } = w.stash;
    lose(w, { c: { status: 'dead', hp: 0 } });
    expect(w.crew.map((o) => o.id)).toEqual(['a', 'b']);
    expect([w.encounter, away(w).rigEncounter, w.over]).toEqual([null, null, false]);
    expect(away(w).lastNight).toMatchObject({ event: 'attacked', guards: { result: 'won' } });
    expect(w.stash.bullets).toBeGreaterThan(bullets);
    expect(w.log.some((l) => l.startsWith('Thieves'))).toBe(false);
  });

  it('fight on even if they were down, as they would after a parting volley', () => {
    const w = held();
    lose(w, { c: { status: 'dead', hp: 0 }, g: { status: 'down', hp: 0 } });
    expect(away(w).lastNight?.guards).toBeDefined();
  });

  it('leave a rig to be robbed if an operator there lives', () => {
    const w = held();
    lose(w, { c: { status: 'down', hp: 0 } });
    expect(away(w).lastNight).toMatchObject({ event: 'robbed' });
    expect(away(w).lastNight?.guards).toBeUndefined();
    expect(guardIds(w)).toEqual(['g']);
  });

  it('are not there to fight on if they died too, and the rig is robbed', () => {
    const w = held();
    lose(w, { c: { status: 'dead', hp: 0 }, g: { status: 'dead', hp: 0 } });
    expect(away(w).lastNight).toMatchObject({ event: 'robbed' });
    expect(guardIds(w)).toEqual([]);
  });
});

describe('walking on past foes who mean no harm', () => {
  /** Guards alone at the rig, or no one, with foes there, and friendly ones met by the party. */
  function waiting(guards: number): WastesWorld {
    const crew = crewOut();
    const ids = Array.from({ length: guards }, (_, i) => `g${i}`);
    for (const id of ids) withGuard(crew, id, { type: ELITE });
    crew.stash.bullets = 1000;
    const w = splitCrew(ids, {}, crew);
    away(w).rigEncounter = thugs('rig');
    w.encounter = { ...thugs(), hostile: false };
    return w;
  }

  it('starts the guards’ fight waiting at the rig', () => {
    const w = waiting(2);
    expect(passBy(calm, w, dice())).toBeNull();
    expect(w.log).toContain('The party walks on.');
    expect(away(w).rigEncounter).toBeNull();
    expect(away(w).lastNight).toMatchObject({ event: 'attacked', guards: { result: 'won' } });
  });

  it('lets the foes rob a rig with no one left there', () => {
    const w = waiting(0);
    expect(passBy(calm, w, dice())).toBeNull();
    expect(away(w).rigEncounter).toBeNull();
    expect(away(w).lastNight).toMatchObject({ event: 'robbed' });
  });
});

describe('a guard’s uses of Haste', () => {
  /** A fight won by the crew with guard g, who used Haste this many times in it. */
  function hasted(w: WastesWorld, uses: number): void {
    w.encounter = thugs();
    const b = beginFight(calm, w, dice());
    for (const c of b.combatants) {
      if (c.side === 'enemy') Object.assign(c, { status: 'dead', hp: 0 });
      if (c.id === 'g' && uses > 0) c.dayUses = { haste: (c.dayUses['haste'] ?? 0) + uses };
    }
    b.winner = 'party';
    endFight(calm, w, b, dice('after'));
  }

  it('count up through the day’s fights and are gone by morning', () => {
    const w = withGuard(crewOut(), 'g');
    hasted(w, 0);
    expect(guardOf(w, 'g').dayUses).toBeUndefined();
    hasted(w, 1);
    expect(guardOf(w, 'g').dayUses).toEqual({ haste: 1 });
    hasted(w, 2);
    expect(guardOf(w, 'g').dayUses).toEqual({ haste: 3 });
    const back = parseWastesWorld(wastesWorldText(w)) as WastesWorld;
    expect(guardOf(back, 'g').dayUses).toEqual({ haste: 3 });
    passDay(calm, back, dice());
    expect(guardOf(back, 'g').dayUses).toBeUndefined();
  });
});

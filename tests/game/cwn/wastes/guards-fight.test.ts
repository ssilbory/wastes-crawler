import { describe, expect, it } from 'vitest';
import { NPC_STRAIN_MAX } from '../../../../src/rules/cwn/injury.ts';
import { suggestCampPlan } from '../../../../src/game/cwn/wastes/camp-plan.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { castHealInjury } from '../../../../src/game/cwn/wastes/magic.ts';
import { spendNight } from '../../../../src/game/cwn/wastes/night.ts';
import { everyPatient } from '../../../../src/game/cwn/wastes/patients.ts';
import { weighEncounter } from '../../../../src/game/cwn/wastes/threat.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { ELITE, guardIds, guardOf, withGuard } from './guard-helpers.ts';
import { withCaptive } from './passenger-helpers.ts';
import { calm, crewOut, dice, fightTo, splitCrew, thugs } from './split-helpers.ts';

const meet = (w = withGuard(crewOut(), 'g')) => {
  w.encounter = thugs();
  return w;
};

describe('a guard in a fight', () => {
  it('stands after the operators and before the passengers, as hurt and strained as they are', () => {
    const w = meet(withGuard(withCaptive(withGuard(crewOut(), 'g', { hp: 3, strain: 4 })), 'h'));
    const b = beginFight(calm, w, dice());
    expect(b.combatants.slice(0, 6).map((c) => c.id)).toEqual([
      'a',
      'b',
      'c',
      'g',
      'h',
      'captive-water-hauler',
    ]);
    expect(b.combatants.find((c) => c.id === 'g')).toMatchObject({
      name: 'g',
      kind: 'npc',
      side: 'party',
      hp: 3,
      maxHp: 5,
      spareRounds: null,
      morale: 7,
      strain: { taken: 0, room: NPC_STRAIN_MAX - 4 },
    });
    expect(new Set(b.combatants.map((c) => c.id)).size).toBe(b.combatants.length);
  });

  it('rides in the rig, and never takes the wheel', () => {
    const w = meet();
    const b = beginFight(calm, w, dice(), true);
    expect(b.combatants.find((c) => c.id === 'g')).toMatchObject({ aboard: 'rig', driving: false });
    expect(beginFight(calm, w, dice()).combatants.find((c) => c.id === 'g')?.aboard).toBeNull();
  });

  it('counts in the win odds readout', () => {
    const odds = (w = crewOut(['a'])) => {
      w.encounter = { ...thugs(), count: 6 };
      return nth(weighEncounter(calm, w, 40), 0).winRate;
    };
    const elites = withGuard(withGuard(crewOut(['a']), 'g', { type: ELITE }), 'h', { type: ELITE });
    expect(odds(elites)).toBeGreaterThan(odds());
  });
});

describe('a guard after a fight', () => {
  it('who was dying is stabilized by the crew’s medic, with no Frailty', () => {
    const ends = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const w = meet(withGuard(crewOut(), 'g', {}));
      const a = nth(w.crew, 0);
      a.skills = { ...a.skills, heal: 1 };
      const b = beginFight(calm, w, dice());
      for (const c of b.combatants) {
        if (c.id === 'g') Object.assign(c, { status: 'mortal', hp: 0, mortalRounds: 1 });
        else if (c.side === 'enemy') Object.assign(c, { status: 'dead', hp: 0 });
      }
      b.winner = 'party';
      endFight(calm, w, b, createRng(`medic ${i}`));
      expect(w.frail).toEqual([]);
      ends.add(guardIds(w).length > 0 ? `saved on ${guardOf(w, 'g').hp}` : 'died');
      expect(w.log.some((l) => l === 'g is dead.')).toBe(guardIds(w).length === 0);
    }
    expect([...ends].sort()).toEqual(['died', 'saved on 1']);
  });

  it('who was dying dies with no medic to tend them', () => {
    const w = meet();
    const b = beginFight(calm, w, dice());
    Object.assign(b.combatants.find((c) => c.id === 'g') as object, { status: 'mortal', hp: 0 });
    b.winner = 'party';
    endFight(calm, w, b, dice());
    expect(guardIds(w)).toEqual([]);
    expect(w.log).toContain('g dies of their wounds.');
  });

  it('who ran comes back if the crew won or got away, and not if it lost', () => {
    const end = (winner: 'party' | 'enemy', escaped: boolean) => {
      const w = meet(splitCrew(['c'], {}, withGuard(crewOut(), 'g')));
      w.stash.bullets = 500;
      const b = beginFight(calm, w, dice());
      Object.assign(b.combatants.find((c) => c.id === 'g') as object, { status: 'fled', hp: 2 });
      Object.assign(b, { winner, escaped });
      endFight(calm, w, b, dice());
      return guardIds(w);
    };
    expect(end('party', false)).toEqual(['g']);
    expect(end('enemy', true)).toEqual(['g']);
    expect(end('enemy', false)).toEqual([]);
  });

  it('keeps the Strain healing cost them', () => {
    const w = meet(withGuard(crewOut(), 'g', { strain: 1 }));
    const b = beginFight(calm, w, dice());
    Object.assign(b.combatants.find((c) => c.id === 'g') as object, {
      strain: { taken: 2, room: 7 },
      hp: 4,
    });
    b.winner = 'party';
    endFight(calm, w, b, dice());
    expect(guardOf(w, 'g')).toMatchObject({ hp: 4, strain: 3 });
  });

  it('takes no share of the crew’s bullets', () => {
    const shots = (w: ReturnType<typeof crewOut>) => {
      w.encounter = thugs();
      fightTo(calm, w, 'enemy');
      return w.stash.bullets;
    };
    expect(shots(withGuard(crewOut(), 'g'))).toBe(shots(crewOut()));
  });
});

describe('healing a guard between fights', () => {
  const medic = () => {
    const w = withGuard(crewOut(), 'g', { hp: 1 });
    const a = nth(w.crew, 0);
    a.skills = { ...a.skills, heal: 2 };
    a.inventory = [...a.inventory, { kind: 'gear', id: 'kit-medkit', quantity: 1 }];
    return w;
  };

  it('is the camp medic’s work, for a point of Strain', () => {
    const w = withCaptive(withGuard(medic(), 'h'));
    w.stash.bullets = 1000;
    expect(suggestCampPlan(calm, w)['a']).toBe('patch');
    expect(spendNight(calm, w, dice(), { a: 'patch', b: 'sleep', c: 'sleep' })).toBeNull();
    const { hp } = guardOf(w, 'g');
    // A point from the night, and the rest from the kit.
    expect(hp).toBeGreaterThan(2);
    expect([guardOf(w, 'h').hp, guardOf(w, 'h').strain]).toEqual([5, 0]);
  });

  it('reaches those with the group being played, up to their Strain limit', () => {
    const w = splitCrew(['c'], {}, withGuard(medic(), 'h', { strain: NPC_STRAIN_MAX }));
    guardOf(w, 'g').post = 'rig';
    expect(everyPatient(calm, w).map((p) => [p.id, p.room])).toEqual([
      ['a', expect.any(Number)],
      ['b', expect.any(Number)],
      ['h', 0],
    ]);
  });

  it('can be a Heal Injury, which has no Frailty of theirs to lift', () => {
    const w = medic();
    const a = nth(w.crew, 0);
    a.prepared = ['heal-injury'];
    w.effort = { a: 2 };
    expect(castHealInjury(calm, w, dice(), 'a', 'g')).toBeNull();
    expect(guardOf(w, 'g')).toMatchObject({ strain: 1 });
    expect(guardOf(w, 'g').hp).toBeGreaterThan(1);
    guardOf(w, 'g').strain = NPC_STRAIN_MAX;
    expect(castHealInjury(calm, w, dice(), 'a', 'g')).toBe("g can't bear more System Strain");
    expect(castHealInjury(calm, w, dice(), 'a', 'nobody')).toBe('no such operator');
    const split = splitCrew(['c'], {}, w);
    guardOf(split, 'g').post = 'rig';
    expect(castHealInjury(calm, split, dice(), 'a', 'g')).toBe('g is with the rig');
  });
});

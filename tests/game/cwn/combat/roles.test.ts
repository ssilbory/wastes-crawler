import { describe, expect, it } from 'vitest';
import type { FoeRoles } from '../../../../src/data/schemas/cwn/index.ts';
import { checkMorale } from '../../../../src/game/cwn/combat/morale.ts';
import { giveRoles, roleOf } from '../../../../src/game/cwn/combat/roles.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Foe roles; vendor/cwn-srd/ 5.2.1.
const ground = { place: 'street' as const, spots: [] };
const chief = { fights: 'shooter' as const, leads: true };

describe('foe roles', () => {
  const roles: FoeRoles = {
    npcs: { captain: { leader: 'shooter' }, brute: 'rusher' },
    creatures: { chief: { leader: 'rusher' } },
    machines: { hound: 'shooter' },
    rungs: { kane: { leader: 'rusher' } },
  };
  const from = (from: 'npc' | 'creature' | 'machine' | 'sentry', id: string, patch = {}) =>
    foe(id, { look: { from, id }, ...patch });

  it('come from the content: by kind and id, and a boss’s by its rung', () => {
    const list = [
      from('npc', 'captain'),
      from('npc', 'brute'),
      from('creature', 'chief'),
      from('machine', 'hound'),
      from('sentry', 'brute'),
      from('npc', 'captain', { boss: true }),
      foe('plain'),
      from('npc', 'captain', { side: 'party' }),
    ];
    const later = from('npc', 'brute');
    const b = battle(list, { waves: [{ round: 3, combatants: [later] }] });
    giveRoles(b, roles, 'kane');
    expect(list.map((c) => c.role)).toEqual([
      { fights: 'shooter', leads: true },
      { fights: 'rusher', leads: false },
      { fights: 'rusher', leads: true },
      { fights: 'shooter', leads: false },
      undefined,
      { fights: 'rusher', leads: true },
      undefined,
      undefined,
    ]);
    expect(later.role).toEqual({ fights: 'rusher', leads: false });
    // A rung with no line of its own leaves the boss with its stat block's.
    const boss = from('npc', 'captain', { boss: true });
    giveRoles(battle([boss]), roles, 'nowhere');
    expect(boss.role).toEqual(chief);
    const plain = from('npc', 'captain', { boss: true });
    giveRoles(battle([plain]), roles);
    expect(plain.role).toEqual(chief);
  });

  it('make a group’s leader lead, by their own part or their weapons, whatever the content says', () => {
    const list = [
      from('npc', 'brute', { leads: true }),
      from('npc', 'captain', { leads: true }),
      foe('blade', { leads: true, weapons: [knife()] }),
    ];
    giveRoles(battle(list), roles);
    expect(list.map((c) => c.role)).toEqual([
      { fights: 'rusher', leads: true },
      { fights: 'shooter', leads: true },
      { fights: 'rusher', leads: true },
    ]);
  });

  it('are otherwise read from their weapons: only blades make a rusher', () => {
    expect(roleOf(foe('g', { weapons: [knife()] })).fights).toBe('rusher');
    expect(roleOf(foe('g', { weapons: [knife(), weapon()] })).fights).toBe('shooter');
    expect(roleOf(foe('g', { weapons: [] })).fights).toBe('shooter');
    expect(roleOf(foe('g', { role: chief }))).toBe(chief);
  });
});

describe('when a leader falls', () => {
  const gang = (n: number, patch: Partial<Combatant> = {}) => [
    foe('boss', { name: 'Razor', role: chief, ...patch }),
    ...Array.from({ length: n }, (_, i) => foe(`g${i}`, { morale: 6 })),
  ];
  const on = (list: Combatant[], patch: Partial<Battle> = {}) =>
    battle([fighter('a'), ...list], { ground, ...patch });
  const checks = (b: Battle) => b.log.filter((l) => l.includes('check their morale'));

  it('the rest check Morale once, with one roll for a first death as well', () => {
    const list = gang(4, { status: 'dead' });
    const b = on(list);
    checkMorale(b, scriptedRng([3, 4]));
    expect(b.log).toEqual([
      'The foes check their morale with Razor down (7).',
      ...[0, 1, 2, 3].map((i) => `g${i} breaks and runs.`),
    ]);
    checkMorale(b, scriptedRng([1, 1]));
    expect(checks(b).length).toBe(2);
  });

  it('the check is besides those of 5.2.1, and comes once a fight', () => {
    const list = gang(6);
    const b = on(list);
    nth(list, 1).status = 'dead';
    checkMorale(b, scriptedRng([1, 1]));
    nth(list, 0).status = 'mortal';
    checkMorale(b, scriptedRng([1, 1]));
    expect(checks(b)).toEqual([
      'The foes check their morale (2).',
      'The foes check their morale with Razor down (2).',
    ]);
    // Up again and down again, or with a second leader, there is no other.
    nth(list, 2).role = chief;
    nth(list, 2).status = 'dead';
    checkMorale(b, scriptedRng([]));
    expect(checks(b).length).toBe(2);
  });

  it('there is none for one who ran, with no one left to check, or off the ground', () => {
    const fled = on(gang(4, { status: 'fled' }));
    checkMorale(fled, scriptedRng([]));
    expect(checks(fled)).toEqual([]);
    const last = on(gang(1, { status: 'mortal' }));
    nth(last.combatants, 2).status = 'fled';
    last.moraleChecked = { firstDeath: true, halfDown: true };
    checkMorale(last, scriptedRng([]));
    expect(checks(last)).toEqual([]);
    const road = on(gang(4, { status: 'mortal' }));
    delete road.ground;
    checkMorale(road, scriptedRng([]));
    expect(checks(road)).toEqual([]);
  });

  it('a wave’s leader is its own, and the opening group’s is theirs', () => {
    const wave = [
      foe('w0', { name: 'Sergeant', role: chief, status: 'mortal' }),
      ...[1, 2, 3].map((i) => foe(`w${i}`, { morale: 12 })),
    ];
    const arrived = [
      { ids: wave.map((c) => c.id), round: 2, checks: { firstDeath: false, halfDown: false } },
    ];
    const b = on([...gang(3), ...wave], { arrived });
    checkMorale(b, scriptedRng([2, 2]));
    expect(b.log).toEqual(['The reinforcements check their morale with Sergeant down (4).']);
  });
});

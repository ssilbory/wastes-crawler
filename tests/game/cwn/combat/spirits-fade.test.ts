import { describe, expect, it } from 'vitest';
import { loadWastes } from '../../../../src/data/cwn.ts';
import type { Creature } from '../../../../src/data/schemas/cwn/index.ts';
import { act } from '../../../../src/game/cwn/combat/actions.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import { autoTurn, settle } from '../../../../src/game/cwn/combat/ai.ts';
import { creatureGroup } from '../../../../src/game/cwn/combat/creatures.ts';
import { answerRoadExit, escape } from '../../../../src/game/cwn/combat/driving.ts';
import { hurt } from '../../../../src/game/cwn/combat/harm.ts';
import { endTurn } from '../../../../src/game/cwn/combat/round.ts';
import { spiritCombatant } from '../../../../src/game/cwn/combat/spirits.ts';
import type { Battle, Combatant, SummonKit } from '../../../../src/game/cwn/combat/types.ts';
import { board, vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, foe, weapon } from './helpers.ts';
import { caster, high, low, s as dice } from './spell-helpers.ts';

// vendor/cwn-srd/ 6.2.3, 6.2.4; Sam's call, Chrome Wastes summoners: a summoner's spirits fade when
// the summoner dies or runs, and a downed foe counts as dead.
const caller = loadWastes().creatures.find((c) => c.id === 'spirit-caller') as Creature;
const callerSide = () => {
  const [sister, ...spirits] = creatureGroup(cwn, rules, caller, 0, 'close');
  return { sister: sister as Combatant, spirits };
};
const car = (id: string, side: Combatant['side'], patch: Partial<Combatant> = {}) => {
  const stats = vehicleStats(cwn, rules.vehicles, { model: 'car', fittings: [], weapons: [] });
  return { ...vehicleCombatant(cwn, stats, [], stats.hp, id, id, side), ...patch };
};
const statuses = (cs: readonly Combatant[]) => cs.map((c) => c.status);
const fades = (b: Battle) => b.log.filter((l) => l.includes('fade'));
const FADED = ['Spirit Caller 1’s spirits fade with their summoner.'];

describe('a foe summoner’s spirits', () => {
  it('fade when it is killed, in one line, and the fight is won at once', () => {
    const { sister, spirits } = callerSide();
    const gun = weapon({ hit: 20, damage: { count: 9, sides: 8, modifier: 0 } });
    const a = fighter('a', { weapons: [gun] });
    const b = battle([a, sister, ...spirits]);
    attack(b, high, a, gun, sister);
    expect(sister.status).toBe('dead');
    settle(b, high);
    expect(statuses(spirits)).toEqual(['destroyed', 'destroyed']);
    expect(fades(b)).toEqual(FADED);
    expect(b.winner).toBe('party');
  });

  it('fade when it is only downed, with no one to stabilize it', () => {
    const { sister, spirits } = callerSide();
    const b = battle([fighter('a'), sister, ...spirits]);
    hurt(b, high, sister, sister.hp, true);
    expect(sister.status).toBe('down');
    settle(b, high);
    expect(statuses(spirits)).toEqual(['destroyed', 'destroyed']);
    expect([fades(b), b.winner]).toEqual([FADED, 'party']);
  });

  it('leave when its Morale breaks, at once and not an action later', () => {
    const { sister, spirits } = callerSide();
    sister.morale = 2;
    const b = battle([fighter('a'), foe('g', { status: 'dead' }), sister, ...spirits]);
    settle(b, high);
    expect(statuses([sister, ...spirits])).toEqual(['fled', 'fled', 'fled']);
    expect([fades(b), b.winner]).toEqual([FADED, 'party']);
  });

  it('leave when fear or Compulsion drives it off', () => {
    const scared = callerSide();
    scared.sister.morale = 2;
    const mage = caster(['emotion']);
    const b = battle([mage, scared.sister, ...scared.spirits]);
    // A failed save, then the highest Morale roll.
    act(b, dice([1, 6, 6]), {
      kind: 'cast',
      actor: 'm',
      spell: 'emotion',
      target: scared.sister.id,
    });
    expect(scared.sister.status).toBe('fled');
    settle(b, high);
    expect([statuses(scared.spirits), b.winner]).toEqual([['fled', 'fled'], 'party']);

    const compelled = callerSide();
    compelled.sister.spell.compelled = 'flee';
    const c = battle([fighter('a'), compelled.sister, ...compelled.spirits], { turn: 'enemy' });
    autoTurn(c, high, compelled.sister);
    expect([statuses(compelled.spirits), fades(c), c.winner]).toEqual([
      ['fled', 'fled'],
      FADED,
      'party',
    ]);
  });

  it('leave other foes to fight on, and spirits of a summoner still up alone', () => {
    const { sister, spirits } = callerSide();
    const [other, ...theirs] = creatureGroup(cwn, rules, caller, 1, 'close');
    const g = foe('g');
    const b = battle([fighter('a'), sister, ...spirits, other as Combatant, ...theirs, g]);
    sister.status = 'fled';
    b.moraleChecked = { firstDeath: true, halfDown: true };
    settle(b, high);
    settle(b, high);
    expect(statuses([...theirs, g])).toEqual(['up', 'up', 'up']);
    expect([fades(b), b.winner]).toEqual([FADED, null]);
  });

  it('leave when its vehicle gets away or it is left at a wreck', () => {
    const away = callerSide();
    const t = car('t', 'enemy', { band: 'extreme' });
    board(t, [away.sister]);
    const b = battle([fighter('a'), t, away.sister, ...away.spirits]);
    escape(b, t);
    settle(b, high);
    expect([statuses(away.spirits), fades(b), b.winner]).toEqual([
      ['fled', 'fled'],
      FADED,
      'party',
    ]);

    const left = callerSide();
    Object.assign(left.sister, { hp: 500, maxHp: 500 });
    const [wreck, rest] = [car('w', 'enemy'), car('r', 'enemy')];
    board(wreck, [left.sister]);
    const driver = foe('d');
    board(rest, [driver]);
    const c = battle([fighter('a'), wreck, left.sister, ...left.spirits, rest, driver]);
    hurt(c, high, wreck, wreck.hp, false);
    expect(left.sister.status).toBe('fled');
    settle(c, high);
    expect([statuses(left.spirits), fades(c), c.winner]).toEqual([['fled', 'fled'], FADED, null]);
  });
});

describe('a crew summoner’s spirits', () => {
  const wolf = { id: 'wolf', name: 'wolf', form: 'physical-form-i', powers: ['violent-will'] };
  const crew = (patch: Partial<Combatant> = {}) => {
    const kit = { ...(callerSide().sister.summon as SummonKit) };
    const sid = fighter('s', { name: 'Sid', level: 3, summon: kit, ...patch });
    return { sid, spirit: spiritCombatant(wolf, sid, kit, 'sp', null, true, 1) };
  };

  it('stay while the summoner is only downed', () => {
    for (const status of ['mortal', 'stable', 'down'] as const) {
      const { sid, spirit } = crew({ status });
      const b = battle([sid, fighter('a'), spirit, foe('g')]);
      settle(b, high);
      expect([spirit.status, fades(b)]).toEqual(['up', []]);
    }
  });

  it('are destroyed when the summoner dies of their wounds as a round ends', () => {
    const { sid, spirit } = crew({ status: 'mortal', mortalRounds: 5, fellRound: 1 });
    const b = battle([sid, fighter('a'), spirit, foe('g')], {
      round: 7,
      first: 'party',
      turn: 'enemy',
    });
    endTurn(b);
    expect([sid.status, spirit.status]).toEqual(['dead', 'destroyed']);
    expect(fades(b)).toEqual(["Sid's wolf spirit fades with its summoner."]);
  });

  it('leave the fight, unhurt, when the summoner is driven off', () => {
    const { sid, spirit } = crew();
    sid.spell.compelled = 'flee';
    const b = battle([sid, fighter('a'), spirit, foe('g')]);
    autoTurn(b, low, sid);
    expect([sid.status, spirit.status, spirit.hp]).toEqual(['fled', 'fled', spirit.maxHp]);
    expect(b.winner).toBeNull();
  });

  it('leave beside the rig when it drives away with the summoner', () => {
    const { sid, spirit } = crew();
    const v = car('v', 'party', { band: 'far' });
    board(v, [sid]);
    const t = car('t', 'enemy', { status: 'destroyed' });
    const b = battle([v, sid, spirit, t, foe('g')]);
    answerRoadExit(b, true);
    settle(b, high);
    expect([sid.status, spirit.status, b.winner, b.escaped]).toEqual([
      'fled',
      'fled',
      'enemy',
      true,
    ]);
  });

  it('are banished as uncontrolled while the summoner is down (6.2.4)', () => {
    const { sid, spirit } = crew({ status: 'down' });
    const { sister } = callerSide();
    const b = battle([sid, fighter('a'), spirit, sister], { turn: 'enemy' });
    expect(
      act(b, dice([6, 5, 3, 3, 1, 1]), { kind: 'banish', actor: sister.id, spirit: spirit.id }),
    ).toBeNull();
    expect(spirit.hp).toBeLessThan(spirit.maxHp);
  });
});

import { describe, expect, it } from 'vitest';
import type { CrawlSentry, Creature, Npc } from '../../../../src/data/schemas/cwn/index.ts';
import { creatureGroup } from '../../../../src/game/cwn/combat/creatures.ts';
import {
  guardCombatant,
  machineCombatant,
  npcCombatant,
  passengerCombatant,
} from '../../../../src/game/cwn/combat/foes.ts';
import { operatorCombatant } from '../../../../src/game/cwn/combat/setup.ts';
import { battleOnFoot } from '../../../../src/game/cwn/combat/waves.ts';
import { sentryCombatant } from '../../../../src/game/cwn/crawl/fight.ts';
import { cwn, rules } from '../fixture.ts';
import { ctx, operator } from '../wastes/helpers.ts';
import { battle, fighter, foe, nth } from './helpers.ts';

const npc = cwn.npcs.find((n) => n.id === 'gang-member') as Npc;
const creature = (id: string) => ctx.content.creatures.find((c) => c.id === id) as Creature;
const person = { id: 'p', name: 'Pat', hp: 5, strain: 0, dayUses: {} };

describe('what a combatant was built from', () => {
  it('is kept on people, the crew’s guards and passengers included', () => {
    const look = { from: 'npc', id: 'gang-member' };
    expect(npcCombatant(cwn, npc, 3, 'close').look).toEqual(look);
    expect(guardCombatant(cwn, npc, person, 'close').look).toEqual(look);
    expect(passengerCombatant(cwn, npc, person, 'close').look).toEqual(look);
  });

  it('is kept on creatures and zombies, under a boss’s own name too, and not on their spirits', () => {
    const [zombie] = creatureGroup(cwn, rules, creature('cannibal-zombie'), 0, 'close');
    expect(zombie?.look).toEqual({ from: 'creature', id: 'cannibal-zombie' });
    const [boss, spirit] = creatureGroup(cwn, rules, creature('spirit-caller'), 0, 'close', {
      id: 'boss',
      name: 'The Caller',
    });
    expect([boss?.id, boss?.look]).toEqual(['boss', { from: 'creature', id: 'spirit-caller' }]);
    expect(spirit?.kind).toBe('spirit');
    expect(spirit?.look).toBeUndefined();
  });

  it('is kept on machines and sentry guns, and not needed on operators', () => {
    const machine = nth(ctx.content.machines, 0);
    expect(machineCombatant(cwn, rules.drones, machine, 0, 'close').look).toEqual({
      from: 'machine',
      id: machine.id,
    });
    const sentry = nth<CrawlSentry>(ctx.crawl.sentries, 0);
    expect(sentryCombatant(cwn, sentry).look).toEqual({ from: 'sentry', id: sentry.id });
    expect(operatorCombatant(cwn, rules, operator('rook'), 'close').look).toBeUndefined();
  });
});

describe('a fight on foot', () => {
  const car = foe('car', { kind: 'vehicle' });
  const people = () => [fighter('a'), foe('t')];

  it('has no vehicle in it, wrecked or not', () => {
    expect(battleOnFoot(battle(people()))).toBe(true);
    expect(battleOnFoot(battle([...people(), car]))).toBe(false);
    expect(battleOnFoot(battle([...people(), { ...car, status: 'destroyed' }]))).toBe(false);
  });

  it('has none on the way either', () => {
    const wave = (combatants: ReturnType<typeof people>) => ({ waves: [{ round: 3, combatants }] });
    expect(battleOnFoot(battle(people(), wave([foe('w')])))).toBe(true);
    expect(battleOnFoot(battle(people(), wave([foe('w'), car])))).toBe(false);
  });

  it('is still one with a runner’s vehicle parked nearby, which takes no part in it', () => {
    const runner = { id: 't', round: 3, vehicle: 'Truck' };
    expect(battleOnFoot(battle(people(), { runner: { ...runner, away: false } }))).toBe(true);
  });
});

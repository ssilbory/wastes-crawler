import { describe, expect, it } from 'vitest';
import { loadWastes } from '../../../../src/data/cwn.ts';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { closeIn, engage } from '../../../../src/game/cwn/combat/engage.ts';
import { machineCombatant } from '../../../../src/game/cwn/combat/foes.ts';
import { bestPrey } from '../../../../src/game/cwn/combat/targeting.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';

const roachLine = nth(
  loadWastes().machines.filter((m) => m.id === 'feral-roach'),
  0,
);
const roach = (band: Combatant['band'] = 'close') =>
  machineCombatant(cwn, rules.drones, roachLine, 0, band);

describe('melee engage (Sam’s call: Melee engage)', () => {
  it('pulls the weakest operator in close into melee and bites the same turn', () => {
    const r = roach();
    const a = fighter('a');
    const weak = fighter('weak', { hp: 3 });
    const b = battle([a, weak, r], { turn: 'enemy' });
    autoTurn(b, scriptedRng([15, 1]), r);
    expect(b.log).toEqual([
      'Feral Roach 1 moves in to melee range.',
      'Feral Roach 1 closes with weak.',
      'Feral Roach 1 hits weak with Bite for 1.',
    ]);
    expect([r.band, weak.band, a.band]).toEqual(['melee', 'melee', 'close']);
    expect(weak.hp).toBe(2);
  });

  it('bites the operator already in melee and pulls no one else', () => {
    const r = roach();
    const near = fighter('near', { band: 'melee' });
    const weak = fighter('weak', { hp: 3 });
    const b = battle([near, weak, r], { turn: 'enemy' });
    autoTurn(b, scriptedRng([15, 2]), r);
    expect(b.log).toEqual([
      'Feral Roach 1 moves in to melee range.',
      'Feral Roach 1 hits near with Bite for 2.',
    ]);
    expect(weak.band).toBe('close');
  });

  it('closes in from far with both moves, and has no action left to bite', () => {
    const r = roach('far');
    const a = fighter('a', { cover: true });
    const b = battle([a, r], { turn: 'enemy' });
    autoTurn(b, scriptedRng([]), r);
    expect(b.log).toEqual([
      'Feral Roach 1 moves in to close range.',
      'Feral Roach 1 moves in to melee range.',
      'Feral Roach 1 closes with a.',
    ]);
    expect(a).toMatchObject({ band: 'melee', cover: false });
  });

  it('closes again with its Move from the melee band when its prey has pulled back', () => {
    const r = roach('melee');
    const a = fighter('a');
    const b = battle([a, r], { turn: 'enemy' });
    autoTurn(b, scriptedRng([15, 1]), r);
    expect(b.log).toEqual([
      'Feral Roach 1 closes with a.',
      'Feral Roach 1 hits a with Bite for 1.',
    ]);
    expect(r).toMatchObject({ moveUsed: true, mainUsed: true });
  });

  it('closes in with the Main as a second move once the Move is spent', () => {
    const r = roach('melee');
    r.moveUsed = true;
    const b = battle([fighter('a'), r]);
    expect(closeIn(b, r)).toBe(true);
    expect(r.mainUsed).toBe(true);
  });

  it('can’t close in bolted down, aboard, snared, or with no action left', () => {
    const a = fighter('a');
    for (const patch of [
      { fixed: true },
      { moveUsed: true, mainUsed: true },
      { aboard: 'van' },
    ] as Partial<Combatant>[]) {
      const r = Object.assign(roach('melee'), patch);
      expect(closeIn(battle([a, r]), r)).toBe(false);
    }
    const snared = roach('melee');
    snared.spell.snared = true;
    expect(closeIn(battle([a, snared]), snared)).toBe(false);
    expect(a.band).toBe('close');
  });

  it('leaves gunmen, the crew, and foes with no prey in reach where they are', () => {
    const a = fighter('a');
    const gunman = foe('g', { band: 'melee', weapons: [weapon()] });
    expect(engage(battle([a, gunman]), gunman)).toBe(false);
    const brawler = foe('u', { band: 'melee', weapons: [knife({ id: 'unarmed-attack' })] });
    expect(engage(battle([a, brawler]), brawler)).toBe(false);
    const crew = fighter('c', { band: 'melee', weapons: [knife()] });
    expect(engage(battle([crew, foe('t')]), crew)).toBe(false);
    const r = roach('melee');
    const far = fighter('far', { band: 'far' });
    const rider = fighter('rider', { aboard: 'rig' });
    const ghost = fighter('ghost', { spirit: { form: 'spirit' } as Combatant['spirit'] });
    const b = battle([far, rider, ghost, r], { turn: 'enemy' });
    expect(engage(b, r)).toBe(false);
    autoTurn(b, scriptedRng([]), r);
    expect(b.log).toEqual([]);
  });

  it('picks the prey its best melee weapon scores highest on', () => {
    const r = roach('melee');
    r.weapons = [knife({ damage: { count: 1, sides: 4, modifier: 0 } }), ...r.weapons];
    const tough = fighter('tough', { hp: 20 });
    const weak = fighter('weak', { hp: 2 });
    expect(bestPrey(battle([tough, weak, r]), r)?.id).toBe('weak');
    expect(bestPrey(battle([weak, tough, r]), r)?.id).toBe('weak');
  });
});

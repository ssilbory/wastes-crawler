import { describe, expect, it } from 'vitest';
import type { AttackOdds, OddsNote } from '../../../src/game/cwn/combat/odds.ts';
import { oddsText, percent } from '../../../src/render/foot/odds-text.ts';

const odds = (patch: Partial<AttackOdds> = {}): AttackOdds => ({
  hit: 0.55,
  headShot: 0,
  damage: { min: 3, max: 14, dice: [{ count: 1, sides: 12, modifier: 2 }] },
  shock: 0,
  notes: [],
  ...patch,
});
const notes = (...list: OddsNote[]) => oddsText([odds({ notes: list })])?.notes;

describe('odds in words', () => {
  it('rounds to a percent, never to certain or to none', () => {
    expect([0, 0.001, 0.554, 0.999, 1].map(percent)).toEqual([0, 1, 55, 99, 100]);
  });

  it('gives the chance, the dice, and the range', () => {
    expect(oddsText([])).toBeNull();
    expect(oddsText([odds()])).toEqual({
      hit: '55%',
      dice: '1d12+2',
      range: '3 to 14',
      notes: [],
    });
    const fixed = odds({ damage: { min: 2, max: 2, dice: [] } });
    expect(oddsText([fixed])?.range).toBe('2');
  });

  it('adds up the guns one order fires', () => {
    const two = oddsText([odds({ hit: 0.4 }), odds()]);
    expect(two).toMatchObject({ hit: '40 to 55%', dice: '1d12+2 + 1d12+2', range: '3 to 28' });
  });

  it('says what a miss still does, and the chance of a head shot', () => {
    expect(oddsText([odds({ shock: 2, headShot: 0.05 })])?.notes).toEqual([
      'miss still deals 2',
      '5% to kill outright',
    ]);
  });

  it('leaves out what a miss does when there can be none', () => {
    expect(oddsText([odds({ hit: 1, shock: 2 })])).toMatchObject({ hit: '100%', notes: [] });
  });

  it('puts every note in plain words', () => {
    const damage = { count: 2, sides: 6, modifier: 0 };
    expect(notes({ kind: 'aura', damage: 3 })).toEqual(['its aura may deal you 3 first']);
    expect(notes({ kind: 'shock-burst', damage, shock: 2 })).toEqual(['Shock Burst adds 2d6']);
    const blade = odds({ shock: 1, notes: [{ kind: 'shock-burst', damage, shock: 2 }] });
    expect(oddsText([blade])?.notes).toEqual([
      'miss still deals 1',
      'Shock Burst adds 2d6, or 2 to a miss',
    ]);
    expect(notes({ kind: 'disrupt-save' })).toEqual(['it may save against Disrupt']);
    expect(notes({ kind: 'half-damage' })).toEqual(['bullets do half damage to it']);
    expect(notes({ kind: 'shielded', by: ['Mara', 'Ives'], chance: 0.4 })).toEqual([
      '40% that Mara or Ives takes it instead',
    ]);
    expect(notes({ kind: 'guarded', by: 'Wolf' })).toEqual([
      'Wolf would take a Traumatic Hit for it',
    ]);
    expect(notes({ kind: 'armor', armor: 4 })).toEqual(['Armor takes 4 off']);
  });
});

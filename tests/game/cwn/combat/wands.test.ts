import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import type { WandKit } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe } from './helpers.ts';
import { high, prep } from './spell-helpers.ts';

// vendor/cwn-srd/ 6.4.3; Sam's calls, Chrome Wastes magic items.
const wand = (spell: string, charges = 2): WandKit => ({
  uid: 'magic-1',
  name: 'Wand',
  spell: prep(spell),
  level: 3,
  charges,
});

describe('a wand in a fight', () => {
  it('fires its spell for a charge and the Main action, at the wand’s level', () => {
    const a = fighter('a', { wands: [wand('blast')] });
    const g = foe('g', { hp: 30, maxHp: 30 });
    const b = battle([a, g]);
    const fire = { kind: 'wand' as const, actor: 'a', wand: 0, target: 'g' };
    expect(whyNot(b, { ...fire, wand: 5 })).toBe('no such wand');
    expect(whyNot(b, { ...fire, target: 'a' })).toBe('cast it at a foe');
    expect(act(b, high, fire)).toBeNull();
    expect(a.wands[0]?.charges).toBe(1);
    expect(g.hp).toBeLessThan(30);
    expect(b.log).toContain('a fires Wand at g.');
    expect(whyNot(b, fire)).toBe('the Main action is spent');
    a.mainUsed = false;
    a.wands = [wand('blast', 0)];
    expect(whyNot(b, fire)).toBe('the wand is spent');
  });

  it('heals with the wielder’s Heal, on themselves too; not from the wheel', () => {
    const a = fighter('a', { hp: 1, maxHp: 30, wands: [wand('heal-injury')], skills: { heal: 1 } });
    a.strain = { taken: 0, room: 5 };
    const b = battle([a, foe('g')]);
    act(b, high, { kind: 'wand', actor: 'a', wand: 0, target: 'a' });
    expect(a.hp).toBeGreaterThan(1);
    expect(b.log).toContain('a fires Wand.');
    a.mainUsed = false;
    a.driving = true;
    expect(whyNot(b, { kind: 'wand', actor: 'a', wand: 0, target: 'a' })).toBe(
      'the driver is busy driving',
    );
  });

  it('carries a Compulsion order', () => {
    const a = fighter('a', { wands: [wand('compulsion')] });
    const g = foe('g');
    const b = battle([a, g, foe('h')]);
    act(
      b,
      { ...high, int: (min) => min, next: () => 0 },
      {
        kind: 'wand',
        actor: 'a',
        wand: 0,
        target: 'g',
        order: 'attack-ally',
      },
    );
    expect(g.spell.compelled).toBe('attack-ally');
  });
});

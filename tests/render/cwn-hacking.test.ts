import { describe, expect, it } from 'vitest';
import { canHack, heldBy, machinesOf, verbsOf } from '../../src/render/cwn-hacking.ts';
import { battle, fighter, foe } from '../game/cwn/combat/helpers.ts';

describe('what an operator can hack (vendor/cwn-srd/ 4.3.4)', () => {
  const verbs = { glitch: { name: 'Glitch', access: 1, checkMod: 0 } };
  const kit = { cpu: 1, verbs, program: 0, int: 0, penalty: 0, hacker: false };

  it('needs a deck, a Verb, and a machine up, or one in hand', () => {
    const c = fighter('c', { kit });
    const roach = foe('roach', { kind: 'machine', hackable: true });
    const b = battle([c, roach, foe('person')]);
    expect(verbsOf(c)).toEqual(['glitch']);
    expect(machinesOf(b, c)).toEqual([roach]);
    expect(canHack(b, c)).toBe(true);
    expect(verbsOf(fighter('x'))).toEqual([]);
    expect(canHack(b, fighter('x'))).toBe(false);
    expect(canHack(b, { ...c, kit: { ...kit, verbs: {} } })).toBe(false);
    Object.assign(roach, { side: 'party', hijackedBy: 'c' });
    expect(heldBy(b, c)).toEqual([roach]);
    expect(canHack(b, c)).toBe(true);
    roach.status = 'disabled';
    expect(canHack(b, c)).toBe(false);
  });
});

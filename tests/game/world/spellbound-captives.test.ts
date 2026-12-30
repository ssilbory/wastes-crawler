import { describe, expect, it } from 'vitest';
import { concludeBattle } from '../../../src/game/combat/battle.ts';
import type { Combatant } from '../../../src/game/combat/types.ts';
import { applyBattle, partyBattle } from '../../../src/game/world/fight.ts';
import type { World } from '../../../src/game/world/types.ts';
import { data, world } from './helpers.ts';

// docs/rules-adaptation.md, Morale, escape, and surrender: Spellbound captives (Sam's call).

/** A fight against four thugs: one surrendered, one enthralled, one stone, one slain. */
function fight(w: World, outcome: 'party' | 'enemy') {
  const f = partyBattle(w, data, [Array<string>(4).fill('thug-or-militia')], false, null);
  const [yielded, held, stone, slain] = f.battle.combatants.filter(
    (c) => c.side === 'enemy',
  ) as Combatant[];
  Object.assign(yielded as Combatant, { status: 'fled', surrendered: true });
  Object.assign(held as Combatant, { status: 'out', spellbound: true });
  Object.assign(stone as Combatant, { status: 'out', spellbound: true, petrified: true });
  (slain as Combatant).status = 'dead';
  f.battle.outcome = outcome;
  applyBattle(w, data, f, concludeBattle(f.battle), null);
  return f;
}

describe('foes held out of the fight by magic', () => {
  it('join the surrendered of a won fight; the stone and the slain leave corpses', () => {
    const w = world();
    fight(w, 'party');
    expect(w.surrendered).toMatchObject({
      monsters: ['thug-or-militia', 'thug-or-militia'],
      questioned: false,
      recruited: false,
    });
    // The stone thug and the slain one lie here; the captives hand over what they carry.
    expect(w.corpses?.hitDice).toEqual([1, 1]);
    expect(w.loot).toEqual([{ count: 4, sides: 6 }]);
  });

  it('are left where they stood when the fight is lost', () => {
    const w = world();
    const f = fight(w, 'enemy');
    expect(w.surrendered).toBeNull();
    const held = f.battle.combatants.filter((c) => c.side === 'enemy')[1] as Combatant;
    expect(held).toMatchObject({ status: 'out', surrendered: false });
  });
});

import type { Combatant, MageKit, PreparedSpell } from '../../../../src/game/cwn/combat/types.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { fighter } from './helpers.ts';

/** Every die rolls its highest: saves made, attacks hit, damage full. */
export const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
/** Every die rolls a 1: saves failed, attacks missed. */
export const low: Rng = { next: () => 0, int: (min) => min, state: () => [1, 2, 3, 4] };
export const s = (faces: number[] = [], rest: Rng = high) => scriptedThen(faces, rest);

export function prep(id: string): PreparedSpell {
  const spell = cwn.spells.find((x) => x.id === id);
  const rule = rules.magic.spells.find((r) => r.id === id);
  if (!spell || !rule) throw new Error(`no spell ${id}`);
  return { id, name: spell.name, effort: spell.effort, rule };
}

export function kit(spells: string[], patch: Partial<MageKit> = {}): MageKit {
  return {
    cast: 1,
    level: 3,
    con: 0,
    int: 0,
    shootHit: 2,
    heal: 1,
    prepared: spells.map(prep),
    overcastTable: cwn.overcasting,
    dayEffort: 3,
    effort: 3,
    dayCommitted: 0,
    castThisScene: [],
    disrupt: null,
    ...patch,
  };
}

/** A third-level mage with Cast-1, three Effort, and room for ten Strain. */
export function caster(spells: string[], patch: Partial<Combatant> = {}): Combatant {
  return fighter('m', {
    name: 'Mox',
    level: 3,
    mage: kit(spells),
    strain: { taken: 0, room: 10 },
    ...patch,
  });
}

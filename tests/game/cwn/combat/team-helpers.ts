// Fights on foot for the tests of the crew's team moves.
import type { Spot } from '../../../../src/game/cwn/combat/spots.ts';
import type { TeamAction } from '../../../../src/game/cwn/combat/team-actions.ts';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { settle } from '../../../../src/game/cwn/combat/ai.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle } from './helpers.ts';

export const spot = (id: string, patch: Partial<Spot> = {}): Spot => ({
  ...{ id, side: 'party', band: 'close', cover: 'heavy', room: 1, art: 'wall', name: id },
  ...patch,
});

export const onFoot = (
  list: Combatant[],
  patch: Partial<Battle> = {},
  spots: Spot[] = [],
): Battle => battle(list, { ground: { place: 'street', spots }, ...patch });

/** Takes an order as the screen does; throws if it can't be. */
export function order(b: Battle, a: Parameters<typeof act>[2], rng: Rng = scriptedRng([])): void {
  const why = act(b, rng, a);
  if (why) throw new Error(why);
  settle(b, rng);
}

export const why = (b: Battle, a: TeamAction): string | null => whyNot(b, a);

/** Skills to shield with, and what they add. */
export const guard = (stab: number, brawn = 0, gunfire = false): Partial<Combatant> => ({
  skills: { stab },
  shielding: { brawn, gunfire },
});

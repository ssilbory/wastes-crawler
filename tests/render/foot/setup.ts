import type { Ground, Spot } from '../../../src/game/cwn/combat/spots.ts';
import type { Combatant } from '../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, knife, weapon } from '../../game/cwn/combat/helpers.ts';

export const SELF = { kind: 'self' } as const;
export const at = (id: string) => ({ kind: 'foe', id }) as const;

export const rifle = weapon({
  ...{ id: 'rifle', name: 'Rifle', twoHanded: true },
  ...{ burst: true, magazine: 6, loaded: 6 },
});
export const sword = knife({
  id: 'sword',
  name: 'Sword',
  damage: { count: 1, sides: 8, modifier: 0 },
});

/** A wall and crates near the crew, with a car behind them, and a wall the foes have. */
export const ground = (): Ground => {
  const piece = (id: string, patch: Partial<Spot>): Spot => ({
    ...{ id, side: 'party', band: 'close', cover: 'heavy', room: 1, art: 'wall' },
    ...{ name: 'concrete wall', ...patch },
  });
  return {
    place: 'wastes',
    spots: [
      piece('crates', { cover: 'light', art: 'crates', name: 'crates' }),
      piece('wall', { room: 2 }),
      piece('car', { band: 'far', art: 'car', name: 'wrecked car' }),
      piece('theirs', { side: 'enemy' }),
    ],
  };
};

/** An operator with a rifle and two blades, against one foe. */
export function setup(
  actor: Partial<Combatant> = {},
  target: Partial<Combatant> = {},
  more: Combatant[] = [],
) {
  const c = fighter('c', { weapons: [rifle, knife(), sword], ...actor });
  const t = foe('t', target);
  return { c, t, b: battle([c, t, ...more]) };
}

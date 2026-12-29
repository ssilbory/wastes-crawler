// Picking the best shot for a played combatant (vendor/cwn-srd/ 2.4.5, 3.9.3): its own weapons,
// or a vehicle's mounted guns.
import { maxRoll } from '../../../rules/dice.ts';
import type { Action } from './actions.ts';
import { aim, foesOf, isUp } from './attack.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

type AttackAction = Extract<Action, { kind: 'attack' }>;

/** How much a shot is worth: the hardest-hitting gun at the weakest foe, less its Armor. */
const worth = (w: CombatWeapon, target: Combatant, burst: boolean) =>
  maxRoll(w.damage) + w.damageBonus + w.hit - target.hp / 10 - target.armor + (burst ? 2 : 0);

/** The pick of those who fight, or of those who don't when no one else can be had. */
function sparing<T>(b: Battle, c: Combatant, pick: (foes: Combatant[]) => T | null): T | null {
  const foes = foesOf(b, c).filter(isUp);
  return (
    pick(foes.filter((x) => x.kind !== 'passenger')) ??
    pick(foes.filter((x) => x.kind === 'passenger'))
  );
}

/** The best attack this combatant can make now with its own weapons. */
export const bestAttack = (b: Battle, c: Combatant): AttackAction | null =>
  sparing(b, c, (foes) => bestShot(b, c, foes));

/** The best blow this combatant can strike at one foe now. */
export const bestStrike = (b: Battle, c: Combatant, target: Combatant): AttackAction | null =>
  bestShot(b, c, [target], (w) => w.melee);

function bestShot(
  b: Battle,
  c: Combatant,
  foes: readonly Combatant[],
  using: (w: CombatWeapon) => boolean = () => true,
): AttackAction | null {
  let best: { action: AttackAction; score: number } | null = null;
  for (const target of foes) {
    c.weapons.forEach((w, i) => {
      if (!using(w) || !aim(b, c, w, target).ok) return;
      const burst = w.burst && (w.loaded as number) >= 3;
      const score = worth(w, target, burst);
      if (!best || score > best.score) {
        best = {
          action: { kind: 'attack', actor: c.id, weapon: i, target: target.id, burst },
          score,
        };
      }
    });
  }
  return (best as { action: AttackAction } | null)?.action ?? null;
}

/** The best shot with a vehicle's mounted guns that haven't fired this turn (3.9.3). */
export const bestMount = (b: Battle, c: Combatant, vehicle: Combatant): Action | null =>
  sparing(b, c, (foes) => bestMountShot(b, c, vehicle, foes));

function bestMountShot(
  b: Battle,
  c: Combatant,
  vehicle: Combatant,
  foes: readonly Combatant[],
): Action | null {
  let best: { action: Action; score: number } | null = null;
  for (const target of foes) {
    vehicle.weapons.forEach((w, i) => {
      if (vehicle.mountsFired.includes(i) || !aim(b, c, w, target).ok) return;
      const score = worth(w, target, false);
      if (!best || score > best.score) {
        best = { action: { kind: 'fire-mount', actor: c.id, mount: i, target: target.id }, score };
      }
    });
  }
  return (best as { action: Action } | null)?.action ?? null;
}

/**
 * The foe in the close band, or another, this combatant's melee weapons would best strike were it in
 * melee with them, for a foe closing in to engage (Sam's call: Melee engage); vehicles and riders
 * can't be.
 */
export const bestPrey = (b: Battle, c: Combatant, band: Band = 'close'): Combatant | null =>
  sparing(b, c, (foes) =>
    preyAmong(
      b,
      c,
      foes.filter((t) => t.band === band),
    ),
  );

function preyAmong(b: Battle, c: Combatant, foes: readonly Combatant[]): Combatant | null {
  let best: { target: Combatant; score: number } | null = null;
  const prey = foes.filter((t) => !t.aboard && t.kind !== 'vehicle');
  for (const target of prey) {
    for (const w of c.weapons.filter((x) => x.melee)) {
      if (!aim(b, c, w, { ...target, band: 'melee' }).ok) continue;
      const score = worth(w, target, false);
      if (!best || score > best.score) best = { target, score };
    }
  }
  return best?.target ?? null;
}

// Firing a wand in a fight (vendor/cwn-srd/ 6.4.3: a Main action, not disrupted by damage), with
// Sam's calls in docs/rules-adaptation.md (Chrome Wastes magic items): a charge a shot, the spell
// cast at the wand's own level.
import type { Rng } from '../../../rules/rng.ts';
import { targetProblem } from './casting.ts';
import { applySpell } from './spell-effects.ts';
import type { Battle, Combatant, MageKit, WandKit } from './types.ts';

export type WandAction = {
  kind: 'wand';
  actor: string;
  wand: number;
  target: string;
  /** Compulsion's command, for a wand that holds it. */
  order?: 'attack-ally' | 'flee';
};

export const isWandAction = (a: { kind: string }): a is WandAction => a.kind === 'wand';

const get = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);

export function wandWhyNot(b: Battle, actor: Combatant, a: WandAction): string | null {
  const wand = actor.wands[a.wand];
  if (!wand) return 'no such wand';
  if (wand.charges < 1) return 'the wand is spent';
  if (actor.mainUsed) return 'the Main action is spent';
  return targetProblem(actor, wand.spell, get(b, a.target), {
    kind: 'cast',
    actor: actor.id,
    spell: wand.spell.id,
    target: a.target,
  });
}

/** The wand as a caster: its level, the wielder's aim and Heal. */
function wandCaster(actor: Combatant, wand: WandKit): MageKit {
  return {
    cast: 0,
    level: wand.level,
    con: 0,
    int: 0,
    shootHit: actor.gunnery,
    heal: Math.max(0, actor.skills.heal ?? 0),
    prepared: [wand.spell],
    overcastTable: [],
    dayEffort: 0,
    effort: 0,
    dayCommitted: 0,
    castThisScene: [],
    disrupt: null,
  };
}

/** Fires the wand; the caller has checked wandWhyNot. */
export function wandAct(b: Battle, rng: Rng, actor: Combatant, a: WandAction): void {
  const wand = actor.wands[a.wand] as WandKit;
  const target = get(b, a.target) as Combatant;
  actor.mainUsed = true;
  wand.charges -= 1;
  b.log.push(`${actor.name} fires ${wand.name}${target === actor ? '' : ` at ${target.name}`}.`);
  applySpell({
    b,
    rng,
    caster: actor,
    mage: wandCaster(actor, wand),
    spell: wand.spell,
    target,
    day: false,
    order: a.order ?? 'flee',
  });
}

// What the foes show they will do on their next turn (Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes: Foe plans). Each is settled on a copy of the fight where the foes before it have already
// done what they mean to, so that no foe spoils another's plan, and without a die rolled.
import { createRng } from '../../../rules/rng.ts';
import { act, whyNot, type Action } from './actions.ts';
import { isUp } from './attack.ts';
import { endSpellRound, startSpellTurn } from './conditions.ts';
import { intentOf, problem, type Intent } from './foe-intents.ts';
import { carryOut, takeCover, type Try } from './foe-turn.ts';
import { justMove, spendMove } from './moves.ts';
import { immunityOf, struck } from './spell-effects.ts';
import type { Battle, Combatant, MageKit, PreparedSpell } from './types.ts';

/** A plan as things stand: what a foe means to do, and what would stop it, if anything. */
export interface Plan {
  intent: Intent;
  spoiled: string | null;
}

const find = (b: Battle, id: string) => b.combatants.find((c) => c.id === id) as Combatant;

/** The foes' next turn, in the round it comes in, on copies that can be changed. */
function rehearsal(b: Battle): Battle {
  const sameRound = b.turn === b.first && !b.surprise;
  const copy: Battle = {
    ...b,
    turn: 'enemy',
    round: b.round + (sameRound ? 0 : 1),
    log: [],
    combatants: b.combatants.map((c) => ({
      ...c,
      weapons: c.weapons.map((w) => ({ ...w })),
      spell: { ...c.spell, immune: [...c.spell.immune] },
    })),
  };
  // The crew's own pins end with the turn they are taking.
  for (const c of copy.combatants) if (c.side === 'party') delete c.pinned;
  if (!sameRound) endSpellRound(copy);
  for (const c of copy.combatants.filter((x) => x.side === 'enemy')) {
    c.mainUsed = false;
    c.moveUsed = false;
    startSpellTurn(c);
    const { slow } = c.spell;
    // Slow takes the Main action of the weak, and hurts the rest too much to cast (6.1.3.2).
    if (slow && c.hp <= slow.dice * 6) c.mainUsed = true;
    else if (slow) c.hurtRound = copy.round;
  }
  return copy;
}

/** Spells that touch no one twice (6.1.3.5), so that two casters don't both mean to. */
const ONCE_EACH = ['stun', 'slow', 'paralysis', 'compulsion'];

function pretendCast(b: Battle, c: Combatant, a: Extract<Action, { kind: 'cast' }>): void {
  const target = find(b, a.target);
  if (a.spell === 'dispel')
    Object.assign(target.spell, { bless: null, haste: null, precog: false, favor: null });
  const lasting = immunityOf(a.spell);
  if (!ONCE_EACH.includes(lasting)) return;
  const mage = c.mage as MageKit;
  const spell = mage.prepared.find((s) => s.id === a.spell) as PreparedSpell;
  for (const t of struck({
    b,
    rng: NO_DICE,
    caster: c,
    mage,
    spell,
    target,
    day: false,
    order: 'flee',
  }))
    t.spell.immune.push(lasting);
}

/** Only for reloading, which rolls nothing, and to fill the shape of a cast. */
const NO_DICE = createRng('no dice');

/** Takes an action on the copy as far as it can be known beforehand: where everyone ends up. */
const pretend =
  (b: Battle): Try =>
  (a) => {
    if (whyNot(b, a) !== null) return false;
    const c = find(b, a.actor);
    if (a.kind === 'reload') act(b, NO_DICE, a);
    else if (a.kind === 'move' || a.kind === 'take-spot') {
      spendMove(c);
      justMove(b, c, a);
    } else c.mainUsed = true;
    if (a.kind === 'cast') pretendCast(b, c, a);
    if (a.kind === 'pin') find(b, a.target).pinned = { by: c.id };
    return true;
  };

/** Whether a foe acts on its next turn and knows it now: up, itself, and not just arrived or leaving. */
function plans(b: Battle, c: Combatant): boolean {
  if (c.side !== 'enemy' || !isUp(c) || c.kind === 'spirit' || c.kind === 'drone') return false;
  if (c.deluded || c.spell.compelled) return false;
  const opens = b.turn === b.first;
  if (opens && b.arrived?.some((w) => w.round === b.round && w.ids.includes(c.id))) return false;
  return opens || b.runner?.id !== c.id || b.runner.round !== b.round;
}

/** Runs the foes' next turn in order, each by the plan it has if it still can. */
function foresee(b: Battle, seen: (c: Combatant, plan: Intent | null, why: string | null) => void) {
  const copy = rehearsal(b);
  for (const real of b.combatants.filter((c) => c.side === 'enemy')) {
    const c = find(copy, real.id);
    if (!plans(b, real)) continue;
    const had = b.plans?.[c.id];
    const why = had ? problem(copy, c, had) : null;
    const i = had && !why ? had : intentOf(copy, c);
    seen(c, i, why);
    carryOut(copy, c, i, pretend(copy));
    takeCover(copy, c, i, pretend(copy));
  }
}

/** The crew's turn begins: every foe settles what it will do on its own, keeping what still holds. */
export function settlePlans(b: Battle): void {
  const next: Record<string, Intent> = {};
  foresee(b, (c, i) => {
    if (i) next[c.id] = i;
  });
  b.plans = next;
}

/** The plans shown now, by foe, and whether what the crew has done since has spoiled them. */
export function plansNow(b: Battle): ReadonlyMap<string, Plan> {
  const out = new Map<string, Plan>();
  if (!b.plans) return out;
  foresee(b, (c, _, spoiled) => {
    const intent = b.plans?.[c.id];
    if (intent) out.set(c.id, { intent, spoiled });
  });
  return out;
}

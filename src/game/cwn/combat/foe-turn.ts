// A foe's turn in a fight on foot (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Foe roles
// and Foe plans): what it meant to do if it still can, else something else.
import type { Action } from './actions.ts';
import { engaged, isUp } from './attack.ts';
import { closeIn, engage } from './engage.ts';
import { coverFor, footing, intentOf, nearest, problem, type Intent } from './foe-intents.ts';
import type { Trigger } from './holds.ts';
import { roleOf } from './roles.ts';
import { spotsInReach } from './spots.ts';
import { bestStrike } from './targeting.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/** Takes an action if it is legal, and says whether it was. */
export type Try = (a: Action) => boolean;
/** Told as a foe pulls someone into melee, before and after; says whether it still can go on. */
export type Nears = (does: Trigger) => boolean;

const find = (b: Battle, id: string) => b.combatants.find((c) => c.id === id) as Combatant;

/** A step to the close band, behind cover there if any is free. */
function toClose(b: Battle, c: Combatant, tryAct: Try): boolean {
  const spot = spotsInReach(b, c).find((s) => s.band === 'close');
  return spot
    ? tryAct({ kind: 'take-spot', actor: c.id, spot: spot.id })
    : tryAct({ kind: 'move', actor: c.id, toward: c.band === 'far' });
}

function shoot(b: Battle, c: Combatant, i: Extract<Intent, { kind: 'shoot' }>, tryAct: Try) {
  const w = c.weapons[i.weapon] as CombatWeapon;
  const from = footing(b, c, w, find(b, i.target));
  if (from === 'reload') tryAct({ kind: 'reload', actor: c.id, weapon: i.weapon });
  else if (from !== 'here') toClose(b, c, tryAct);
  const burst = w.burst && (w.loaded as number) >= 3;
  return tryAct({ kind: 'attack', actor: c.id, weapon: i.weapon, target: i.target, burst });
}

/** Closes with someone, and strikes if the way there leaves the Main action. */
function rush(b: Battle, c: Combatant, t: Combatant, tryAct: Try, nears: Nears): void {
  const near = c.band === 'melee';
  while (c.band !== 'melee' && tryAct({ kind: 'move', actor: c.id, toward: true }));
  if (!isUp(c) || b.winner) return;
  if (t.band !== 'melee') {
    const met = near ? closeIn(b, c, t, () => nears('comes closer')) : engage(b, c, t);
    if (met && !nears('comes within reach')) return;
  }
  const blow = bestStrike(b, c, t);
  if (blow && !c.mainUsed) tryAct(blow);
}

/** Does what it means to; false if something on the way stopped it. */
export function carryOut(
  b: Battle,
  c: Combatant,
  i: Intent | null,
  tryAct: Try,
  nears: Nears = () => true,
): boolean {
  switch (i?.kind) {
    case 'shoot':
      return shoot(b, c, i, tryAct);
    case 'rush':
      rush(b, c, find(b, i.target), tryAct, nears);
      return true;
    case 'pin':
    case 'suppress':
      return tryAct({ ...i, actor: c.id });
    case 'magic':
      return tryAct(i.does);
    case 'reload':
      return tryAct({ kind: 'reload', actor: c.id, weapon: i.weapon });
    case 'move':
      if (nearest(c) === 'close') return toClose(b, c, tryAct);
      while (c.band !== 'melee' && tryAct({ kind: 'move', actor: c.id, toward: true }));
      return true;
    default:
      return true;
  }
}

/** With the Move still to spend, a shooter or a caster goes to the best cover to hand. */
export function takeCover(b: Battle, c: Combatant, i: Intent | null, tryAct: Try): void {
  if (roleOf(c).fights !== 'shooter' && i?.kind !== 'magic') return;
  if (!isUp(c) || c.moveUsed) return;
  if (c.band === 'melee') {
    if (!engaged(b, c)) toClose(b, c, tryAct);
    return;
  }
  const spot = coverFor(b, c);
  if (spot) tryAct({ kind: 'take-spot', actor: c.id, spot: spot.id });
}

/** Settles what a foe has in mind now, or that it has nothing. */
export const mind = (b: Battle, c: Combatant, i: Intent | null): void => {
  const others = Object.entries(b.plans ?? {}).filter(([id]) => id !== c.id);
  b.plans = Object.fromEntries(i ? [...others, [c.id, i]] : others);
};

/** Plays a foe's turn on foot. What it does stands as its plan until it is done. */
export function foeTurn(b: Battle, c: Combatant, tryAct: Try, nears?: Nears): void {
  const plan = b.plans?.[c.id];
  const why = plan ? problem(b, c, plan) : null;
  if (why) b.log.push(`${c.name} changes plans: ${why}.`);
  let i = plan && !why ? plan : intentOf(b, c);
  mind(b, c, i);
  // Only a spirit's Mislead stops it on the way (6.2.8); it makes what it can of the actions left.
  if (!carryOut(b, c, i, tryAct, nears) && isUp(c) && !b.winner) {
    if (plan && !why) b.log.push(`${c.name} changes plans, led astray.`);
    i = intentOf(b, c);
    mind(b, c, i);
    carryOut(b, c, i, tryAct, nears);
  }
  takeCover(b, c, i, tryAct);
  mind(b, c, null);
}

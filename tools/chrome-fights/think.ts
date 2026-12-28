// A player for pnpm chrome:fights who thinks a little: everyone goes for the foe most worth
// dropping, from cover, with the crew's team moves, magic, and first aid. It reads only what the
// screen shows: odds, hit points, and what the foes mean to do.
import { act, whyNot, type Action } from '../../src/game/cwn/combat/actions.ts';
import { advance, settle, toPartyTurn } from '../../src/game/cwn/combat/ai.ts';
import { aim, foesOf, isUp } from '../../src/game/cwn/combat/attack.ts';
import { gangUp, holdFor, markFor, shieldFor } from '../../src/game/cwn/combat/crew-team.ts';
import { betterFire } from '../../src/game/cwn/combat/fire-choice.ts';
import { magicOf } from '../../src/game/cwn/combat/foe-magic.ts';
import { attackOdds } from '../../src/game/cwn/combat/odds.ts';
import { betterSpot } from '../../src/game/cwn/combat/spots.ts';
import { bestOf } from '../../src/game/cwn/combat/team-actions.ts';
import { worthOf } from '../../src/game/cwn/combat/worth.ts';
import type { Battle, Combatant } from '../../src/game/cwn/combat/types.ts';
import type { Rng } from '../../src/rules/rng.ts';

const ROUNDS = 50;

interface Attack {
  weapon: number;
  worth: number;
}

/** The weapon that does most to a foe from here. */
function bestAt(b: Battle, c: Combatant, t: Combatant): Attack | null {
  const all = c.weapons.flatMap((w, weapon) =>
    aim(b, c, w, t).ok ? [{ weapon, worth: worthOf(b, { c, weapon }, t) }] : [],
  );
  return all.sort((x, y) => y.worth - x.worth)[0] ?? null;
}

/** What a foe does to the crew each round, about. */
const danger = (b: Battle, foe: Combatant, crew: readonly Combatant[]): number =>
  Math.max(1, ...crew.map((t) => (bestAt(b, foe, t)?.worth ?? 0) * foe.attacksPerAction));

/** The foe whose going down soonest would spare the crew most. */
function focus(b: Battle, crew: readonly Combatant[]): Combatant | undefined {
  const score = (t: Combatant) => {
    const done = crew.reduce((n, c) => n + (c.mainUsed ? 0 : (bestAt(b, c, t)?.worth ?? 0)), 0);
    return danger(b, t, crew) * Math.min(1, done / (t.hp + t.soak));
  };
  const crewSide = crew[0];
  if (!crewSide) return undefined;
  return foesOf(b, crewSide)
    .filter(isUp)
    .map((t) => ({ t, score: score(t) }))
    .sort((x, y) => y.score - x.score)[0]?.t;
}

/** A charge, for a good blade in good health where it beats what they could do from here. */
function chargeAt(b: Battle, c: Combatant, t: Combatant, over: number): Action | null {
  if (c.hp * 2 < c.maxHp || t.hp > 20) return null;
  for (const [weapon, w] of c.weapons.entries()) {
    const a: Action = { kind: 'charge', actor: c.id, weapon, target: t.id };
    if (!w.melee || whyNot(b, a) !== null) continue;
    const o = attackOdds(b, c, w, t, { charge: true });
    if (o && o.hit * Math.min(t.hp, (o.damage.min + o.damage.max) / 2) > over * 1.5) return a;
  }
  return null;
}

/** First aid, spirits, and spells come before weapons. */
function special(b: Battle, c: Combatant): Action | null {
  const dying = b.combatants.find((x) => x.side === c.side && x.status === 'mortal');
  if (dying && c.skills.heal !== undefined)
    return { kind: 'first-aid', actor: c.id, target: dying.id };
  const call = c.summon?.designs
    .map((d): Action => ({ kind: 'summon', actor: c.id, design: d.id }))
    .find((a) => whyNot(b, a) === null);
  return call ?? magicOf(b, c);
}

function mainOf(b: Battle, c: Combatant, t: Combatant | undefined): Action | null {
  const sure = special(b, c);
  if (sure) return sure;
  const at = t && bestAt(b, c, t);
  if (t && at) {
    const charge = chargeAt(b, c, t, at.worth);
    if (charge) return charge;
    const fire = betterFire(b, c, at.worth);
    if (fire) return fire;
    const w = c.weapons[at.weapon];
    const burst = w?.burst === true && (w.loaded as number) >= 3;
    const { weapon } = at;
    return gangUp(b, c, { kind: 'attack', actor: c.id, weapon, target: t.id, burst });
  }
  const empty = c.weapons.findIndex((w) => w.loaded === 0);
  if (empty >= 0 && c.spareRounds !== 0) return { kind: 'reload', actor: c.id, weapon: empty };
  const hold = c.moveUsed ? null : holdFor(b, c);
  return hold ?? (c.band === 'far' ? { kind: 'move', actor: c.id, toward: true } : null);
}

/** Cover first, then a friend in trouble, then a mark for whoever shoots next. */
function moveOf(b: Battle, c: Combatant): Action | null {
  if (c.moveUsed) return null;
  const spot = c.band === 'melee' ? undefined : betterSpot(b, c);
  if (spot) return { kind: 'take-spot', actor: c.id, spot: spot.id };
  return shieldFor(b, c) ?? markFor(b, c);
}

export function thinkingTurn(b: Battle, rng: Rng): void {
  const give = (a: Action | null) => {
    if (!a || b.winner || act(b, rng, a) !== null) return false;
    settle(b, rng);
    return true;
  };
  const crew = () => b.combatants.filter((c) => c.kind === 'operator' && isUp(c));
  let foe = focus(b, crew());
  // The best shots go last, with the others' marks and help.
  const order = crew()
    .map((c) => ({ c, worth: foe ? (bestAt(b, c, foe)?.worth ?? 0) : 0 }))
    .sort((x, y) => x.worth - y.worth);
  for (const { c } of order) {
    if (!foe || !isUp(foe)) foe = focus(b, crew());
    for (let i = 0; i < 2 && isUp(c) && !c.mainUsed; i++) if (!give(mainOf(b, c, foe))) break;
    if (isUp(c)) give(moveOf(b, c));
  }
  for (const c of crew()) {
    const on = c.team?.gang?.on;
    const by = on === undefined ? undefined : bestOf(b, on);
    if (!by) continue;
    if (!give({ kind: 'gang-attack', actor: by.id, burst: true }))
      give({ kind: 'gang-attack', actor: by.id });
  }
}

export function thinker(b: Battle, rng: Rng): void {
  toPartyTurn(b, rng);
  while (!b.winner && b.round <= ROUNDS) {
    thinkingTurn(b, rng);
    advance(b, rng);
  }
}

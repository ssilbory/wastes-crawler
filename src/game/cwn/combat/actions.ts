// What a combatant can do on its turn (vendor/cwn-srd/ 2.4.3 action types, 2.4.4 common combat
// actions, 2.5.1 stabilizing, 3.8.4 piloting drones), in range bands.
import { step } from '../../../rules/cwn/bands.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { cwnStabilizeDifficulty } from '../../../rules/cwn/injury.ts';
import type { Rng } from '../../../rules/rng.ts';
import { aim, attack, engaged, foesOf, isUp } from './attack.ts';
import { hackAct, hackWhyNot, isHackAction, type HackAction } from './hacking.ts';
import { castAct, castWhyNot, isCastAction, type CastAction } from './casting.ts';
import { isSummonAction, misled, summonAct, summonWhyNot, type SummonAction } from './spirits.ts';
import { hired } from './harm.ts';
import { isRoadAction, roadAct, roadWhyNot, type RoadAction } from './road-actions.ts';
import { roadExit } from './driving.ts';
import { gracedAct, gracedWhyNot, isGracedAction, type GracedAction } from './graced-actions.ts';
import { gearAct, gearWhyNot, isGearAction, type GearAction } from './gear-actions.ts';
import { artCheck } from './arts.ts';
import { isWandAction, wandAct, wandWhyNot, type WandAction } from './wands.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

export type Action =
  | RoadAction
  | HackAction
  | CastAction
  | SummonAction
  | GracedAction
  | WandAction
  | GearAction
  | { kind: 'attack'; actor: string; weapon: number; target: string; burst?: boolean }
  | { kind: 'charge'; actor: string; weapon: number; target: string }
  | { kind: 'move'; actor: string; toward: boolean }
  | { kind: 'withdraw'; actor: string }
  | { kind: 'cover'; actor: string }
  | { kind: 'total-defense'; actor: string }
  | { kind: 'reload'; actor: string; weapon: number }
  | { kind: 'first-aid'; actor: string; target: string }
  | { kind: 'drone-attack'; actor: string; drone: string; target: string }
  | { kind: 'drone-move'; actor: string; drone: string; toward: boolean };

export const find = (b: Battle, id: string): Combatant | undefined =>
  b.combatants.find((c) => c.id === id);

/** A move takes the Move action, or the Main action as a second move (2.4.3). */
function moveSlot(c: Combatant): 'move' | 'main' | null {
  if (!c.moveUsed) return 'move';
  return c.mainUsed ? null : 'main';
}

/** A charge reaches close or melee, pulling a foe on foot into melee (Sam's call, Range bands). */
export const chargeable = (t: Combatant) =>
  !t.aboard && t.kind !== 'vehicle' && (t.band === 'close' || t.band === 'melee');

const NEEDS_MAIN = ['attack', 'charge', 'withdraw', 'total-defense', 'first-aid', 'drone-attack'];

function attackProblem(
  b: Battle,
  actor: Combatant,
  a: Extract<Action, { weapon: number; target: string }>,
): string | null {
  const weapon = actor.weapons[a.weapon];
  const target = find(b, a.target);
  if (!weapon || !target || target.side === actor.side || !isUp(target)) return 'no such target';
  if (a.kind === 'charge') {
    if (actor.moveUsed) return 'a charge needs the Move action too';
    if (actor.band !== 'close' || !weapon.melee)
      return 'charge from close range with a melee weapon';
    if (!chargeable(target)) return 'out of a charge’s reach';
    const reach = aim(b, { ...actor, band: 'melee' }, weapon, { ...target, band: 'melee' });
    return reach.ok ? null : reach.reason;
  }
  const sighted = aim(b, actor, weapon, target);
  if (!sighted.ok) return sighted.reason;
  // Burst weapons always have magazines (3.4.2).
  if (a.kind === 'attack' && a.burst && (!weapon.burst || (weapon.loaded as number) < 3))
    return 'can’t fire a burst';
  return null;
}

function reloadProblem(actor: Combatant, weapon: CombatWeapon | undefined): string | null {
  if (!weapon || weapon.magazine === null || weapon.loaded === weapon.magazine)
    return 'nothing to reload';
  if (actor.spareRounds === 0) return 'no spare rounds';
  if (weapon.quickReload && (actor.skills.shoot ?? -1) >= 1) return null;
  if (weapon.quickReload) return actor.moveUsed ? 'the Move action is spent' : null;
  return actor.mainUsed ? 'the Main action is spent' : null;
}

/** Why the action can't be taken now, or null if it can. */
export function whyNot(b: Battle, a: Action): string | null {
  const actor = find(b, a.actor);
  if (!actor || !isUp(actor)) return 'that combatant can’t act';
  if (b.winner || b.turn !== actor.side) return 'it isn’t their turn';
  if (roadExit(b)) return 'choose whether to drive away or fight on';
  if (actor.kind === 'drone') return 'drones act through their pilot';
  if (actor.kind === 'vehicle') return 'vehicles act through their crew';
  if (actor.kind === 'spirit') return 'spirits act on their own';
  if (actor.kind === 'passenger') return 'passengers keep their heads down';
  if (isRoadAction(a)) return roadWhyNot(b, actor, a);
  if (isHackAction(a)) return hackWhyNot(b, actor, a);
  // Passengers can cast; the driver's Main action is at the wheel (Sam's call).
  if (isCastAction(a))
    return actor.driving ? 'the driver is busy driving' : castWhyNot(b, actor, a);
  // Summoning, too (Sam's call).
  if (isSummonAction(a))
    return actor.driving ? 'the driver is busy driving' : summonWhyNot(b, actor, a);
  // Wands, like spells, are for passengers, not the driver.
  if (isWandAction(a))
    return actor.driving ? 'the driver is busy driving' : wandWhyNot(b, actor, a);
  // Reflexes and conjured blades work anywhere, at the wheel too.
  if (isGracedAction(a)) return gracedWhyNot(b, actor, a);
  // Weapon mods ready a passenger's attack; the driver makes none.
  if (isGearAction(a)) return actor.driving ? 'the driver is busy driving' : gearWhyNot(actor, a);
  // A hired NPC, with no mounted gun to turn to, reloads their own aboard.
  const reloads = a.kind === 'reload' && hired(actor);
  if (actor.aboard && a.kind !== 'attack' && a.kind !== 'first-aid' && !reloads)
    return 'not while aboard a vehicle';
  if (actor.driving) return 'the driver is busy driving';
  if (actor.fixed && (a.kind === 'move' || a.kind === 'charge' || a.kind === 'withdraw'))
    return 'it’s bolted in place';
  if (actor.spell.snared && (a.kind === 'move' || a.kind === 'charge'))
    return 'held fast by a snare';
  if (NEEDS_MAIN.includes(a.kind) && actor.mainUsed) return 'the Main action is spent';
  switch (a.kind) {
    case 'attack':
    case 'charge':
      return attackProblem(b, actor, a);
    case 'move':
      if (!moveSlot(actor)) return 'no action left to move with';
      return actor.band === (a.toward ? 'melee' : 'far') ? 'can’t move further that way' : null;
    case 'withdraw':
      return engaged(b, actor) ? null : 'not in melee';
    case 'cover':
      if (actor.moveUsed) return 'the Move action is spent';
      return actor.band === 'melee' ? 'no cover in melee' : actor.cover ? 'already in cover' : null;
    case 'total-defense':
      return null;
    case 'reload':
      return reloadProblem(actor, actor.weapons[a.weapon]);
    case 'first-aid': {
      const target = find(b, a.target);
      return target?.side === actor.side && target.status === 'mortal'
        ? null
        : 'no one to stabilize';
    }
    case 'drone-attack':
    case 'drone-move': {
      const drone = find(b, a.drone);
      if (!drone || drone.pilot !== actor.id || !isUp(drone)) return 'no such drone';
      if (drone.hijackedBy !== null) return 'the drone isn’t answering';
      if (a.kind === 'drone-move') {
        if (actor.moveUsed) return 'the Move action is spent';
        return drone.band === (a.toward ? 'melee' : 'far') ? 'can’t move further that way' : null;
      }
      const target = find(b, a.target);
      if (!target || target.side === actor.side || !isUp(target)) return 'no such target';
      return drone.weapons.some((w) => aim(b, drone, w, target).ok)
        ? null
        : 'the drone has no gun that reaches';
    }
  }
}

/** 2.4.4 Run: leaving melee without a Fighting Withdrawal draws a free attack from each foe there. */
function leaveMelee(b: Battle, rng: Rng, c: Combatant): void {
  if (!engaged(b, c) || c.withdrawn) return;
  for (const foe of foesOf(b, c).filter((f) => isUp(f) && f.band === 'melee')) {
    const weapon = foe.weapons.find((w) => w.melee);
    if (weapon && isUp(c)) {
      b.log.push(`${foe.name} strikes at ${c.name} as they pull back.`);
      attack(b, rng, foe, weapon, c);
    }
  }
}

function reload(b: Battle, actor: Combatant, weapon: CombatWeapon): void {
  if (!weapon.quickReload) actor.mainUsed = true;
  else if ((actor.skills.shoot ?? -1) < 1) actor.moveUsed = true;
  const want = (weapon.magazine as number) - (weapon.loaded as number);
  const got = actor.spareRounds === null ? want : Math.min(want, actor.spareRounds);
  if (actor.spareRounds !== null) actor.spareRounds -= got;
  weapon.loaded = (weapon.loaded as number) + got;
  b.log.push(`${actor.name} reloads ${weapon.name}.`);
}

/** Takes the action, or returns why it can't be. */
export function act(b: Battle, rng: Rng, a: Action): string | null {
  const reason = whyNot(b, a);
  if (reason) return reason;
  const actor = find(b, a.actor) as Combatant;
  if (isRoadAction(a)) {
    roadAct(b, rng, actor, a);
    return null;
  }
  if (isHackAction(a)) {
    hackAct(b, rng, actor, a);
    return null;
  }
  if (isCastAction(a)) {
    castAct(b, rng, actor, a);
    return null;
  }
  if (isSummonAction(a)) {
    summonAct(b, rng, actor, a);
    return null;
  }
  if (isGracedAction(a)) {
    gracedAct(b, actor, a);
    return null;
  }
  if (isWandAction(a)) {
    wandAct(b, rng, actor, a);
    return null;
  }
  if (isGearAction(a)) {
    gearAct(b, actor, a);
    return null;
  }
  const target = 'target' in a ? (find(b, a.target) as Combatant) : actor;
  switch (a.kind) {
    case 'attack': {
      actor.mainUsed = true;
      const weapon = actor.weapons[a.weapon] as CombatWeapon;
      for (
        let i = 0;
        i < actor.attacksPerAction && isUp(target) && aim(b, actor, weapon, target).ok;
        i++
      ) {
        attack(b, rng, actor, weapon, target, { burst: a.burst === true });
      }
      break;
    }
    case 'charge':
      actor.mainUsed = true;
      actor.moveUsed = true;
      actor.band = 'melee';
      actor.cover = false;
      actor.charging = true;
      target.band = 'melee';
      target.cover = false;
      b.log.push(`${actor.name} charges.`);
      attack(b, rng, actor, actor.weapons[a.weapon] as CombatWeapon, target, { charge: true });
      break;
    case 'move': {
      if (moveSlot(actor) === 'move') actor.moveUsed = true;
      else actor.mainUsed = true;
      // A spirit's Mislead can turn a foe's advance into a retreat (6.2.8).
      const toward = a.toward && !misled(b, rng, actor);
      if (!toward) leaveMelee(b, rng, actor);
      if (isUp(actor)) {
        actor.band = step(actor.band, toward);
        actor.cover = false;
        b.log.push(`${actor.name} moves ${toward ? 'in' : 'back'} to ${actor.band} range.`);
      }
      break;
    }
    case 'withdraw':
      actor.mainUsed = true;
      actor.withdrawn = true;
      b.log.push(`${actor.name} makes a fighting withdrawal.`);
      break;
    case 'cover':
      actor.moveUsed = true;
      actor.cover = true;
      b.log.push(`${actor.name} takes cover.`);
      break;
    case 'total-defense':
      actor.mainUsed = true;
      actor.totalDefense = true;
      b.log.push(`${actor.name} goes on total defense.`);
      break;
    case 'reload':
      reload(b, actor, actor.weapons[a.weapon] as CombatWeapon);
      break;
    case 'first-aid': {
      actor.mainUsed = true;
      const difficulty = cwnStabilizeDifficulty(target.mortalRounds, actor.hasMedkit);
      const check = cwnSkillCheck(
        rng,
        actor.skills.heal ?? null,
        actor.intDexModifier + artCheck(actor, 'heal'),
        difficulty,
      );
      if (check.success) target.status = 'stable';
      b.log.push(
        `${actor.name} ${check.success ? 'stabilizes' : 'fails to stabilize'} ${target.name}.`,
      );
      break;
    }
    case 'drone-attack': {
      actor.mainUsed = true;
      const drone = find(b, a.drone) as Combatant;
      for (const w of drone.weapons) {
        if (isUp(target) && aim(b, drone, w, target).ok) attack(b, rng, drone, w, target);
      }
      break;
    }
    case 'drone-move': {
      actor.moveUsed = true;
      const drone = find(b, a.drone) as Combatant;
      drone.band = step(drone.band, a.toward);
      b.log.push(`${drone.name} moves to ${drone.band} range.`);
      break;
    }
  }
  return null;
}

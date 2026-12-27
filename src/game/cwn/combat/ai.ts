// Playing a combatant automatically: the foes, autonomous drones (3.8.4.1), the crew's hired NPCs,
// and the party when the player asks for auto-resolve. Plain tactics: tend the dying, ram and man
// the guns aboard a vehicle (2.4.8), shoot what's in reach, reload, close in with blades.
import type { Rng } from '../../../rules/rng.ts';
import { act, find, type Action } from './actions.ts';
import { bestAttack, bestMount } from './targeting.ts';

export { bestAttack, bestMount } from './targeting.ts';
import { aim, attack, foesOf, isUp } from './attack.ts';
import { endPrograms, heldAct, wardenTurn } from './hacking.ts';
import { checkMorale } from './morale.ts';
import { checkWinner, endTurn } from './round.ts';
import { roundSaves, spellTurn } from './conditions.ts';
import { spiritsAct } from './spirit-ai.ts';
import { foeMagic } from './foe-magic.ts';
import { foeTurn, mind } from './foe-turn.ts';
import type { Battle, Combatant } from './types.ts';
import { gapTo, roadExit, wantedGap } from './driving.ts';
import { hasWorkingVehicle, hired } from './harm.ts';
import { closeIn, engage } from './engage.ts';
import { nearer } from '../../../rules/cwn/bands.ts';
import { canRunOver } from './road-actions.ts';
import { goesOn, type Trigger } from './holds.ts';
import { betterSpot } from './spots.ts';
import { gangUp, holdFor, markFor, shieldFor } from './crew-team.ts';
import { gangsStrike, tidy } from './team-actions.ts';
import { betweenWaves } from './waves.ts';

/** After every action: foes and hired NPCs may break, and the fight may be over (5.2.1). */
export function settle(b: Battle, rng: Rng): void {
  // A hacker who goes down drops their programs (4.3.0).
  endPrograms(b);
  checkMorale(b, rng);
  if (b.ground) tidy(b);
  checkWinner(b);
}

/**
 * Aboard a vehicle: the driver rams a vehicle no heavier than their own (2.4.8.4), and a passenger
 * takes a free mounted gun before their own.
 */
function roadTurn(b: Battle, c: Combatant, tryAct: (a: Action) => boolean): void {
  const vehicle = find(b, c.aboard as string) as Combatant;
  if (c.driving) {
    driverTurn(b, c, vehicle, tryAct);
    return;
  }
  const shot = bestMount(b, c, vehicle);
  if (shot) tryAct(shot);
  const empty = vehicle.weapons.findIndex((w) => w.loaded === 0);
  if (!c.mainUsed && empty >= 0) tryAct({ kind: 'reload-mount', actor: c.id, mount: empty });
}

/**
 * The driver's stunt (Driving for range): ram a vehicle no heavier than their own (2.4.8.4) from
 * close range, the heaviest such of the foe's vehicles first, else close in or pull back toward
 * the range their guns like best.
 */
function driverTurn(
  b: Battle,
  c: Combatant,
  vehicle: Combatant,
  tryAct: (a: Action) => boolean,
): void {
  const foes = foesOf(b, c).filter((f) => isUp(f) && !f.aboard);
  // A bigger vehicle is worth more to wreck; the order among equals and people on foot stands.
  const worth = (f: Combatant) => (f.kind === 'vehicle' ? f.maxHp : 0);
  const prey = [...foes]
    .sort((x, y) => worth(y) - worth(x))
    .find((f) => (f.kind === 'vehicle' ? f.maxHp <= vehicle.maxHp : canRunOver(b, f)));
  const target = prey ?? foes.find((f) => f.kind === 'vehicle') ?? foes[0];
  if (!target) return;
  const gap = gapTo(vehicle, target);
  const want = wantedGap(b, vehicle, gap, prey !== undefined);
  if (!hasWorkingVehicle(b, target.side)) {
    if (want !== gap) tryAct({ kind: 'set-range', actor: c.id, target: target.id, band: want });
    if (prey) tryAct({ kind: 'ram', actor: c.id, target: prey.id });
    return;
  }
  if (prey && gap === 'close') tryAct({ kind: 'ram', actor: c.id, target: target.id });
  else if (want !== gap)
    tryAct({ kind: 'drive', actor: c.id, target: target.id, toward: nearer(want, gap) });
}

/** Plays one combatant's turn: Main and Move, in whatever order suits. */
export function autoTurn(b: Battle, rng: Rng, c: Combatant): void {
  const tryAct = (a: Action) => {
    if (b.winner || !isUp(c)) return false;
    const done = act(b, rng, a) === null;
    if (done) settle(b, rng);
    return done;
  };
  const foot = b.ground !== undefined && c.side === 'enemy';
  const stillUp = (does: Trigger) => goesOn(b, rng, c, does, settle);
  if (foot && !stillUp('acts')) return;
  // Neither the Deluded nor the Compelled do what they meant to.
  if (b.plans && (c.deluded || c.spell.compelled)) mind(b, c, null);
  // A Deluded machine fires at phantoms (4.3.4).
  if (c.deluded) {
    b.log.push(`${c.name} fires at nothing.`);
    return;
  }
  // Compulsion and Slow take their toll first (6.1.3.5).
  if (spellTurn(b, rng, c)) {
    settle(b, rng);
    return;
  }
  if (foot) {
    foeTurn(b, c, tryAct, stillUp);
    return;
  }
  const dying = b.combatants.find((x) => x.side === c.side && x.status === 'mortal');
  if (dying && c.skills.heal !== undefined)
    tryAct({ kind: 'first-aid', actor: c.id, target: dying.id });
  const teams = b.ground !== undefined && c.kind === 'operator';
  // Hired NPCs fire their own guns out of the windows, and leave the wheel and the mounts alone.
  if (c.aboard && !hired(c)) roadTurn(b, c, tryAct);
  // Foe mages and summoners use their magic first (8f3).
  if (c.side === 'enemy') foeMagic(b, c, tryAct);
  for (let i = 0; i < 3 && !c.mainUsed && !b.winner && isUp(c) && !roadExit(b); i++) {
    const shot = bestAttack(b, c);
    if (shot) {
      tryAct(teams ? gangUp(b, c, shot) : shot);
      break;
    }
    const empty = c.weapons.findIndex((w) => w.loaded === 0);
    if (empty >= 0 && tryAct({ kind: 'reload', actor: c.id, weapon: empty })) continue;
    if (betweenWaves(b, c)) break;
    const hold = teams && !c.moveUsed ? holdFor(b, c) : null;
    if (hold && tryAct(hold)) break;
    if (tryAct({ kind: 'move', actor: c.id, toward: true })) engage(b, c);
    else if (!closeIn(b, c)) break;
  }
  // With the Move still to spend and no one to close with, into the best cover to hand.
  if (b.ground) {
    const spot = !c.moveUsed && c.band !== 'melee' ? betterSpot(b, c, true) : undefined;
    if (spot) tryAct({ kind: 'take-spot', actor: c.id, spot: spot.id });
    const help = teams && !c.moveUsed ? (shieldFor(b, c) ?? markFor(b, c)) : null;
    if (help) tryAct(help);
    return;
  }
  if (
    !c.aboard &&
    !c.moveUsed &&
    !c.cover &&
    c.band !== 'melee' &&
    !c.weapons.some((w) => w.melee && w.id !== 'unarmed-attack')
  ) {
    tryAct({ kind: 'cover', actor: c.id });
  }
}

/** 3.8.4.1: drones under Command Deck/Kill fire every gun at a foe on their own. */
function autonomousDrones(b: Battle, rng: Rng, start: number): number | undefined {
  for (const [offset, d] of b.combatants.slice(start).entries()) {
    if (
      d.kind !== 'drone' ||
      !d.autonomous ||
      d.side !== 'party' ||
      d.hijackedBy !== null ||
      !isUp(d)
    )
      continue;
    const target = foesOf(b, d).find((f) => isUp(f) && d.weapons.some((w) => aim(b, d, w, f).ok));
    for (const w of d.weapons) {
      if (target && isUp(target) && !b.winner && aim(b, d, w, target).ok) {
        attack(b, rng, d, w, target);
        settle(b, rng);
      }
    }
    if (roadExit(b)) return start + offset + 1;
  }
}

/** Haste's extra action (6.1.3.5) for a hired NPC: another attack, if there is one to make. */
function hastened(b: Battle, rng: Rng, c: Combatant): void {
  const shot = bestAttack(b, c);
  if (!shot || act(b, rng, { kind: 'hasten', actor: c.id }) !== null) return;
  act(b, rng, shot);
  settle(b, rng);
}

/** Hired NPCs act after the operators, whom the player orders. */
function hiredAct(b: Battle, rng: Rng, start: number): number | undefined {
  for (const [offset, c] of b.combatants.slice(start).entries()) {
    if (b.winner || !hired(c) || !isUp(c)) continue;
    autoTurn(b, rng, c);
    hastened(b, rng, c);
    if (roadExit(b)) return start + offset + 1;
  }
}

/** Plays every fighter on the acting side (operators, foes), then ends its turn. */
export function playSide(b: Battle, rng: Rng): void {
  const side = b.turn;
  if (side === 'enemy') wardenTurn(b, rng, settle);
  for (const c of b.combatants.filter(
    (x) =>
      x.side === side &&
      x.kind !== 'drone' &&
      x.kind !== 'vehicle' &&
      x.kind !== 'spirit' &&
      x.kind !== 'passenger' &&
      !hired(x) &&
      isUp(x),
  )) {
    if (roadExit(b)) return;
    // On foot, one that fell or fled since the turn began, or won the fight, has no turn.
    if (b.ground && (b.winner || !isUp(c))) continue;
    autoTurn(b, rng, c);
  }
  if (b.ground && side === 'party' && !b.winner) gangsStrike(b, rng, settle, true);
  // Whatever a foe who lost its turn had meant to do is past.
  if (side === 'enemy') delete b.plans;
  finishTurn(b, rng);
}

type Stage = NonNullable<Battle['endPhase']>['stage'];

/**
 * Ends the acting side's turn, once those who act on their own have: on the party's, its hired
 * NPCs, held machines, and autonomous drones. A road exit offered midway pauses it.
 */
export function finishTurn(b: Battle, rng: Rng): void {
  if (b.winner) {
    delete b.endPhase;
    return;
  }
  if (roadExit(b)) return;
  if (b.ground && b.turn === 'party') {
    gangsStrike(b, rng, settle);
    if (b.winner) return;
  }
  const phase = b.endPhase;
  const pause = () => roadExit(b) !== undefined;
  const party: [Stage, (start: number) => number | undefined][] = [
    ['hired', (start) => hiredAct(b, rng, start)],
    ['held', (start) => heldAct(b, rng, 'party', start, pause)],
    ['drones', (start) => autonomousDrones(b, rng, start)],
  ];
  const stages: typeof party = [
    ...(b.turn === 'party' ? party : []),
    // Spirits act on their summoner's initiative (6.2.6).
    ['spirits', (start) => spiritsAct(b, rng, settle, start, pause)],
  ];
  const from = stages.findIndex(([stage]) => stage === phase?.stage);
  for (const [stage, run] of stages.slice(Math.max(0, from))) {
    const next = run(stage === phase?.stage ? phase.next : 0);
    if (next !== undefined) {
      b.endPhase = { stage, next };
      return;
    }
  }
  delete b.endPhase;
  // The round ends with this turn: the Cursed and Slowed try to throw it off (6.1.3.5).
  if (b.turn !== b.first && !b.winner) roundSaves(b, rng);
  endTurn(b);
}

/** Plays the foes until the party acts or the fight ends: at the start, when they won initiative. */
export function toPartyTurn(b: Battle, rng: Rng): void {
  while (!b.winner && b.turn === 'enemy') playSide(b, rng);
}

/** Ends the party's turn and plays the foes until the party acts again or the fight ends. */
export function advance(b: Battle, rng: Rng): void {
  finishTurn(b, rng);
  toPartyTurn(b, rng);
}

const autoDone = (b: Battle, maxRounds: number) =>
  b.winner !== null || roadExit(b) !== undefined || b.round > maxRounds;

/** Plays one auto-resolve round; false once the fight ends, waits on the road, or times out. */
export function autoRound(b: Battle, rng: Rng, maxRounds = 50): boolean {
  toPartyTurn(b, rng);
  if (autoDone(b, maxRounds)) return false;
  playSide(b, rng);
  toPartyTurn(b, rng);
  return !autoDone(b, maxRounds);
}

/** Auto-resolves the fight: both sides play themselves until one wins, or a round limit. */
export function autoResolve(b: Battle, rng: Rng, maxRounds = 50): void {
  while (autoRound(b, rng, maxRounds));
}

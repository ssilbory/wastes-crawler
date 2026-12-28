// Moving on foot (vendor/cwn-srd/ 2.4.3 action types, 2.4.4 Run), a range band at a time, and
// moving to a spot with cover (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Range bands
// and Cover spots).
import { step } from '../../../rules/cwn/bands.ts';
import type { Rng } from '../../../rules/rng.ts';
import { attack, engaged, foesOf, isUp } from './attack.ts';
import { setOff } from './holds.ts';
import { misled } from './spirits.ts';
import { leaveSpot, movesIn, spotProblem, type Spot } from './spots.ts';
import { setTeam } from './team.ts';
import type { Battle, Combatant } from './types.ts';

export type MoveAction =
  | { kind: 'move'; actor: string; toward: boolean }
  | { kind: 'cover'; actor: string }
  | { kind: 'take-spot'; actor: string; spot: string };

/** A move takes the Move action, or the Main action as a second move (2.4.3). */
export function moveSlot(c: Combatant): 'move' | 'main' | null {
  if (!c.moveUsed) return 'move';
  return c.mainUsed ? null : 'main';
}

export function spendMove(c: Combatant): void {
  if (moveSlot(c) === 'move') c.moveUsed = true;
  else c.mainUsed = true;
}

/** Why they can't move that way now, or null; being bolted down or snared aside. */
export function moveWhyNot(b: Battle, c: Combatant, a: MoveAction): string | null {
  if (a.kind === 'cover') {
    if (b.ground) return 'pick a spot to take cover in';
    if (c.moveUsed) return 'the Move action is spent';
    return c.band === 'melee' ? 'no cover in melee' : c.cover ? 'already in cover' : null;
  }
  if (!moveSlot(c)) return 'no action left to move with';
  if (a.kind === 'take-spot') return spotProblem(b, c, a.spot);
  return c.band === (a.toward ? 'melee' : 'far') ? 'can’t move further that way' : null;
}

/** Leaving melee without a Fighting Withdrawal draws a free attack from each foe there. */
export const drawsBlows = (b: Battle, c: Combatant): boolean => engaged(b, c) && !c.withdrawn;

export function leaveMelee(b: Battle, rng: Rng, c: Combatant): void {
  if (!drawsBlows(b, c)) return;
  for (const foe of foesOf(b, c).filter((f) => isUp(f) && f.band === 'melee')) {
    const weapon = foe.weapons.find((w) => w.melee);
    if (weapon && isUp(c)) {
      b.log.push(`${foe.name} strikes at ${c.name} as they pull back.`);
      attack(b, rng, foe, weapon, c);
    }
  }
}

/** Makes the move with nothing to turn it or to strike at whoever makes it. */
export function justMove(b: Battle, c: Combatant, a: MoveAction, turned = false): void {
  const spot = a.kind === 'take-spot' ? b.ground?.spots.find((s) => s.id === a.spot) : undefined;
  if (spot && !turned) takeSpot(b, c, spot);
  else shift(b, c, a.kind === 'move' && a.toward && !turned);
}

function shift(b: Battle, c: Combatant, toward: boolean): void {
  c.band = step(c.band, toward);
  leaveSpot(c);
  b.log.push(`${c.name} moves ${toward ? 'in' : 'back'} to ${c.band} range.`);
}

function takeSpot(b: Battle, c: Combatant, s: Spot): void {
  const at = s.band === c.band ? '' : ` at ${s.band} range`;
  leaveSpot(c);
  c.band = s.band;
  c.spot = s.id;
  b.log.push(`${c.name} takes cover behind the ${s.name}${at}.`);
}

/** Makes the move. The caller has checked moveWhyNot. */
export function moveAct(b: Battle, rng: Rng, c: Combatant, a: MoveAction): void {
  if (a.kind === 'cover') {
    c.moveUsed = true;
    c.cover = true;
    b.log.push(`${c.name} takes cover.`);
    return;
  }
  spendMove(c);
  const ward = b.combatants.find((x) => x.id === c.team?.shield?.ward);
  const spot = a.kind === 'take-spot' ? b.ground?.spots.find((s) => s.id === a.spot) : undefined;
  const nearing = a.kind === 'move' ? a.toward : movesIn(c, spot as Spot);
  // A spirit's Mislead can turn a foe's advance into a retreat (6.2.8).
  const turned = nearing && misled(b, rng, c);
  if (nearing && !turned) setOff(b, rng, c, 'comes closer');
  else leaveMelee(b, rng, c);
  if (!isUp(c)) return;
  // Going anywhere but behind the same cover leaves a friend they shield.
  if (ward && !(spot && ward.spot === spot.id)) setTeam(c, { shield: undefined });
  justMove(b, c, a, turned);
  if (nearing && !turned) setOff(b, rng, c, 'comes within reach');
}

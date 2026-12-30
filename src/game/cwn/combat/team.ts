// The crew's team moves in force in a fight on foot (vendor/cwn-srd/
// Cities_Without_Number_SRD_v1.0.txt 2.4.4 Swarm Attack, Screen an Ally, and Hold An Action; Sam's
// calls, docs/rules-adaptation.md, Chrome Wastes: Gang up, Shield a friend, Hold a shot, and Mark).
// Who is still in one is read from the fight each time; team-actions.ts makes the moves.
import { MARK_HIT, shieldChance, shieldCheck } from '../../../rules/cwn/team.ts';
import type { Rng } from '../../../rules/rng.ts';
import { isUp } from './harm.ts';
import { leaveSpot } from './spots.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/** What an operator has begun with the rest of the crew, until their next turn. */
export interface TeamState {
  /** The foe they are in a gang on, and the weapon they'd use. */
  gang?: { on: string; weapon: number };
  /** Whom they shield, and each attacker they've met: whether its attack is on them. */
  shield?: { ward: string; met: Readonly<Record<string, boolean>> };
  /** An attack held for when a foe acts, or with null for when any foe comes closer. */
  hold?: { weapon: number; until: string | null };
}

/** The better of Str and Dex, and whether they can stop gunfire (Dermal Armor). */
export interface Shielding {
  brawn: number;
  gunfire: boolean;
}

const find = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);

/** Their best combat skill: as many attackers as that can be stopped in a round. */
export const combatSkill = (c: Combatant): number =>
  Math.max(-1, ...['shoot', 'stab', 'punch'].map((s) => c.skills[s] ?? -1));

/** What an operator adds to the check to take a friend's place. */
export const shieldBonus = (c: Combatant): number => combatSkill(c) + (c.shielding?.brawn ?? 0);

export const stops = (c: Combatant, weapon: CombatWeapon): boolean =>
  weapon.melee || c.shielding?.gunfire === true;

/** Everyone in a gang on this foe now, in the order they stand in the fight. */
export const gangOn = (b: Battle, foe: string): Combatant[] =>
  b.combatants.filter((c) => c.team?.gang?.on === foe && isUp(c));

/** Everyone shielding this friend now: both up, and in the same band. */
export const shieldsOf = (b: Battle, ward: Combatant): Combatant[] =>
  b.combatants.filter(
    (c) =>
      c.team?.shield?.ward === ward.id && c.side === ward.side && c.band === ward.band && isUp(c),
  );

/** Whether they could shield this friend, in their own band, from where a pin leaves them (Pin). */
export const staysWith = (c: Combatant, ward: Combatant): boolean =>
  !c.pinned || c.spot === undefined || c.spot === ward.spot;

/** Changes one part of what an operator has in force; undefined ends it. */
export function setTeam(c: Combatant, patch: { [K in keyof TeamState]: TeamState[K] | undefined }) {
  const entries = Object.entries({ ...c.team, ...patch }).filter(([, v]) => v !== undefined);
  if (entries.length > 0) c.team = Object.fromEntries(entries) as TeamState;
  else delete c.team;
}

/** Those who could still step in front of this attack, and what became of it if they've met it. */
function ready(b: Battle, attacker: Combatant, weapon: CombatWeapon, ward: Combatant) {
  if (attacker.side === ward.side) return { met: [], fresh: [] };
  const able = shieldsOf(b, ward).filter((c) => stops(c, weapon));
  const metBy = (c: Combatant) => c.team?.shield?.met as Readonly<Record<string, boolean>>;
  return {
    met: able.filter((c) => attacker.id in metBy(c)),
    taken: able.find((c) => metBy(c)[attacker.id]),
    fresh: able.filter((c) => Object.keys(metBy(c)).length < combatSkill(c)),
  };
}

/**
 * Who takes an attack: its target, or a friend shielding them who wins the check. One check holds
 * for all of an attacker's attacks while they shield them.
 */
export function takerOf(
  b: Battle,
  rng: Rng,
  attacker: Combatant,
  weapon: CombatWeapon,
  ward: Combatant,
): Combatant {
  const { met, taken, fresh } = ready(b, attacker, weapon, ward);
  if (met.length > 0) return taken ?? ward;
  if (fresh.length === 0) return ward;
  const won = shieldCheck(rng, attacker.skillBonus ?? 0, fresh.map(shieldBonus));
  for (const [i, c] of fresh.entries()) {
    const shield = c.team?.shield as NonNullable<TeamState['shield']>;
    setTeam(c, { shield: { ...shield, met: { ...shield.met, [attacker.id]: i === won } } });
  }
  const taker = won === null ? undefined : fresh[won];
  b.log.push(
    taker
      ? `${taker.name} steps in front of ${ward.name}.`
      : `${attacker.name} gets past ${(fresh[0] as Combatant).name} to ${ward.name}.`,
  );
  return taker ?? ward;
}

/** The chance someone shielding the target takes an attack, and who might; null with no one to. */
export function shieldOdds(
  b: Battle,
  attacker: Combatant,
  weapon: CombatWeapon,
  ward: Combatant,
): { by: string[]; chance: number } | null {
  const { met, taken, fresh } = ready(b, attacker, weapon, ward);
  if (met.length > 0) return taken ? { by: [taken.name], chance: 1 } : null;
  if (fresh.length === 0) return null;
  return {
    by: fresh.map((c) => c.name),
    chance: shieldChance(attacker.skillBonus ?? 0, fresh.map(shieldBonus)),
  };
}

/** Those shielding someone who is pulled into melee go in with them. */
export function pulledAlong(b: Battle, ward: Combatant, pull: (c: Combatant) => void): void {
  const with_ = shieldsOf(b, ward);
  pull(ward);
  with_.forEach(pull);
}

/** Whether a mark helps this shot: a friend's of whoever made it. */
const marked = (b: Battle, attacker: Combatant, weapon: CombatWeapon, target: Combatant) => {
  if (target.markedBy === undefined || weapon.melee || attacker.id === target.markedBy)
    return false;
  const marker = find(b, target.markedBy);
  return marker !== undefined && isUp(marker) && marker.side === attacker.side;
};

export const markBonus = (
  b: Battle,
  attacker: Combatant,
  weapon: CombatWeapon,
  target: Combatant,
): number => (marked(b, attacker, weapon, target) ? MARK_HIT : 0);

/** The shot a mark helps uses it up, hit or miss. */
export function useMark(b: Battle, attacker: Combatant, weapon: CombatWeapon, target: Combatant) {
  if (marked(b, attacker, weapon, target)) delete target.markedBy;
}

/** The crew's turn begins: whatever they had in force is over. */
export function endTeam(b: Battle): void {
  for (const c of b.combatants) {
    delete c.team;
    delete c.markedBy;
  }
}

/** Ends what no longer holds: someone in it fell, fled, changed sides, or moved away. */
export function tidyTeam(b: Battle, reaches: (c: Combatant, w: number, t: Combatant) => boolean) {
  const foe = (c: Combatant, id: string) => {
    const t = find(b, id);
    return t && t.side !== c.side && isUp(t) ? t : undefined;
  };
  for (const c of b.combatants) {
    const marker = c.markedBy === undefined ? undefined : find(b, c.markedBy);
    if (!isUp(c) || !marker || !isUp(marker) || marker.side === c.side) delete c.markedBy;
    if (!c.team) continue;
    if (!isUp(c)) delete c.team;
    const { gang, shield, hold } = c.team ?? {};
    const on = gang && foe(c, gang.on);
    if (gang && !(on && reaches(c, gang.weapon, on))) setTeam(c, { gang: undefined });
    if (hold?.until != null && !foe(c, hold.until)) setTeam(c, { hold: undefined });
    const ward = shield && find(b, shield.ward);
    if (ward && isUp(ward) && shieldsOf(b, ward).includes(c) && staysWith(c, ward)) {
      // Out of cover, unless both are behind the same piece.
      if (c.spot !== ward.spot) leaveSpot(c);
    } else if (shield) setTeam(c, { shield: undefined });
  }
}

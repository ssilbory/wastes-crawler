// The Graced's arts at work inside an attack or a save (vendor/cwn-srd/ 6.3.1.1: Occult Pavis,
// Martial Instinct, Spiritbane, Arcane Skill), with Sam's calls in docs/rules-adaptation.md
// (Chrome Wastes Graced): Martial Instinct's rolls go on hit rolls by themselves.
import { cwnSave } from '../../../rules/cwn/core.ts';
import type { Rng } from '../../../rules/rng.ts';
import { addStrain, canStrain } from './spell-state.ts';
import type { Battle, Combatant, GracedKit } from './types.ts';

export const INSTINCT = 'martial-instinct';

/** A save against a spell or other magic: Occult Pavis rolls it twice, keeping the better. */
export function magicSave(rng: Rng, c: Combatant, target: number): boolean {
  if (cwnSave(rng, target).success) return true;
  return c.graced?.pavis === true && cwnSave(rng, target).success;
}

/** Martial Instinct's bonus rolls left today. */
export function instinctLeft(c: Combatant): number {
  const max = c.graced?.instinct ?? 0;
  return Math.max(0, max - (c.dayUses[INSTINCT] ?? 0));
}

/** A hit roll, rolled twice for a Martial Instinct roll while any are left; the better is kept. */
export function withInstinct<T extends { hit: boolean; score: number }>(
  c: Combatant,
  swing: () => T,
): T {
  if (instinctLeft(c) < 1) return swing();
  c.dayUses = { ...c.dayUses, [INSTINCT]: (c.dayUses[INSTINCT] ?? 0) + 1 };
  const a = swing();
  const b = swing();
  return b.score > a.score ? b : a;
}

/** Spiritbane: the level added to damage and Shock against spirits. */
export function spiritbaneBonus(attacker: Combatant, target: Combatant): number {
  return attacker.graced?.spiritbane === true && target.kind === 'spirit'
    ? attacker.graced.level
    : 0;
}

/** Whether Spiritbane could buy another go at a spirit, once `spent` more Strain is taken. */
export function canStrikeAgain(
  b: Battle,
  attacker: Combatant,
  target: Combatant,
  spent = 0,
): boolean {
  const kit = attacker.graced;
  return (
    kit?.spiritbane === true &&
    target.kind === 'spirit' &&
    kit.rerollRound !== b.round &&
    canStrain(attacker, spent + 1)
  );
}

/** Spiritbane: once a round, a point of System Strain buys another go at a spirit missed. */
export function spiritbaneReroll(b: Battle, attacker: Combatant, target: Combatant): boolean {
  if (!canStrikeAgain(b, attacker, target)) return false;
  addStrain(attacker, 1);
  (attacker.graced as GracedKit).rerollRound = b.round;
  b.log.push(`${attacker.name} strains for another blow at ${target.name}.`);
  return true;
}

/** Arcane Skill: +1 to checks of its skill. */
export const artCheck = (c: { graced: { skill: string | null } | null }, skill: string): number =>
  c.graced?.skill === skill ? 1 : 0;

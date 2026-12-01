// Skill grants during creation (vendor/cwn-srd/ 1.2.2, 1.3.1): a named skill, a choice, "Any
// Combat", "Any Skill", or a non-combat skill, each resolved by the player where it's open.
import type { BonusSkill, CwnData } from '../../data/schemas/cwn/index.ts';
import { addCreationSkill, COMBAT_SKILLS, type Skills } from '../../rules/cwn/creation.ts';
import { fail, INCOMPLETE, type StepStatus } from './choices.ts';

/**
 * Skills a player may pick: Cast and Summon only for a character made with magic on (Sam's call,
 * docs/rules-adaptation.md, Chrome Wastes magic).
 */
export function pickableSkills(data: CwnData, magic = false): string[] {
  return data.skills.filter((s) => magic || !s.magic).map((s) => s.id);
}

/** The skills a grant may resolve to, before the level-1 rule. */
export function grantOptions(data: CwnData, grant: BonusSkill, magic = false): string[] {
  const all = pickableSkills(data, magic);
  switch (grant.kind) {
    case 'skill':
      return [grant.skill];
    case 'choice':
      return grant.skills;
    case 'any-combat':
      return [...COMBAT_SKILLS];
    case 'any-skill':
      return all;
    case 'non-combat':
      return all.filter((s) => !COMBAT_SKILLS.includes(s));
  }
}

/** Whether the player must name a skill for this grant, given the skills so far. */
export function needsPick(grant: BonusSkill, skills: Skills): boolean {
  return grant.kind !== 'skill' || skills[grant.skill] === 1;
}

export type Grant = { skills: Skills } | { error: StepStatus };

/** The skill picks a step still asks the player for, by key, with the skills each may be. */
export type Asks = Record<string, string[]>;

/**
 * Applies one grant, telling `ask` the options whenever the player has a pick to make. A named skill already at level-1 needs a replacement: any other pickable skill
 * not already level-1 (1.2.2). Open grants need a pick from their options.
 */
export function applyGrant(
  data: CwnData,
  skills: Skills,
  grant: BonusSkill,
  picked: string | undefined,
  ask?: (options: string[]) => void,
  magic = false,
): Grant {
  let target: string;
  if (grant.kind === 'skill' && skills[grant.skill] !== 1) {
    target = grant.skill;
  } else {
    // A grant whose every option is already level-1 opens to any other skill (1.2.2).
    const own = grant.kind === 'skill' ? [] : grantOptions(data, grant, magic);
    const options = (own.some((s) => skills[s] !== 1) ? own : pickableSkills(data, magic)).filter(
      (s) => skills[s] !== 1,
    );
    ask?.(options);
    if (picked === undefined) return { error: INCOMPLETE };
    if (!options.includes(picked)) return { error: fail(`${picked} isn't a pick here`) };
    target = picked;
  }
  // Options leave out level-1 skills, and a named grant gets here only below level-1.
  return { skills: addCreationSkill(skills, target) as Skills };
}

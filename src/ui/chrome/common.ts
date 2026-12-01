import type { BackgroundEntry } from '../../data/schemas/cwn/index.ts';
import type { OperatorChoices } from '../../game/cwn/choices.ts';
import type { OperatorEvaluation } from '../../game/cwn/evaluate.ts';
import { skillName } from './data.ts';

/** What every step component is given. */
export interface StepProps {
  choices: OperatorChoices;
  ev: OperatorEvaluation;
  set: (patch: Partial<OperatorChoices>) => void;
  pick: (key: string, skill: string | null) => void;
}

const POOLS = { physical: 'Physical', mental: 'Mental', any: 'Any Stat' } as const;

export function entryLabel(entry: BackgroundEntry): string {
  switch (entry.kind) {
    case 'attribute':
      return `+${entry.amount} ${POOLS[entry.pool]}`;
    case 'skill':
      return skillName(entry.skill);
    case 'choice':
      return entry.skills.map(skillName).join(' or ');
    case 'any-combat':
      return 'Any Combat';
    case 'any-skill':
      return 'Any Skill';
    case 'non-combat':
      return 'Any non-combat skill';
  }
}

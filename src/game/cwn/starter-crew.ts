import type { CwnData, Operator } from '../../data/schemas/cwn/index.ts';
import type { StarterCrew } from '../../data/schemas/cwn/starter-crew.ts';
import { createRng } from '../../rules/rng.ts';
import { emptyOperatorChoices } from './choices.ts';
import type { ChromeRules } from './evaluate.ts';
import { createOperator } from './finalize.ts';
import { operatorId } from './roster.ts';

/** Recruit the shipped crew through CWN SRD 1.0.0 creation. Seed their HP so recruiting is repeatable. */
export function recruitStarterCrew(
  data: CwnData,
  rules: ChromeRules,
  starters: StarterCrew,
  roster: readonly Operator[],
): { roster: Operator[]; crew: string[] } {
  const next = [...roster];
  const crew = starters.map((starter) => {
    const existing = next.find(
      (o) =>
        (o.id === starter.id || o.id.startsWith(`${starter.id}-`)) &&
        o.name === starter.name &&
        o.goal === starter.goal,
    );
    if (existing) return existing.id;
    const id = operatorId(
      starter.id,
      next.map((o) => o.id),
    );
    const result = createOperator(
      data,
      rules,
      {
        ...emptyOperatorChoices(),
        name: starter.name,
        goal: starter.goal,
        attributes: { kind: 'array', scores: starter.scores },
        background: { id: starter.background, mode: 'pick', picks: starter.learning },
        edges: starter.edges,
        foci: [starter.focus],
        skillPicks: starter.skillPicks,
        freeSkill: starter.freeSkill,
        cyber: starter.cyber,
        programs: starter.programs,
        gear: { bought: starter.bought, freeItem: starter.freeItem },
      },
      id,
      createRng(starter.id),
    );
    if ('error' in result) throw new Error(`Starter ${starter.name}: ${result.error}`);
    next.push(result.operator);
    return id;
  });
  return { roster: next, crew };
}

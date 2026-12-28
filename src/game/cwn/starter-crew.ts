import type { CwnData, Operator } from '../../data/schemas/cwn/index.ts';
import type { StarterCrew } from '../../data/schemas/cwn/starter-crew.ts';
import { createRng } from '../../rules/rng.ts';
import { emptyOperatorChoices } from './choices.ts';
import type { ChromeRules } from './evaluate.ts';
import { createOperator } from './finalize.ts';
import { operatorId } from './roster.ts';
import { saveDesign } from './summoning.ts';

/** The starters who join a game with magic on or off. */
export function startersFor(starters: StarterCrew, magic: boolean): StarterCrew {
  return starters.filter(
    (s) => s.setting === undefined || s.setting === (magic ? 'magic' : 'plain'),
  );
}

/** Recruit the shipped crew through CWN SRD 1.0.0 creation. Seed their HP so recruiting is repeatable. */
export function recruitStarterCrew(
  data: CwnData,
  rules: ChromeRules,
  starters: StarterCrew,
  roster: readonly Operator[],
  magic = false,
): { roster: Operator[]; crew: string[] } {
  const next = [...roster];
  const crew = startersFor(starters, magic).map((starter) => {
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
        gear: { bought: starter.bought, freeItem: starter.freeItem ?? null },
        magic: starter.magic ?? false,
        spells: starter.spells ?? [],
      },
      id,
      createRng(starter.id),
      starter.issued,
    );
    if ('error' in result) throw new Error(`Starter ${starter.name}: ${result.error}`);
    let operator = result.operator;
    if (starter.spirit) {
      const design = saveDesign(data, rules, operator, starter.spirit);
      if (!design.ok) throw new Error(`Starter ${starter.name}: ${design.reason}`);
      operator = design.operator;
    }
    next.push(operator);
    return id;
  });
  return { roster: next, crew };
}

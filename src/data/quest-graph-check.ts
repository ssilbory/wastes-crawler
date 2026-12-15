// Checks on how quests refer to each other and to their givers, for either game's quests.
import type { QuestCore } from './schemas/index.ts';

type Linked = Pick<QuestCore, 'giver' | 'payer' | 'prerequisites'>;

/** A quest's giver, payer, and prerequisites are real, and its payer isn't its giver. */
export function linkErrors(
  where: string,
  q: Linked,
  givers: ReadonlySet<string>,
  quests: ReadonlyMap<string, Linked>,
): string[] {
  const errors: string[] = [];
  if (!givers.has(q.giver)) errors.push(`${where}: unknown giver ${q.giver}`);
  if (q.payer !== undefined && !givers.has(q.payer))
    errors.push(`${where}: unknown payer ${q.payer}`);
  if (q.payer === q.giver) errors.push(`${where}: the giver already pays`);
  for (const p of q.prerequisites.quests)
    if (!quests.has(p)) errors.push(`${where}: unknown prerequisite ${p}`);
  return errors;
}

/** Whether a quest is among its own prerequisites, directly or not. */
export function needsItself(id: string, quests: ReadonlyMap<string, Linked>): boolean {
  const seen = new Set<string>();
  const walk = (at: string): boolean => {
    if (at === id && seen.size > 0) return true;
    if (seen.has(at)) return false;
    seen.add(at);
    return (quests.get(at)?.prerequisites.quests ?? []).some(walk);
  };
  return walk(id);
}

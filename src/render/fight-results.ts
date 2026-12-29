import type { Impact, OutcomeTag, Report } from '../game/combat/reports.ts';
import { describe } from '../game/combat/commands.ts';
import type { Battle } from '../game/combat/types.ts';

const labels: Record<OutcomeTag, string> = {
  saved: 'Saved',
  asleep: 'Asleep',
  warded: 'Warded',
  turned: 'Blow turned',
  ward: 'Blocked by ward',
};

export function impactText(hit: Impact) {
  const parts = hit.tags.map((tag) => labels[tag]);
  if (hit.hp) parts.push((hit.hp > 0 ? '+' : '−') + Math.abs(hit.hp) + ' HP');
  return parts.join(' · ');
}

function counts(hits: Impact[]) {
  const totals = new Map<string, number>();
  for (const hit of hits) {
    const effects = hit.tags.map((tag) => labels[tag].toLowerCase());
    if (hit.hp) effects.push(hit.hp > 0 ? 'healed' : 'hurt');
    for (const effect of effects) totals.set(effect, (totals.get(effect) ?? 0) + 1);
  }
  return [...totals].map(([effect, n]) => n + ' ' + effect).join(' · ');
}

/** Describe each resolution in isolation, even if the fighter acted again in this batch. */
export function fightResults(b: Battle, reports: Report[]) {
  const names = new Map(b.combatants.map((c) => [c.id, describe(c)]));
  return reports.map(({ source, title, impacts, cost }) => {
    const lines = impacts.map((hit) => ({
      id: hit.id,
      text: (names.get(hit.id) ?? 'Fighter') + ' · ' + impactText(hit),
      tone: hit.hp < 0 ? 'harm' : hit.hp > 0 ? 'heal' : 'magic',
    }));
    return {
      heading: (names.get(source) ?? 'Fighter') + ' · ' + title,
      summary: lines.length > 1 ? counts(impacts) : lines[0]?.text,
      lines,
      cost: cost.join(' · '),
    };
  });
}

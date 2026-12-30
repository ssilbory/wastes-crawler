// Groups of foes met on the road (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Mixed
// groups): a table line's own foe with any followers, sized to the crew who meet them, and what
// they are called.
import type {
  Creature,
  GroupCount,
  Machine,
  Npc,
  WastesEncounter,
  WastesRoadLine,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { foesForCrew } from '../../../rules/cwn/wastes.ts';
import { roll } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { Combatant } from '../combat/types.ts';
import { encounterKey } from './known-foes.ts';
import { footFoes } from './road-fight.ts';
import type { WastesContext } from './world.ts';

type Foe = Pick<WastesEncounter, 'kind' | 'id'>;

/** How many of a line's foe: a fixed number or dice, at least one. */
export const groupSize = (rng: Rng, e: Pick<WastesEncounter, 'count'>): number =>
  typeof e.count === 'number' ? e.count : Math.max(1, roll(rng, e.count).total);

/** Whether a line brings a group sized to the crew, whose numbers are worth telling. */
export const bringsGroup = (e: WastesRoadLine): boolean => Boolean(e.followers ?? e.pack);

/** Rolls how many come for so many operators: only mixed groups and packs shrink for a small crew. */
export function rollGroup(
  ctx: WastesContext,
  w: Pick<WastesWorld, 'magic'>,
  line: WastesRoadLine,
  operators: number,
  rng: Rng,
): GroupCount {
  const { fullCrew, magicCrew, aloneCrew } = ctx.content.groups;
  const come = (e: Pick<WastesEncounter, 'count'>) => {
    const n = groupSize(rng, e);
    return bringsGroup(line)
      ? foesForCrew(n, operators, w.magic ? magicCrew : fullCrew, aloneCrew)
      : n;
  };
  const count = Math.max(1, come(line));
  return { count, ...(line.followers && { followers: line.followers.map(come) }) };
}

/** Each kind who came, the line's own first. */
export function groupParts(
  line: WastesRoadLine,
  n: GroupCount,
): [
  { e: WastesRoadLine; count: number },
  ...{ e: Omit<WastesEncounter, 'weight'>; count: number }[],
] {
  const others = (line.followers ?? []).map((e, i) => ({ e, count: n.followers?.[i] ?? 0 }));
  return [{ e: line, count: n.count }, ...others.filter((p) => p.count > 0)];
}

/** The kinds who came, for Known foes. */
export const groupKeys = (line: WastesRoadLine, n: GroupCount): string[] =>
  groupParts(line, n).map((p) => encounterKey(p.e));

/** A group's first kind, marked as leading the rest if it does; its spirits don't. */
export const ledBy = (own: readonly Combatant[], leads: true | undefined): Combatant[] =>
  own.map((c) => (leads && !c.spirit ? { ...c, leads } : c));

/** The group on foot, its leader marked. */
export function groupFoes(
  ctx: WastesContext,
  line: WastesRoadLine,
  n: GroupCount,
  band: Band,
): Combatant[] {
  const [own, ...others] = groupParts(line, n).map((p) => footFoes(ctx, p.e, p.count, band));
  return [...ledBy(own as Combatant[], line.leads), ...others.flat()];
}

export function foeName(ctx: WastesContext, e: Foe): string {
  if (e.kind === 'creature')
    return (ctx.content.creatures.find((c) => c.id === e.id) as Creature).name;
  return e.kind === 'npc'
    ? (ctx.data.npcs.find((n) => n.id === e.id) as Npc).name
    : (ctx.content.machines.find((m) => m.id === e.id) as Machine).name;
}

const list = new Intl.ListFormat('en', { type: 'conjunction' });

/** "Gang Lieutenant, 4 Gang Members, and Vicious Guard Dog", or null for a single kind. */
export function mixedText(
  ctx: WastesContext,
  parts: readonly { e: Foe; count: number }[],
): string | null {
  if (parts.length === 1) return null;
  return list.format(
    parts.map(({ e, count }) => {
      const name = foeName(ctx, e);
      const { one, many } = ctx.content.groups.names[encounterKey(e)] ?? {
        one: name,
        many: `${name}s`,
      };
      return count === 1 ? one : `${count} ${many}`;
    }),
  );
}

/** Who came and how many: "3 × Gang Member", or a mixed group's kinds. */
export const groupText = (ctx: WastesContext, line: WastesRoadLine, n: GroupCount): string =>
  mixedText(ctx, groupParts(line, n)) ?? `${n.count} × ${foeName(ctx, line)}`;

/** Who came, where only a group's numbers are told. */
export const foesText = (ctx: WastesContext, line: WastesRoadLine, n?: GroupCount): string =>
  n && (line.pack || mixedText(ctx, groupParts(line, n)))
    ? groupText(ctx, line, n)
    : foeName(ctx, line);
